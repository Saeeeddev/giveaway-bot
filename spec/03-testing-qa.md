# 03 — Testing & QA Specification

> **Project:** High-scale Telegram Giveaway Bot + 1 Mini App (two pages in Phase 1)
> **Companion document:** `spec/02-technical-spec (1).md` (the §-references below point there)
> **Product source of truth:** `spec/01-features.md`
> **Governing platform rules:** [Telegram Serverless guide](https://core.telegram.org/bots/serverless) (runtime laws L1–L18, spec §4), [Bot API 10.5](https://core.telegram.org/bots/api), [Bot FAQ](https://core.telegram.org/bots/faq) (flood limits), [TG-13 blog](https://telegram.org/blog/welcome-messages-buttons-TG-13) (Rich Messages)
> **Quality bar:** the product must work correctly, without bugs, at 100,000 MAU. This document defines how that claim is **proven**, not asserted.
> **Status:** v1.0

---

## Table of contents

1. [QA philosophy & the test pyramid on Serverless](#1-qa-philosophy--the-test-pyramid-on-serverless)
2. [Test environments & tooling](#2-test-environments--tooling)
3. [Level 1 — Unit tests (pure lib/ logic)](#3-level-1--unit-tests-pure-lib-logic)
4. [Level 2 — Module-run tests (`npx tgcloud run`)](#4-level-2--module-run-tests-npx-tgcloud-run)
5. [Level 3 — End-to-end flows on the staging bot](#5-level-3--end-to-end-flows-on-the-staging-bot)
6. [Feature test suites (per feature file requirement)](#6-feature-test-suites-per-feature-file-requirement)
7. [The critical batteries](#7-the-critical-batteries)
8. [Load & scale testing (100k MAU proof)](#8-load--scale-testing-100k-mau-proof)
9. [Mini App testing (one Web App, two pages)](#9-mini-app-testing-one-web-app-two-pages)
10. [i18n / RTL testing (FA/EN/RU)](#10-i18n--rtl-testing-faenru)
11. [Security testing](#11-security-testing)
12. [Observability verification & chaos drills](#12-observability-verification--chaos-drills)
13. [Migration & deploy testing](#13-migration--deploy-testing)
14. [Bug severity, triage & regression policy](#14-bug-severity-triage--regression-policy)
15. [Release gates & launch checklist (R)](#15-release-gates--launch-checklist-r)
16. [Traceability matrix: spec law → test](#16-traceability-matrix-spec-law--test)

---

## 1. QA philosophy & the test pyramid on Serverless

Three facts shape this whole document:

1. **The runtime is non-standard.** No process memory between invocations, no timers (`setTimeout` absent), at-most-once tasks with no auto-retry, no npm packages, kv/cache instead of Redis, SQLite instead of Postgres. Classic "mock the framework" habits actively hide the bugs that matter here. So the pyramid is weighted toward **running real platform code** as early as possible.
2. **The `npx tgcloud run` command is a first-class test harness.** It executes any handler/endpoint/task **on the real platform** (real database, real Bot API, real queue) with a JSON5 payload we supply, against local files, without deploying. The Serverless guide explicitly designs it as "the tightest loop for iterating on logic". Our test suites are, to the maximum extent possible, *automated sequences of `tgcloud run` invocations with assertions* — not mocks.
3. **The bot UI is a Bot API contract, not a visual artifact.** "It looks right" means: the `sendRichMessage` payload contains the right blocks (tables striped, buttons in-box vs out-box correctly separated, details collapsible, custom emoji present, styles green/blue/red per spec §7). Screens are asserted **structurally** (spec §7 R1 makes every screen a pure function → we assert on the screen-spec object, cheaply, in unit tests) and then verified visually on staging.

### The pyramid

| Level | What | Runs where | Speed | Count target |
| --- | --- | --- | --- | --- |
| L1 Unit | pure `lib/` functions: parsers, RNG, i18n, tz math, screen builders, callback grammar, FSM reducer | local Node (`node:test`), zero platform deps | ms | ~350 |
| L2 Module-run | single handler/endpoint/task executed via `tgcloud run` with crafted payloads; asserts on return value + DB side effects + `sent:` claims | real platform (staging project) | s | ~120 |
| L3 E2E flow | full user journeys driven by scripted updates against the staging bot (a second, private BotFather bot) | real platform | min | ~45 golden flows |
| L4 Load/scale | synthetic 100k-user population + burst scenarios; broadcast saturation; draw at max size | staging project, scheduled | 10s of min | 8 scenarios |
| L5 Exploratory/UAT | human testers (3 languages, incl. Farsi speaker), admin ops rehearsal, chaos drills | staging + production shadow | hours | checklist §15 |

Bug-escape economics: anything L1 can catch must never reach L3; the CI gate order enforces this (fail-fast: L1 → L2 → build → i18n parity → import-lint).

---

## 2. Test environments & tooling

### 2.1 Environments

| Env | Bot | Database | Data | Purpose |
| --- | --- | --- | --- | --- |
| **local** | none (pure JS) | none | fixtures | L1 unit tests, lint, i18n parity, import-lint |
| **staging** | `@staging_giveaway_bot` (private, testers only) | platform DB (separate bot ⇒ separate DB) | synthetic users (§8.1), seeded giveaways | L2/L3/L4, UAT |
| **production** | the real bot | platform DB | real users | shadow checks (§12.3), post-launch monitors |

The Serverless model makes staging trivially clean: a staging project folder is a separate `npm create @tgcloud/bot` clone, logged into the staging bot with its own CLI token — same code, isolated DB and queue. **No env-var switching at runtime** (isolates have no env); staging is "which folder you push".

### 2.2 Toolchain (all scripts live in `scripts/` in the project repo, NOT in tgcloud/)

- **`scripts/test-unit.mjs`** — runs `node --test tests/unit/` for L1 (no platform imports; `lib/` pure modules are import-safe without the SDK — enforced by an import boundary test, T-BOUND).
- **`scripts/tgr.mjs`** — the L2/L3 driver: wraps `npx tgcloud run` with payload templates, captures JSON output + `console` logs, applies assertions, and maintains a **results ledger** (`tests/results/<run-id>.json`) — every test run is recorded with pass/fail and the elapsed time printed by the CLI. Exit non-zero on first failure or with `--bail`; `--record` appends to the ledger used by CI reports.
- **`scripts/seed.mjs`** — population generator for staging (§8.1): creates N synthetic users via direct DB inserts through a seeding *task* (`tgcloud run tasks/seed`), plus giveaways in every status × configuration matrix.
- **`scripts/drive-bot.mjs`** — L3 driver: sends scripted Telegram updates to the staging bot through a **tester Telegram account** (real taps, real clients) for journeys that must pass through genuine Telegram clients (deep-links, web_app buttons, Mini App opening); the scripted side is a small MTProto-less approach: it uses the staging bot's own test harness — a special `handlers/message.js` dev-only route on staging (`/q <script>` triggers a scripted journey on behalf of the tester). Journeys are declared as step lists (send X → expect screen Y contains block Z).
- **`scripts/loadgen.mjs`** — L4: hammers staging with concurrent `tgcloud run handlers/callback_query '{...}'` payloads (the platform runs them as real invocations), plus synthetic join storms via `tgcloud run endpoints/joinGiveaway` with randomized initData users from the seeded population.
- **`scripts/i18n-parity.mjs`** — fails if any key exists in one of en/fa/ru but not the others, or if any rendered test screen contains raw `${}`/`{n}` leftovers in any language.
- **`scripts/import-lint.mjs`** — domain isolation guard (spec §18): `lib/giveaways/**` must not import `lib/domains/games/**`, and `lib/domains/games/**` may import only the allowlist (i18n, render, fsm, telegram, security, time, text, config). Zero tolerance in CI.
- **`scripts/migrate-dryrun.mjs`** — posts deploy verification: on staging runs `npx tgcloud migrate --dry-run` and fails if **any** change is pending after a fresh push+apply (proves schema.js == live DB).

### 2.3 Test data rules

- Synthetic users are generated with **distinct Telegram-id ranges** (`9_000_000_000+seed`) so staging data can never collide with real ids.
- Every L2/L3 test that mutates state names its entities with a `t<runid>` prefix and the driver runs a cleanup task afterwards (`tasks/testCleanup`) — staging stays deterministic across runs.
- The seeded giveaway matrix covers: status ∈ {draft, scheduled, running, verifying, finished, cancelled} × endCondition {by_time, by_count} × captcha {on, off} × dailyToken {on, off} × friendsOnly {on, off} × winnerCount {1, 2, 10, 1000} × required-channels {0, 1, 10}. Seeded fully: 6×2×2×2×2×4×3 = 1,152 rows — small, generated in one batched task run (chunked inserts per the SQLite variable cap, spec L6).

---

## 3. Level 1 — Unit tests (pure `lib/` logic)

`node:test` suites in `tests/unit/`. No SDK imports — this is asserted by T-BOUND (a static test that parses each `tests/unit/*` file's imports). Every pure function referenced by a `spec §x.y` citation in the table below has a home here.

| Suite | Covers spec | Key cases (must-pass) |
| --- | --- | --- |
| `tests/unit/text/parse.test.mjs` | §8.2 | `30.09 18:00` → correct UTC with tz offset; `tomorrow 18:00` in en/ru/fa; `in 3 days` in all 3; invalid (`32.13`, `99:99`, `in -1 days`) rejected with localized error keys; winner-count parse: `1..1000` accepted, `0`, `1001`, `2.5`, `-3`, `abc` rejected; join-button text ≤ 40 chars; base64url start-param codec roundtrip |
| `tests/unit/time/tz.test.mjs` | §6.3 / §8.2 step 5 | offset from "14:30" vs UTC snapshot (mocked clock): **sign check** UTC 11:00 + user 14:30 → `+210`; negative/half-hour offsets (India +5:30, Iran +3:30); midnight wrap (UTC 23:00 + user 01:00 → `+120`); DST boundary: user offset stored once is used as-is (documented behavior, spec §20 D-note); scheduled time = local wall-clock → UTC seconds conversion round-trips |
| `tests/unit/security/draw.test.mjs` | §9.2 | **RNG per-commit bias battery (20 seeds × n=1000, k=50)**: per-participant selection counts within chi-square p > 0.01; **RNG nightly deep battery (1M draws, n=100, k=10 — CI-off-peak, `--nightly` flag)**: every participant's selection frequency within ±1.5% of k/n, chi-square p > 0.001 (the two batteries have DIFFERENT thresholds by design — do not unify them); **replay**: same seed + same ordered ids → identical winners (run 3×); commitHash stability: sha256(seed‖gid‖n) matches fixture; partial Fisher-Yates touches only first k slots (permutation property: remaining n−k ids keep original order); mod-bias rejection sampling never loops forever (bounded rejection cap test); `min(n, k)` edge: k ≥ n → all win, ranked by shuffle order |
| `tests/unit/render/table.test.mjs` | §7.1 | two-column key-value rows produce `RichBlockTable` with `is_striped: true`, header row `is_header`, `is_compact`; empty value cells render as `—`; 1000-winner results table truncates with "+N more" per R3 |
| `tests/unit/render/buttons.test.mjs` | §7.1 | inside-box rows built as `RichBlockButtons` with `RichMessageButton` styles success/primary/danger/omitted; outside-box as `InlineKeyboardMarkup`; **callback_data ≤ 64 bytes** for every generated button across all screens (property test over the screen-catalog fixtures); tgiosicons emoji IDs injected only when Premium flag on (L13) and degrade without it (R4); button-label i18n (no hardcoded strings, R-lang) |
| `tests/unit/render/details.test.mjs` | §7.1 | `Off (N)` and `All settings` produce `RichBlockDetails` with correct summary, `is_open: false`; expanded variant carries full nested blocks; labels localized |
| `tests/unit/screens/*.test.mjs` | §7 R1 | **the screen catalog battery**: for every screen in the app (menu, hub, wizard steps 1–7 + review, launch confirm, manage card, edit view, conditions, my giveaways page 1/N, profile, stats, stars, referrals, commands, language, admin screens ×6) — render with fixtures (user × lang × data variants) and assert: required blocks present, inside/outside button separation correct per the feature file's per-screen tables, no screen exceeds 64 KB serialized (rich-message payload size guard), all strings localized (no `en` leakage when lang=`fa`/`ru`) |
| `tests/unit/fsm/wizard.test.mjs` | §6.3 | reducer: step transitions for all 7 steps + timezone sub-dialog + filters editor; Back pops with data intact; invalid text keeps step; new wizard replaces old; draft-expiry predicate (24 h) |
| `tests/unit/i18n/*.test.mjs` | §13 | `t()` interpolation; `Intl.PluralRules` fa/en/ru correctness for "N participants"; date formatting: FA gets Persian calendar, RU/EN Gregorian; RTL marker not applied to en/ru; **parity harness consumed by scripts/i18n-parity.mjs** |
| `tests/unit/callback-grammar.test.mjs` | §6.2 | grammar pack/parse roundtrip; unknown area → safe no-op answer; 64-byte budget property test |
| `tests/unit/giveaways/validate.test.mjs` | §8.2 | ≤10 required channels; winnerCount range; button text/color enums; endCondition invariants (by_count ⇒ targetCount + fallbackAt = +90d; by_time ⇒ endAt > publish time); `resultsInChannel` ∈ {separate_post, reply_to_post, edit_original}; edit rules (no friendsOnly toggle while running; scheduledAt only while scheduled; version bump on every edit) |
| `tests/unit/wallet/ledger.test.mjs` | §8.8 | per-friend token math: counts 1–4 → +1; 5th → +3 (1+2); 10th → +6 (1+5 — **not** cumulative misread: 10th friend grants 1+5=6, feature file "+5 more" on top of base +1); daily-token rolling-window predicate; ledger append-only shapes |
| `tests/unit/entry/checkConditions.test.mjs` | §8.10 | each filter's met/unmet/detail rendering (incl. "Account level at least 2: yours is 0"); one-device line is INFORMATIONAL (always `met: true`, `key: 'one_device'` — structural guarantee via uq_participant, never a live check, spec §8.10/D13); advisory fingerprint predicate (records but never blocks); countries heuristic: undeterminable + non-empty allowlist → blocked; premium/boosts/level boundary values |

**L1 exit criteria:** 100% pass, coverage ≥ 90% lines on `lib/` pure modules (measured with `node --test --experimental-test-coverage`), zero TODO-skips. Coverage of the RNG battery and render catalog is **mandatory 100%** of catalog entries — a screen that isn't in the catalog can't ship (enforced by a fixture-inventory test that diffs the catalog against a generated list of `render*` exports).

---

## 4. Level 2 — Module-run tests (`npx tgcloud run`)

Each test = one platform invocation with a crafted payload + assertions on the returned value, the DB side effects (read back via a follow-up `run` of a verification task), `console` output, and `kv` claims. The driver `scripts/tgr.mjs` batches them and writes the ledger.

### 4.1 Handler tests (payload templates per Bot API update shapes)

| ID | Test | Payload sketch | Assertions |
| --- | --- | --- | --- |
| H-01 | `/start` fresh user | `handlers/message '{ chat: {id: T1}, from: {id: 901, first_name:"A"}, text: "/start" }'` | user row upserted (`started=1`, `lang` from `from.language_code` fallback en); Main Menu screen-spec returned: banner block present, 7-row outside keyboard exactly per feature file §3 (`Create a game` present, Giveaways, Active giveaways web_app, Profile+Referrals, Commands, News+Support, Language) |
| H-02 | `/start gw_<id>` conditions screen | running giveaway fixture w/ 2 required channels + captcha | screen shows title `🎟 Giveaway #<id> in «…»`, blockquote, conditions lines with ❌/✅, outside buttons incl. one `Subscribe to «…»` per unmet channel, `Join` w/ web_app URL ending `?gw=<id>`, `Check again`, `Open post` |
| H-03 | `/start ref_<code>` attribution | code of seeded referrer | `referrals` row created once; second identical run: **no** new row, no extra token (kv `reft:` claim); tokenLedger has exactly the per-friend entry for the referrer |
| H-04 | callback router — owner tap `gw:launch:1024` on draft | draft fixture | confirmation prompt screen (exact feature-file copy pattern, localized); giveaway still `draft` |
| H-05 | callback `gw:launch:1024` then `wiz:confirmLaunch` | two-step | status → `running` (immediate case) + `publishGiveaway` enqueued (assert via `npx tgcloud tasks` delta or `q:publish` counter) + posted notification shape |
| H-06 | **non-owner tap** `gw:cancel:1024` | participant user | screen shows "not your giveaway" (auth check, spec §16), audit NOT written (user action, not admin), giveaway unchanged |
| H-07 | flood guard | 25 rapid identical `handlers/callback_query` payloads inside 10 s | first ~20 pass; beyond threshold → answered with localized "slow down", no screen edit (spec §5.4 `flood:cb:` 10 s window, §6.1) |
| H-08 | `my_chat_member` promote | bot added as admin in channel chat fixture | `channels.isBotAdmin=1`, `user_channels` row for the inviting admin |
| H-09 | `chat_member` join/leave | member joins required channel | `cache subs:` key for that (user, chat) invalidated (next conditions screen shows ✅) |
| H-10 | wizard free-text step (post intake) | message with photo+caption fixture | `drafts` row created with `post_media { file_id, file_unique_id, type }` + text + entities preserved verbatim (deep-equal on entities array) |

### 4.2 Endpoint tests (initData supplied via `--ctx`, per Serverless guide)

| ID | Test | Assertions |
| --- | --- | --- |
| E-01 | `getGiveaway` happy | details + conditions + task checklist shape; owner info sanitized (no tgId of owner) |
| E-02 | `joinGiveaway` happy path | participant row, `participantsCount` +1, first token in ledger, `kv lock:join` released; **run twice** → second returns `ALREADY_JOINED` code, no double row/counter (idempotency, spec §15.2) |
| E-03 | `joinGiveaway` mid-draw (status=`verifying`) | `GIVEAWAY_ENDED`-family error code, no row |
| E-04 | `joinGiveaway` unmet condition (subscription) | `NOT_ELIGIBLE` with the failing condition key + reason (client renders which & why) |
| E-05 | `verifyTask` captcha wrong ×5 | 6th attempt → `CAPTCHA_LOCKED` + cooldown persisted (kv) |
| E-06 | `verifyTask` subscription | `getChatMember` called (asserted via cached memo appearing) → task flips to done; re-run → idempotent done |
| E-07 | `claimDailyToken` | first → +1 ledger; immediate repeat → no-op (same user-local calendar-day key, D12); next local day (key date changes — TTL 48 h also naturally expires the old key) → +1 |
| E-08 | `listActiveGiveaways` | only running/scheduled returned (D3 default), ending-soonest order, 20/page cursor |
| E-09 | `setLanguage` | users.lang flips; subsequent `getGiveaway` in fa returns fa strings; bot-side language cache invalidated |
| E-10 | authorization matrix | non-owner calling owner-scoped endpoint action (if any exposed) → endpoint `EndpointError` code `FORBIDDEN` — **verification ≠ authorization** (spec §12.3) |

### 4.3 Task tests

| ID | Test | Assertions |
| --- | --- | --- |
| K-01 | `publishGiveaway` immediate | channel post content equals stored post (entities preserved), under-post Join deep-link `t.me/<bot>?start=gw_<id>` (NOT web app — feature file §4.1 C), button style matches chosen colour, `publishedMessageId` saved, owner DM sent once |
| K-02 | `publishGiveaway` **re-run** (simulate crash-retry) | kv `sent:publish` claim → no duplicate channel post (at-most-once, L2) |
| K-03 | `drawGiveaway` seeded 10k participants, k=10 | winners rows = 10, ranks 1..10, all verified-pending; drawState has commitHash + seed + phase; **replay check**: a verification task re-computes winners from published seed + ordered participant ids → identical set/order (spec §9.2) |
| K-04 | `drawGiveaway` **double-trigger** (enqueue twice, run both) | exactly one winner set (lock + guarded claim UPDATE, spec §9.1); second run returns silently |
| K-04b | `drawGiveaway` **crash-retry** (plant `status='verifying'` + unverified winners rows + `drawRetryAt = now - 3600`) | step 0 deletes the unverified rows, the grace-clause UPDATE re-claims (spec §9.1), fresh winner set, exactly one results enqueue; re-run twice more → still one set (the giveaway can never freeze in `verifying`) |
| K-05 | `drawGiveaway` n < k (3 participants, k=1000) | 3 winners, results note "fewer participants than winners" |
| K-06 | `verifyWinners` 1000 winners | completes in 40 self-chained runs (batch 25); 2 planted ineligibilities (kicked from channel mid-giveaway) → removed with reasons + redrawn replacement for exactly 2 (same-seed continuation), results message notes "redrawn for 2 removed" |
| K-07 | `broadcastChunk` 100 synthetic users | all 100 sent exactly once (sent-claims), cursor advanced across **multiple chained runs** (proves continuation chunks are not blocked by the start lock), job kv state `{sent:100, failed:0, done:true}`; blocked users (planted 403) → `users.blocked=1` and excluded from next batch scan |
| K-08 | `broadcastChunk` 429 injection | a planted `retry_after` (staging knob) → self-re-enqueue with same cursor + delay; **no message sent to any user twice** (asserted via sent-claims over full population) |
| K-09 | `sweepDueGiveaways` | four fixtures (scheduled-due, running-endAt-due, fallback-due, stuck-verifying with stale `drawRetryAt`) → exactly 4 enqueues (`q:` counters), sweep itself performs no heavy work (elapsed < 5 s, L4) |
| K-09b | `sweepDueGiveaways` **crash-retry scan** | fixture `status='verifying'` + `drawRetryAt = now - 700` → enqueued (grace 600 s passed); fixture `status='verifying'` + `drawRetryAt = now - 60` → NOT enqueued (claim still fresh, §9.1) |
| K-10 | `sweepStaleWizards` | FSM state 25 h old (planted) → dropped; fresh state untouched |
| K-11 | `orphanSweep` | planted participants row w/ missing giveaway + tokenLedger w/ missing user → both removed, report rows in kv for admin overview |
| K-12 | `updateParticipantCount` debounce | 50 joins in a burst → ≤ 1 post-button edit per 60 s window (assert edits count), final count correct |

**L2 exit criteria:** all tests green on staging; ledger recorded; every `tasks/` module has ≥ 1 happy + ≥ 1 idempotency/retry test (map in §16).

---

## 5. Level 3 — End-to-end flows on the staging bot

Full journeys with a real Telegram client (tester accounts) + `scripts/drive-bot.mjs` assertions on screens the bot sends back (captured by the `/q` harness responses). Each flow ends with DB-state assertions.

### 5.1 Golden flows (all must pass; EN, and FA/RU variants for F-01, F-06, F-10)

| ID | Journey | Feature file ref |
| --- | --- | --- |
| F-01 | `/start` → Main Menu → every menu entry opens correct screen (Create a game = "coming soon", Giveaways hub, Active giveaways opens Mini App, Profile, Referrals, Commands, News/Support links resolve, Language) | §3 |
| F-02 | Create wizard full path: channel via `@username` → bot-admin verified → 3 required subs → post (photo+caption) → winners 10 → Right away → button "Claim" green → by_time tomorrow 18:00 (tz prompt first) → Results in channel default `Separate post` → review screen shows 4 tables + `Off (N)` + TOKENS row values (`Per friend +1, 5th +2 more, 10th +5 more`, daily on, friends off) → `See the post` preview → Launch confirm → **posted**: channel post visible with deep-link button; owner gets "posted" notification; manage card shows running + participants 0 | §4.1 A |
| F-03 | Scheduled launch: schedule +3 h → sweep publishes within 1 min after due (watch `q:` counters + channel) | §4.1 A step 5 |
| F-04 | Participant path: from channel post `Join` → bot conditions screen (❌ subs) → Subscribe buttons → `Check again` flips to ✅ → `Join` opens Mini App at `/?gw=<id>` → captcha → verify subs → join unlocks → join → token +1, participant count on post button ticks up → re-open = "already joined" | §4.1 C, §4.2 |
| F-05 | My Giveaways: two giveaways (running + draft) → listed `🟢 #id · Channel · N participants` → tap running → manage card → `All settings` expands inline → `Link trackers` shows referral-derived participants | §4.1 B |
| F-06 | Edit running: change button text/colour → channel post updates **in place**; new participant after edit sees new conditions; owner blockquote text matches feature file §4.1 (Edit view) | §4.1 Edit |
| F-07 | by_count end: target 100 reached → auto-draw within seconds → results published per `resultsInChannel` (default separate post) with winners + fingerprint; winner receives DM; owner gets results card | §4.1 A step 7a / 7c |
| F-08 | by_time end: endAt due → sweep draws within 1 min → results published | §4.1 A step 7b |
| F-09 | 3-month fallback: `fallbackAt` planted to due → sweep draws despite target unmet | §4.1 A step 7a |
| F-10 | Cancel: owner cancels → confirm → status cancelled, channel post edited with notice, participants notified (paced); card shows cancelled | §4.1 Active view |
| F-11 | Referral: user B starts via A's link → A's referral count +1, token per rules; B's profile shows referred-by; `Friends only` giveaway: C (no `referred_by`) blocked, B allowed (feature file §4.1 TOKENS) | §4.1, §4.4 |
| F-12 | Profile/Stats/Stars screens per feature file §4.3 layout; Stars = balance 0 in Phase 1 with explanation copy | §4.3 |
| F-13 | Language: switch RU → **entire** menu re-renders in place including `Main menu` button label; Mini App opens in ru; switch FA → Mini App renders RTL | §4.7 |
| F-14 | Commands screen lists the 6 commands + `/help` behaves; News/Support buttons open the right chats | §4.5, §4.6 |
| F-15 | Admin: `/admin` → overview counters live → broadcast compose → preview → send to 200 synthetic users → progress counter → cancel mid-run stops chaining, resume from cursor works → audit rows written | §11 (spec) |
| F-16 | Admin force-draw and force-cancel on a stuck giveaway; non-admin `/admin` gets "not available" + audit attempt row | §11.2 |
| F-17 | Bot kicked from channel mid-run → owner DM "re-add to continue" (auto daily retry), re-add → publish/edit resumes; 7 days unattended → auto-cancel with notice | spec §15.1 |
| F-18 | Draft lifecycle: abandon wizard → 24 h sweep expires it → `Delete draft` immediate path also works | §6.3 |

### 5.2 Device-matrix for the golden flows (L5 human pass)

Client coverage for F-01..F-18 at least once per release candidate: Telegram Desktop (Windows/macOS), Android, iOS, plus **Web K/Z** for the Mini Apps (iframe environment, spec §2.2). Rich Messages (tables, in-box buttons, details) render differently on older clients — the placeholder/update-prompt behavior (TG-13 blog) is **expected**; the test records which clients render the full rich layout and which fall back, and the launch checklist (§15) requires a screenshot set from the 3 primary clients.

---

## 6. Feature test suites (per feature file requirement)

The feature file is the requirements source of truth; this section guarantees **nothing in it is untested**. Coverage keys cite `01-features.md` sections.

| Feature file requirement | Covered by | Special assertions from the feature text |
| --- | --- | --- |
| §2 icons: tgiosicons everywhere | Unit R-lang (buttons carry `icon_custom_emoji_id` / `RichTextCustomEmoji` from config), L3 F-01 screenshots | consistent pack; no other emoji sources |
| §2 inside/outside button placement (per screen tables) | Screen-catalog unit battery asserts per-screen separation; L3 F-01/02/05 visual confirmation | e.g. conditions screen: Join INSIDE flow but rectangular below per feature file §4.1 C ("Buttons (rectangular, below the message)") — asserted structurally: `reply_markup` not rich-blocks |
| §3 Main Menu 7 rows, full-width layout, exclusions (`Subscription`, `Top chats` absent) | H-01 + catalog | `Create a game` full width + highlighted; excluded buttons asserted ABSENT |
| §4.1 hub: inside `Create giveaway` (green) + `My giveaways` (blue), outside `Menu` (red); no `My APIs` | catalog + F-02 | `My APIs` asserted absent |
| §4.1 A wizard steps 1–7 incl. presets, ≤10 subs, 1–1000 winners, tz dialog text "14:30", Results in channel | parse/validate units + F-02 | exact preset rows asserted (1/3/5/10; 20/30/50; 100/500/1000/5000; In 1/3/7 days; Right away/Schedule; By time/By count; Separate post / Reply to post / Edit original post) |
| §4.1 draft review: tables + collapsible Off(N) + tokens config + Results in channel; `Gift link`/`Results video`/`NFT` ABSENT | catalog battery | absent-fields asserted per feature file |
| §4.1 launch prompt copy + Yes/No | H-04/H-05 | "The post goes out in «Channel» right away / at scheduled time" pattern |
| §4.1 active card: summary table, All settings, Edit/Link trackers/Draw now/Cancel, Open post/Back; Link trackers totals + per-referrer list + empty state | F-05, F-10 | status vocabulary: running/scheduled/finished/cancelled |
| §4.1 edit view: blockquote copy, 4 tables + Participants `N · tokens: M`, no Friends-only toggle | F-06 + unit validate | toggle asserted absent once running |
| §4.1 B list format `<indicator> #<id> · <Channel> · <N> participants`, pagination | F-05 + catalog R3 | indicator emoji per status |
| §4.1 C conditions screen: title pattern, blockquote copy, per-condition ❌/✅ + detail ("yours is 0"), One-device line ALWAYS present, subscribe buttons per unmet channel, Join w/ Web App icon opening `/?gw=<id>`, Check again in-place update, Open post | H-02 + F-04 | One device one entry present on EVERY giveaway render (catalog asserts it in the conditions screen fixture for all configs) |
| §4.2.1 Join page: details, same conditions incl. One device, task checklist w/ live status, join gated until all done, first token on join, after-join panel (balance, invite link, daily claim), edge states (already joined / finished / not eligible w/ reason) | E-01..E-05 + Mini App suite §9 | gating asserted server-side (E-04) not only UI |
| §4.2.2 Active page: cards, inline detail (NOT another web app), back action, D2/D3 defaults | E-08 + Mini App suite | navigation never leaves the page (route assert) |
| §4.3 Profile layout: breadcrumb, PROFILE title, summary + info blockquotes, Stars/Stats/Menu rows | F-12 + catalog | Phase-1 scoping (Stars and Stats only) |
| §4.4 Referrals: link shown, count, referred_by tracked from day one, placeholder copy, optional Share button | F-11 | attribution durability across releases (E-REG regression: an account created pre-release still attributes) |
| §4.5 Commands screen + `/help` | F-14 | localized descriptions |
| §4.6 News/Support external links | F-01, F-14 | open correct chats |
| §4.7 Language: FA/EN/RU, ✅ active, immediate in-place re-render incl. Main menu label, RTL for FA across bot + both pages | F-13 + §10 | multilingual header readable by any user |
| §5.1 Phase 2 reservation: `Create a game` placeholder + Stars hooks + isolated module | F-01 (coming-soon) + import-lint + wallet interface tests | zero-refactor guarantee is CI-enforced (import-lint), wallet stubs throw NOT_IMPLEMENTED (unit) |

---

## 7. The critical batteries

These four batteries are the "must never fail" sets. A failure in any of them blocks release regardless of everything else passing.

### 7.1 Idempotency & race battery (spec §15.2)

Every side-effectful operation is fired **twice in parallel** (two concurrent `tgcloud run` invocations — the platform executes them as concurrent isolates) and exactly-once side effects are asserted:

| Op | Guard under test | Pass condition |
| --- | --- | --- |
| joinGiveaway ×2 | uq_participant + lock:join | 1 participant row, count +1, 1 first-token ledger row |
| drawGiveaway ×2 | lock:draw + guarded claim UPDATE (§9.1) | 1 winners set, one results enqueue |
| drawGiveaway crash-retry (planted `verifying` + stale drawRetryAt + unverified winners) | step-0 cleanup + grace-clause claim (§9.1) | unverified rows deleted, exactly 1 winners set after retry, no freeze in `verifying` |
| publishGiveaway ×2 | sent:publish claim | 1 channel post |
| referral attribution ×2 | uq_referral + reft: claim | 1 referrals row, 1 bonus grant |
| claimDailyToken ×2 | daily: claim key | 1 ledger row |
| broadcast user ×2 (re-run chunk) | per-user sent: claim | each user 1 message |
| cancel ×2 | status-guarded UPDATE | 1 cancel notice, 1 post edit |
| edit ×2 (double-tap) | version optimistic lock | 1 post edit; second renders "already applied"/current state |

### 7.2 Draw fairness battery (spec §9)

- **Bias (per-commit battery):** 20 independent seeds × n=1000, k=50 → per-participant selection counts within chi-square p > 0.01 (runs as a seeded batch unit suite; the 1M-draw nightly deep battery — threshold p > 0.001 — runs nightly in CI-off-peak, not per-commit; the two thresholds differ by design, do not unify).
- **Replay/audit:** for 100 random (seed, ids) fixtures — recompute winners → identical to stored; commitHash matches; the results post contains fingerprint + seed (F-07/F-08 assert the published message exposes them).
- **Order stability:** participant page cursor (id ASC) produces identical id sequence across page boundaries (no dup/loss at 5,000-page seams).
- **Concurrent join during draw:** joins at T+ε while status flips to `verifying` → rejected with GIVEAWAY_ENDED-family code; the drawn set excludes the late joiner; the late joiner's `lock:join` claim is released.
- **Crash mid-draw:** kill after winners insert but before publish (staging knob) → the giveaway sits in `verifying` with unverified rows; after the 10-min grace, the sweep's verifying-scan (spec §9.4) re-enqueues; the retry deletes unverified rows (step 0), re-claims via the grace-clause UPDATE (spec §9.1), and completes; no duplicate winners; final published result consistent. **Freeze assertion:** plant a giveaway with `status='verifying', drawRetryAt = now - 3600` (stale claim) → the next sweep tick MUST enqueue it (a crashed draw can never freeze in `verifying`).

### 7.3 Broadcast saturation battery (spec §10)

- 10,000-user synthetic broadcast on staging: completes ≤ 10 min at ~25 msg/s pacing; **zero** 429s observed at pacing ≤ 25/s (log assertion); no user receives > 1 copy (sent-claims census over population).
- Injected 429 storm (staging knob forces retry_after on 5% of sends): worker honors retry_after, never exceeds cap, finishes; claims prove no dupes.
- Blocked-user pruning: 5% planted 403s → `blocked=1`, excluded from subsequent batches; a later unblock flow (user /start again) resets the flag (H-01 resets `blocked`).
- Job control: cancel mid-run stops chaining ≤ 1 batch latency; resume continues from cursor with no re-sends; audit rows complete (initiator, text hash, counts).

### 7.4 Admin authorization battery (spec §11)

- For every admin action A ∈ {broadcast.start, broadcast.cancel, giveaway.forceDraw, giveaway.forceCancel, user.block, user.unblock, admins.add, admins.remove, audit.read} × role R ∈ {super, operator, support, non-admin}: assert allow/deny exactly per the role matrix in spec §11.2 (support: read-only; operator: no admin management; non-admin: nothing + audit attempt row).
- Crafted callback_data replay: non-admin sending `adm:broadcast:start` payload directly (via `tgcloud run` with forged from.id) → denied (callback data is not authorization, spec §16).
- Audit completeness: every allowed action in the matrix above leaves exactly one audit row; audit table has no update/delete code path (import-lint asserts no `db.update(adminAudit)`/`db.delete(adminAudit)` anywhere in `tgcloud/`).

---

## 8. Load & scale testing (100k MAU proof)

Goal: demonstrate the design numbers in spec §14 under real platform execution, and find the actual ceilings before users do. All scenarios run on staging with the seeded population.

### 8.1 Synthetic population

`scripts/seed.mjs` creates **100,000 synthetic users** (id range 9e9+, langs distributed fa 45% / en 35% / ru 20%, 10% premium, referral graph 15% attributed) via chunked batched inserts in a seeding task (§2.3 rules). Plus ~2,000 giveaways across the matrix with participants pre-drawn (5,000–100,000 participants on 3 stress giveaways).

### 8.2 Scenarios (each with pass thresholds)

| ID | Scenario | Load shape | Pass thresholds |
| --- | --- | --- | --- |
| S-01 | **Menu baseline** | sustained 20 updates/s of mixed menu taps for 30 min (p95 burst model from spec §14.1) | 0 unhandled errors (err: counters flat); p95 screen-edit latency perceived instant (assert edits succeed; Telegram-side latency not ours to measure — we assert our invocation elapsed printed by `tgcloud run` batch p95 < 500 ms); no flood-lock false positives on normal users |
| S-02 | **Join storm** | 200 concurrent `joinGiveaway` on one giveaway over 10 s (viral end); repeat with 1,000 over 60 s | all successful joins recorded exactly once; participantsCount == attempts succeeded (atomic incr); button-count debounce ≤ 1 edit/60 s; no 429s from our own send pacing |
| S-03 | **Mega-draw** | 100,000 participants, k=1,000 (spec §9.2 sizing) | draw completes: paging 20×5k; verify+redraw chain (40 runs) finishes < 15 min; memory: each run elapsed stable (no growth across cursor pages — proves no accumulation); results post + up to 1,000 winner DMs scheduled and delivered exactly once via paced worker |
| S-04 | **Midnight pile-up** | 50 giveaways with endAt within the same minute | sweep enqueues 50 draw tasks within one tick; all complete; no tick starvation (sweep elapsed stays < 5 s, L4); scheduled runs serialize but per-giveaway tasks parallelize — total wall time < 10 min |
| S-05 | **Full broadcast** | 100,000-user broadcast at free-tier pacing | completes ≈ 60–70 min (spec §10); zero cap violations (assert no 429 without retry_after honor); audit job stats match sent-claims census; blocked pruning reduces effective list across the run |
| S-06 | **Sweep efficiency** | population + matrix giveaways present; run sweep 1,440× (simulated day via direct task runs) | each sweep elapsed < 5 s (indexed scans only — regression guard against accidental table scans); enqueues only when due |
| S-07 | **Subscription-check storm** | 500 participants × 10 required channels re-verify (`Check again` stampede) | memoization holds: distinct `getChatMember` calls ≤ population×channels/300s window (log census); `RATE_LIMITED` kv errors handled gracefully (no user-facing failure); correctness preserved by draw-time live re-check |
| S-08 | **Mini App concurrence** | 500 concurrent endpoint sessions (browse + open detail + checklist verify + join) | all joins exactly-once; endpoint p95 (invocation elapsed) < 700 ms; no kv LIMIT_EXCEEDED (draft spill path unused at normal sizes — negative test: force 70 KB draft → spill to `drafts` table works, L8) |

### 8.3 Method & honesty rules

- `tgcloud run` elapsed times and `console` output are the timing evidence; **we never fabricate Telegram-side latencies** — anything we can't measure (Telegram delivery speed) is stated as such.
- Every scenario run produces a results ledger entry (date, seed, counts, elapsed, errors) — trends visible across releases.
- Failures found here feed the scale-risk table in spec §14.2 — the two documents stay in sync (a new risk ⇒ new scenario; a fixed risk ⇒ threshold tightened).

---

## 9. Mini App testing (one Web App, two pages)

### 9.1 Static/hosting checks (per Serverless Mini App docs)

- `npx tgcloud push` output URL serves the build (`https://app<app_id>.tgcloud.ai/`); `/browse` (and reserved `/arena`) resolve via `spa: true` on hard reload; content-hashed assets serve with the immutable pattern; **no** `X-Frame-Options`/restrictive frame-ancestors (iframe requirement); nothing of ours under `/api/` (assert build output has no `api/` dir — CI file check).
- Bundle budget: `gzip -c dist/assets/*.js | wc -c` CI gate ≤ 150 KB for Phase-1 chunks (spec §12.4). Arena/game chunks must be code-split out of that budget.
- **One Mini App:** Join `/?gw=` and Active `/browse` share the same origin. A second BotFather Mini App or a second `static` root is a fail.

### 9.2 Functional suite (Playwright against the served staging Mini App, with mocked `Telegram.WebApp` init data injection for the iframe environment)

| ID | Test | Assertions |
| --- | --- | --- |
| W-01 | Open Join page w/ URL `/?gw=<id>` (and a fallback case with `start_param=gw_<id>`) | details render; conditions checklist matches endpoint data; One-device line present (feature file: same list as bot) |
| W-02 | Checklist gating | `Join` disabled until every required task `done` (captcha + subs + boosts when configured); each Verify round-trips `Serverless.call` and updates one row |
| W-03 | Join + after-join panel | balance, invite link (`ref_<code>`), daily-claim button when `dailyTokenOn`; claim once per day |
| W-04 | Edge states | already-joined / finished / cancelled / not-eligible-with-reason screens per feature file §4.2.1 edge list |
| W-05 | Active page | cards list (D2 order, D3 badges); tap card → inline detail on `/browse` (same Mini App origin — no new Mini App); back returns to list with scroll position |
| W-06 | Serverless errors | endpoint `EndpointError` codes map to friendly localized toasts (NOT_ELIGIBLE etc.); platform `UNAUTHORIZED` (invalid init data) surfaces graceful re-open prompt |
| W-07 | Theme & viewport | light/dark via injected `themeParams` — CSS variables re-bind; 360/768/1280 px viewports: no horizontal scroll (RTL included); iOS safe-area respected |
| W-08 | Language sync | `setLanguage` endpoint flips both surfaces; FA renders `dir=rtl` with logical-property layout mirroring; RU/EN ltr |
| W-09 | Refresh resilience | hard reload mid-detail keeps state (spa + `gw` query / start_param fallback re-read) |

### 9.3 Cross-client pass

At least: Telegram Desktop (TDLib-based), Android, iOS, Web K — open **both pages of the one Mini App** (`/?gw=` Join and `/browse` Active) on each once per RC; record screenshots for the launch checklist. Older clients that can't render Mini Apps at all are out of scope (feature file gives no requirement); the platform's update prompt handles them.

---

## 10. i18n / RTL testing (FA/EN/RU)

- **Parity gate:** `scripts/i18n-parity.mjs` in CI — a key present in any catalog must be in all three; interpolation placeholders (`{n}`) must match across languages.
- **Render battery:** every screen-catalog fixture is rendered in all 3 languages (unit) — asserts no key leakage (raw `gw.create.title` shown to user = failure), no English fallback visible for fa/ru users, `Intl` date formats correct (FA: Persian calendar; RU: 24h; EN: locale-default).
- **RTL specifics (FA):** bot side — rich blocks flow RTL automatically (Telegram handles bidirectional text; our assertions check string content, not alignment); Mini App — W-07/W-08 assert `document.dir='rtl'`, mirrored flex layouts via logical properties, no clipped counters, mirrored navigation icons.
- **Mixed-language robustness:** user lang fa but channel title in Latin script — truncate tests cover no broken bidi (string-level assertions on truncation points using safe cut points, never mid-emoji — emoji-aware truncation unit suite).
- **Human pass:** a native Farsi speaker and a native Russian speaker run F-01..F-18 subset (menu, wizard, conditions, results) and sign off copy quality (feature file's "multilingual header" requirement included).
- **Language-switch consistency (bot + Mini App):** switching in the bot reflects in the Mini App and vice versa (E-09 + W-08); active language ✅ appears on the selector and updates immediately in place (F-13).

---

## 11. Security testing

| ID | Area | Tests |
| --- | --- | --- |
| SEC-01 | Secrets | repo scan: no bot token / `app<id>:<secret>` patterns in code or logs; `.tgcloud/` git-ignored (CI asserts `git check-ignore .tgcloud/credentials` passes); CLI never prints secret (spot-check run output) |
| SEC-02 | initData trust | endpoints never read identity from client input, only `ctx.initData` (import-lint rule: no `input.user`/`input.from` reads in `endpoints/` — grep gate); tampered init data is rejected by the platform before our code (W-06 UNAUTHORIZED case) |
| SEC-03 | Authorization | §7.4 admin battery + E-10 + H-06 (owner-scoped callbacks) |
| SEC-04 | Callback forgery | crafted callback_data fuzz set (100 malformed/hostile payloads: wrong area, foreign ids, oversized args, `gw:cancel:<someone-elses-id>`) → all safe-denied or ignored, no state change, no unhandled throw (fuzz harness over `handlers/callback_query` via `tgcloud run`) |
| SEC-05 | Input validation | wizard free-text fuzz (10k random strings through parsers — no crash, all rejections localized); number inputs boundary set (0, 1, 1000, 1001, 2^31, negative, float); button-text length 41 chars rejected; post media oversize rejected early (L11 caps) |
| SEC-06 | Flood & abuse | H-07 + burst load (100 taps/10 s) → guard trips, no API calls beyond threshold per user; captcha lockout path (E-05); one-account-one-entry structural test (same user joins twice → ALREADY_JOINED / uq_participant absorbs; two different users with identical platform fingerprint → BOTH join successfully — the fingerprint is advisory-only and must never block, spec §8.10/D13; admin review view surfaces the shared fp) |
| SEC-07 | Content safety | stored post entities round-trip verbatim (no re-parsing/injection — deep-equal fixture); no HTML parse_mode anywhere (import-lint: parse_mode forbidden; rich blocks only) |
| SEC-08 | Data minimization | schema review: no phone/email/location columns; user purge path (admin delete) removes user + participants + referrals edges (orphanSweep verifies) |
| SEC-09 | Audit integrity | §7.4 audit completeness + append-only lint |

---

## 12. Observability verification & chaos drills

### 12.1 Counters exist and move

- Each `q:<task>` increments on enqueue and decrements on completion (asserted in K-* tests via counter deltas, spec §17).
- `err:<module>` and `api:429` counters increment in every catch block — a unit/lint gate requires every `catch` in `tgcloud/` to either rethrow or bump a counter (no silent swallowing; import-lint AST check).

### 12.2 Health sweep verification

The 03:00 UTC daily health sweep on staging (and prod read-only analog): token ledger vs kv balance reconciliation (planted drift → alert row + admin DM), stuck-verifying detection (>2 h), orphan report — each verified by planting the exact condition and watching the DM arrive (K-11 + drill D-03).

### 12.3 Chaos drills (quarterly, staging; post-incident, prod-informed)

| ID | Drill | Injected | Expected recovery |
| --- | --- | --- | --- |
| D-01 | Task killed mid-broadcast | delete claim TTL planted / force job lock expiry | resume-from-cursor, zero dupes (§7.3 claims census) |
| D-02 | Draw crash before publish | staging kill knob | §7.2 crash case: clean retry, consistent results |
| D-03 | Bot kicked from channel | real kick on staging | owner DM + 7-day auto-cancel ladder (F-17) |
| D-04 | Webhook out of sync | deploy a handler via partial push | `status` flags; `webhook sync` restores; `--drop-pending` behavior understood (documented decision: never drop pending in prod unless incident demands) |
| D-05 | Teammate overwrote deploy | second machine pushes | push rejected (optimistic concurrency); fetch → pull → re-push flow rehearsed |
| D-06 | Schema drift | edit schema.js without migrate | `status` shows pending; migrate --dry-run classifies; **no accidental data change on push** (L15 verified live) |
| D-07 | kv storage full | fill staging kv to limit | LIMIT_EXCEEDED paths: draft spill works; writes that need space fail gracefully; deletes still work (per platform behavior) |

### 12.4 Production shadow monitors (post-launch)

Daily automated audit (read-only `tgcloud run` of a monitor task against prod): queue depth gauges, 429 counter trend, giveaway stuck-in-verifying census, broadcast job orphans, unreconciled token drift. Output posts to the support group channel. **A monitor that finds anything is a P2 incident by definition** (see §14).

---

## 13. Migration & deploy testing

| ID | Test | Assertions |
| --- | --- | --- |
| M-01 | Fresh deploy | `push` + `migrate` on empty staging DB → all tables created; `migrate --dry-run` reports zero pending (R2 gate, spec §5.2) |
| M-02 | Additive migration | add a column + index on a branch → `migrate` classifies `safe`, applies in one step; old code still runs against new schema during the transition (deploy-order test: migrate BEFORE push of dependent code — the runbook order is: push code that tolerates both → migrate → push dependent code; rehearsed) |
| M-03 | Destructive guard | `.deprecated()` column → `warning` status, individual confirm required; `--yes` never used on warnings (process gate; rehearsed in D-06) |
| M-04 | Type change | planted `text→integer` change → `manual` status with guidance; hand-migration script reviewed & dry-run on staging copy |
| M-05 | Orphan behavior | no-FK enforcement: delete a giveaway row directly → orphanSweep finds participants/winners rows; app-level cascade delete (cancel flow) removes children in the right order (unit: delete order asserted) |
| M-06 | Rollback rehearsal | revert a commit → pull → push; data untouched (additive-only policy); staging journey re-passes |
| M-07 | Schedule deploy | add/modify `"schedules"` block → full push deploys; partial (named-file) push leaves schedules untouched (documented platform rule verified); removed schedule stops next push; `{}` clears all |
| M-08 | Mini App deploy | front-end change without rebuild → push deploys stale dist (documented trap) — CI gate: `npm run deploy` (build-then-push) is the only sanctioned path; static-diff asserted |

---

## 14. Bug severity, triage & regression policy

| Severity | Definition (examples) | Response |
| --- | --- | --- |
| **P0** | Draw unfairness/reproducibility broken; double-send to users; data loss; auth bypass; broadcast cap violation | freeze deploys; hotfix; post-mortem + new regression test mandatory before close |
| **P1** | Feature journey broken for a language; idempotency edge (rare dupe); sweep misses a due draw; Mini App join gate bypassed | fix within 24 h; regression test added |
| **P2** | Monitor found drift/stuck job; cosmetic rich-block breakage on a client; copy error | fix in next scheduled release; ledger note |
| **P3** | Minor UX, non-blocking | backlog |

**Regression policy:** every closed P0/P1 requires (a) a failing test that reproduces it, committed before the fix, and (b) the test permanently in the suite (id prefixed `REG-`). The traceability matrix (§16) gains a row. Releases re-run the full L1–L3 suites plus the four critical batteries — no exceptions, no "just the changed module".

---

## 15. Release gates & launch checklist (R)

No production push happens unless every gate below is green on the release candidate. This list is the single source for go/no-go.

**R1 — Code & gates**
- [ ] L1 unit suites 100% pass (incl. RNG replay + screen catalog 100% catalog coverage)
- [ ] L2 module-run ledger all-green on staging (H-*, E-*, K-* complete)
- [ ] L3 golden flows F-01..F-18 pass on staging (EN full; FA + RU for F-01/06/10/13 minimum)
- [ ] Critical batteries §7.1–7.4 pass (idempotency, draw fairness, broadcast saturation, admin auth)
- [ ] Load scenarios S-01..S-08 pass with recorded ledgers; no new threshold regressions vs last release
- [ ] Mini App suite W-01..W-09 + bundle-size gate + hosting checks pass
- [ ] i18n parity gate + native-speaker sign-off recorded
- [ ] Security suite SEC-01..SEC-09 pass
- [ ] import-lint (domain isolation) + no-parse_mode + no-FK lint + audit-append lint all pass
- [ ] No TODO/FIXME/console.log-debug in diff (CI grep gate; `console.error/warn` allowed per spec §17)

**R2 — Schema & deploy hygiene**
- [ ] `npx tgcloud status` clean vs staging (no drift); prod drift reviewed
- [ ] `migrate --dry-run` on staging: zero pending after apply; any prod-pending changes classified & runbook-ordered (M-02 order: tolerant code → migrate → dependent code)
- [ ] Schedules block diffed intentionally (M-07); `npx tgcloud tasks` queue empty-ish, no orphan jobs
- [ ] Webhook in sync (`npx tgcloud webhook`); allowed_updates matches deployed handlers
- [ ] Rollback plan written for the specific diff (M-06)

**R3 — Operational readiness**
- [ ] Admin roster seeded (super + on-call operator); `/admin` reachable for each
- [ ] News channel & support group links live and correct in `config.js`
- [ ] Monitor task (§12.4) deployed and its first daily report received in support group
- [ ] Runbook (spec §17) linked in team wiki; on-call knows the 4 chaos drills relevant to this diff
- [ ] BotFather prod settings verified: Serverless on, commands localized ×3, **one** Mini App, menu button → `/browse` on that origin, Join buttons use `/?gw=<id>` on the same origin, Premium owner account checked (custom emoji render)

**R4 — Launch-day shadow pass**
- [ ] First 100 real users: watch err: counters, 429 trend, join success rate (support channel feedback)
- [ ] First real giveaway end: verify results post + winner DM + fingerprint present (manual check against staging-verified behavior)
- [ ] 48 h post-launch: re-run §12.4 monitor review; declare launch stable when zero P0/P1 open and monitors clean for 48 h

---

## 16. Traceability matrix: spec law → test

Every runtime law (spec §4), critical invariant, and feature-file requirement maps to at least one concrete test. This matrix is the completeness proof both directions.

| Spec law / invariant | Tests (this doc) |
| --- | --- |
| L1 no timers → 24 h task horizon, sweeps for later work | K-09, K-10, F-03, F-08, F-09, M-07 |
| L2 at-most-once tasks, no blind retry | K-02, K-04, §7.1 all rows, §7.2 crash case, D-01, D-02 |
| L3 enqueue-fanout limit → self-chaining | K-06 (40-run chain), K-07, §7.3 saturation |
| L4 schedules thin & serialized | K-09 (elapsed < 5 s), S-04, S-06 |
| L5 no FKs → app integrity + sweeps | M-05, K-11, orphan unit tests |
| L6 async db + raw-mode pitfalls | T-BOUND, L2 read-back assertions, chunked-insert test in seed |
| L7 no npm/fs → pure lib | T-BOUND, SEC-01 |
| L8 kv 64 KB / draft spill | S-08 negative case, K-10, SEC-05 |
| L9 atomic kv ops (no read-modify-write) | §7.1 (join/count/claim rows), S-02 |
| L10/L10b flood caps & getChatMember admin requirement | §7.3, S-05, S-07, F-17, K-01 (admin check at intake) |
| L11 file_id persistence & size caps | K-01 (re-post uses file_id), SEC-05 oversize reject |
| L12 rich messages only for in-box UI | screen-catalog battery, SEC-07 (no parse_mode lint) |
| L13 custom emoji Premium dependency | buttons unit (degrade path R4), R3 BotFather Premium check |
| L14 initData verified → still authorize | E-10, SEC-02, SEC-03, §7.4 |
| L15 push ≠ migrate | M-01..M-06, D-06, R2 |
| L16 deployed state mirrors folder | CI `status` gate, D-05 |
| L17 bots can't start conversations | broadcast list = started users only (S-05 census, H-01 sets started) |
| L18 BotApiError contract (429/403/400 handling) | K-08 (429), K-07 (403), R2 swallow unit, §15.1 taxonomy rows in L2 |
| Draw commit-then-reveal fairness (spec §9) | §7.2 battery, K-03, K-05, K-06, F-07/F-08 |
| Broadcast pacing (spec §10) | §7.3, S-05, K-07, K-08 |
| Admin roles & audit (spec §11) | §7.4, F-15, F-16, SEC-09 |
| Mini App one bundle, two Phase-1 pages (spec §12) | W-01..W-09, E-01..E-10 |
| i18n + RTL (spec §13) | §10 suite, F-13, W-08 |
| Phase-2 isolation (spec §18) | import-lint CI, F-01 coming-soon, wallet stubs unit |
| Capacity model (spec §14) | S-01..S-08 thresholds |
| Feature file §2/§3/§4.x/§5.1 requirements | §6 table (row-per-requirement) |

**Maintenance rule:** a new spec law or feature requirement requires a new matrix row in the same PR — reviewers reject "tested later".

---

*End of testing & QA specification. Companion: `spec/02-technical-spec (1).md`.*
