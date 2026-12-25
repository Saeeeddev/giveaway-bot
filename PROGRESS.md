# Progress ledger
Every task must append its status here. Never edit or delete past entries.

| Task | Status | Date | Notes |
| --- | --- | --- | --- |
| 0.1 | blocked (scaffold complete; staging login/push gate pending CLI token) | 2026-12-17 | Scaffold from `npm create @tgcloud/bot@latest . -- --no-git` + spec §3 layout; see details below. |
| 0.1 (re-verify) | done — already complete; all entry checks and gates re-verified green | 2026-12-17 | Second session (resume protocol step 3): full re-verification, no code changes needed; fresh gate evidence in the section at the bottom. |
| 0.2 | done — test toolchain scaffolds shipped; all gates green on the empty tree | 2026-12-17 | Added `scripts/{test-unit,tgr,seed,drive-bot,loadgen,i18n-parity,import-lint,migrate-dryrun}.mjs`, `scripts/lib/harness.mjs`, `tests/l2/definitions.mjs` (+ demo marker fixture), devDependency `json5`; see details below. |
| 0.3 | done — `lib/config.js` constants + unit suite green; `tgcloud.jsonc` reviewed (unchanged) | 2026-12-17 | Added `tgcloud/lib/config.js`, `tests/unit/config.test.mjs`; TTL/key/style/URL/emoji/phase contracts verified; see details below. |
| 1.1 | done — canonical `schema.js` (12 tables) applied on staging (12 safe migrations, dry-run zero pending) + inventory unit suite green | 2026-12-17 | Replaced schema stub with spec §5.2 verbatim; added `tests/unit/schema.test.mjs`; staged revision 2; see details below. |
| 1.2 | done — pure parsers + emoji/bidi-safe truncation + timezone math; 57 new unit tests green (parse/truncate/tz 100% lines & funcs) | 2026-12-17 | Added `tgcloud/lib/text/parse.js`, `tgcloud/lib/text/truncate.js`, `tgcloud/lib/time/tz.js`, `tests/unit/text/parse.test.mjs`, `tests/unit/time/tz.test.mjs`; see details below. |
| 1.3 | done — render engine (table/buttons/details/banner/markup) + screen-catalog framework + SDK-free send layer; 59 new unit tests green (new lib 100% lines), import-lint green | 2026-12-18 | Added `tgcloud/lib/render/{table,buttons,details,banner,markup}.js`, `tgcloud/lib/render/screens/catalog.js`, `tgcloud/lib/telegram/send.js`, `tests/unit/render/*.test.mjs`, `tests/unit/screens/catalog-framework.test.mjs`; see details below. |
| 1.4 | done — en/fa/ru catalogs (388 keys each) + pure `t()` + deterministic Mini App messages export + activated i18n parity gate; 28 new unit tests green (173 total), parity/import-lint green | 2026-12-18 | Added `tgcloud/lib/i18n/{en,fa,ru,t}.js`, `scripts/export-messages.mjs`, `miniapp/src/messages.json`, `tests/unit/i18n/*.test.mjs`; updated `scripts/i18n-parity.mjs` + `package.json` (`messages-export`); see details below. |
| 1.5 | done — pure kv-backed wizard FSM reducer + injected kv store adapter; 37 new unit tests green (210 total), wizard/fsmStore 99.41%/100% lines, import-lint/parity green | 2026-12-18 | Added `tgcloud/lib/fsm/wizard.js`, `tgcloud/lib/fsm/fsmStore.js`, `tests/unit/fsm/wizard.test.mjs`; see details below. |
| 1.6 | done — pure commit-then-reveal RNG (`draw.js`) + security guards (`guards.js` + thin `guardsStore.js`); 47 new unit tests green (257 total), all security modules 100% lines/branches/funcs, nightly 1M RNG battery passed, import-lint/parity green | 2026-12-18 | Added `tgcloud/lib/security/{draw,guards,guardsStore}.js`, `tests/unit/security/{draw,guards}.test.mjs`; see details below. |
| spec-validity 0.1–1.6 follow-up | done — code leftover from the old invalid spec aligned; staging migrate pending CLI token | 2026-12-21 | Added `giveaways.resultsInChannel`; moved `lock:broadcast` to kv; Results-in-channel i18n 7c keys; 258 unit tests green; see details below. |
| plan-shorten | done — agents execute S1–S11; full micro-plan archived | 2026-12-22 | `spec/implementation-plan.md` is the short session plan (same Phase 1 end result). Old prompts moved to `spec/implementation-plan-full.md`. AGENTS.md no longer requires reading all specs every run. |
| S1 | done — remaining pure domain (users, channels, wallet, validate/entry) | 2026-12-22 | Injected-adapter modules + QA §3 wallet/validate/entry unit suites; 323 tests; see details below. |
| S2 | done — core bot surfaces (handlers, screens, callbacks); staging push blocked (no CLI token) | 2026-12-22 | Main Menu + hub/profile/stars/stats/referrals/commands/language; /start ref_/gw_; /q staging harness; H-01/H-03 unit; 345 tests; see details below. |
| S3 | done — create wizard + publish + sweeps; staging push blocked (no CLI token) | 2026-12-22 | FSM steps 1–7 + tz/filters/review/launch; publishGiveaway claim; thin sweeps + schedules; 355 tests; see details below. |
| S4 | done — owner management (list/manage/edit/cancel/lost-admin); staging push blocked (no CLI token) | 2026-12-22 | My Giveaways 5/page; manage card; link trackers; optimistic edit; guarded cancel; bot-kicked ladder; 362 tests; see details below. |
| S5 | done — join bot conditions + Mini App endpoints; staging push blocked (no CLI token) | 2026-12-22 | Conditions screen; Join `/?gw=`; check-again memo; getGiveaway/verifyTask/joinGiveaway/getMyStatus/claimDailyToken; 372 tests; see details below. |
| S6 | done — draw + results; staging push blocked (no CLI token) | 2026-12-22 | drawGiveaway claim/commit-then-reveal; verifyWinners 25/run + same-seed redraw; resultsInChannel publish + paced DMs; 390 tests; see details below. |
| S7 | done — broadcast + admin; staging push blocked (no CLI token) | 2026-12-22 | broadcastChunk 25/run start-only lock; admin 6 screens + roles + append-only audit; health sweep 03:00 UTC; 401 tests; see details below. |
| one-mini-app spec | done — Features/technical/QA/plan: one Mini App, two pages; games later in same app | 2026-12-22 | Specs + S8 leftovers only; S1–S7 code already one origin. See details below. |
| S8 | done — Mini App ship (two pages, one bundle); staging push blocked (no CLI token) | 2026-12-22 | Vite React `/` Join + `/browse` inline; listActiveGiveaways + setLanguage; dist/ static source; 414 tests; see details below. |
| S9 | done — hardening after ship; staging first full push + one safe migrate | 2026-12-22 | import-lint families + SEC-01..09 + 3-lang battery + M/D rehearsals; 427 tests; staging app9201387978 revision 3; see details below. |
| wizard-launch-fix | done — create wizard no longer launches invalid drafts, orphans rows, or drops real error keys | 2026-12-23 | Guarded launch + draft reuse + persist-after-validate channel picks; validate/admin i18n keys; 444 tests; see details below. |
| channel-api-join-lock-fix | done — channel resolve uses Bot API object params, keeps API error details, honors L10 bot-admin state, and enforces the join lock | 2026-12-23 | resolve getChat/getChatMember params + apiError; membershipLive/drawPlatform use channel.isBotAdmin; cache.add join lock gates and releases; 449 tests; see details below. |
| captcha-i18n-conditions-fix | done — captcha fails closed on missing/expired challenge, uses fresh secure seeds, and condition details are localized with raw-row channel resolution | 2026-12-23 | evaluateCaptcha validates expected/answer integers; handleGetGiveaway uses secureSeed; entry.js uses t() + checks.requiredChannels; 454 tests; see details below. |
| giveaways-hub-screen | done — Menu Giveaways opens the Channel giveaways hub matching feature §4.1 and the reference layout | 2026-12-25 | Hub copy + gift heading; Create/My giveaways inside, Menu outside; My APIs omitted per F §4.1; 469 tests; see details below. |
| giveaways-hub-nav-fix | done — Giveaways hub sends as a rich card, chat Menu lists /menu (admins also /admin), and fresh navigation deletes the previous bubble | 2026-12-25 | Inside-button custom emoji alternative_text is a unicode emoji; sendRichMessage no longer 400s RICH_MESSAGE_EMOJI_INVALID; 471 tests; see details below. |
| wizard-steps-nav | done — create wizard shows n/8 titles, Refresh on Channel or chat, one-step Back, re-entry defaults, and full-width lone inside buttons | 2026-12-25 | Step 1 Refresh reloads connected channels; Back pops one step and sub-phases; forward re-entry resets the next step from the previous default; single inside buttons omit align so Telegram draws them full-width; 475 tests; see details below. |
| miniapp-emerald-join | done — Mini App uses the emerald full-page design, original 3D dice, language menu, required channels, and device/IP join guard | 2026-12-25 | Join and browse restyled; fake participant avatars removed; real counts kept; same device or IP cannot enter twice with another Telegram id; 476 tests; see details below. |
| join-notice-wizard-ui | done — join sends a participant notice, Mini App requests fullscreen, and wizard draft/winners/start/schedule/button/colour screens match the reference layout | 2026-12-25 | Schedule asks for the local clock when timezone is missing, then accepts 18:00, 25.09 18:00, tomorrow 18:00, and in 2 hours; 479 tests; see details below. |
| results-step-ui | done — Results, participant count, and results time screens match the reference prompts, quotes, and buttons | 2026-12-25 | Count screen shows the 90-day fallback date; time screen lists 30.09 18:00, tomorrow 18:00, and in 3 days; 480 tests; see details below. |
| winners-row-layout | done — Winners shows 1 3 5 10 on the first row and 20 30 50 on the second; participant counts 100 500 1000 5000 share one row | 2026-12-25 | Inside-box rows now allow Telegram’s 1–8 buttons, so the reference four-button rows render; 480 tests; see details below. |
| stretch-inside-buttons | done — multi-button inside rows stretch across the message bubble like the reference wizard screens | 2026-12-25 | Rich button rows omit align, which Telegram draws full-width; 480 tests; see details below. |
| draft-results-custom-text | done — custom button text asks for a label, draft tables drop the Value header, and results show winners, owner counts, and giveaway ids | 2026-12-25 | Count endings fall back after 6 months; fake device/IP joins are counted; 482 tests; see details below. |
| entry-filters-layout | done — Mini App character removed, draft Entry filters match the reference table and buttons, and required channels can be added more than once | 2026-12-25 | Captcha and Premium buttons are green when on and red when off; account level and boosts are editable; Countries omitted because Telegram does not expose country; 486 tests; see details below. |
| draft-time-start-choice | done — draft Time opens the Start choice with Right away and Schedule before the posting-time screen | 2026-12-25 | Time no longer jumps straight into schedule; 486 tests; see details below. |
| boosts-level-screens | done — draft Boosts and Account level open the reference choice screens, including custom amounts | 2026-12-25 | Account level now reads Telegram getChat rating.level; 486 tests; see details below. |
| draft-results-back-fix | done — opening Results from the draft and going back keeps the saved ending and no longer shows the results-choice error | 2026-12-25 | Results edit no longer resets endCondition; 486 tests; see details below. |

## Task 0.1 — Project scaffold, AGENTS.md, staging bot login (2026-12-17)

**Status:** blocked on the staging-bot gates (no CLI token available in this
session); all local scaffold deliverables are complete.

**Done:**
- Bootstrapped with `npm create @tgcloud/bot@latest . -- --no-git` (installed
  `@tgcloud/cli@^0.3.0` devDependency, created `docs/tgcloud-sdk.md`,
  `.tgcloud/` machine state is git-ignored).
- Created the exact spec §3 folder skeleton: `tgcloud/{handlers,endpoints,tasks}`
  (flat, empty), `tgcloud/lib/{i18n,render,giveaways,wallet,users,channels,fsm,security,text,time,domains/games}`,
  `miniapp/` + `miniapp/src/`, `scripts/`, `tests/unit/{text,time,security,render,screens,fsm,i18n,giveaways,wallet,entry}`.
  Empty dirs carry `.gitkeep` so git preserves them.
- Deleted the scaffold sample `tgcloud/handlers/message.js` (no handlers yet;
  `npx tgcloud status` lists only `tgcloud/schema.js` as new).
- `tgcloud/schema.js` is an empty placeholder module (`export {}`) — contents
  are task 1.1.
- `tgcloud.jsonc`: `$schema` (`./node_modules/@tgcloud/cli/schema/tgcloud.json`),
  `"static": { "source": "dist", "spa": true, "immutable": ["/assets/*"] }`,
  `"schedules": {}`.
- `AGENTS.md` (repo root): runtime laws L1–L18 condensed, conventions (db
  awaited, unix seconds, `.js` relative imports, `t()` for all strings, no npm
  at runtime, pure screens, idempotency §15.2, scope fence, PROGRESS protocol,
  `tgcloud run` debug loop, push only at phase ends).
- `.gitignore`: `.tgcloud/`, `node_modules/`, `miniapp/dist/`, `.env*`.
- `package.json` scripts: `test-unit`, `i18n-parity`, `import-lint`,
  `migrate-dryrun`, `deploy` (placeholder failing with "miniapp not built until
  Phase 8"), plus scaffold's `status`/`run`.

**Blocked: task 0.1 (staging login + first push gate)**
- Tried: looked for `TGCLOUD_TOKEN` (unset) and `~/.tgcloud` / `.tgcloud/credentials`
  (absent). `npx tgcloud login` requires an interactive terminal and a token of
  the form `app<id>:<secret>` from BotFather → staging bot → Serverless → CLI
  Access; no staging token exists in this environment. `npx tgcloud status`
  currently reports "Not linked to a bot yet." (it succeeds offline and lists
  the un-deployed local modules).
- Needed from the operator: either `TGCLOUD_TOKEN=<staging CLI token>` in the
  environment or run `npx tgcloud login` interactively in the repo root with
  the **staging** bot token (never production), then:
  1. `npx tgcloud status` (entry check after link)
  2. `npx tgcloud push` (skeleton with no handlers; confirm 0 modules flagged)
  3. `npx tgcloud status` again → cloud empty & in sync.
- Smallest safe workaround: none at the scaffold level — the layout/config is
  final; only the live link/push verification is pending.

**Deviations / notes:**
- Plan §0.1 assumed the three spec files live at repo root; in this repo they
  are under `spec/` (with `implementation-plan.md` lowercase and
  `02-technical-spec (1).md`). They were treated as read-only contract and not
  moved.
- `miniapp/dist/` is git-ignored per task step 6, so the folder is not
  committed (created in Phase 8 by the build).
- `scripts/*.mjs` targets do not exist yet by design (task 0.2 creates them);
  `npm run deploy` intentionally fails with the Phase-8 note.

**Flagged (for task 0.2):** create `scripts/test-unit.mjs`, `scripts/i18n-parity.mjs`,
`scripts/import-lint.mjs`, `scripts/migrate-dryrun.mjs` referenced by package.json.
**Flagged (for task 8.1):** `tgcloud.jsonc` sets `"static": { "source": "dist" }`
(verbatim from task 0.1 step 4), which the CLI resolves relative to the project
root (`./dist`), while spec §3 places the Mini App build output at
`miniapp/dist/`. Either the Vite `outDir` must be `../dist` or the `source` must
be adjusted in 8.1; `npx tgcloud status` currently warns `folder "dist/" not
found` (expected until Phase 8).

## Task 0.1 — completion update (2026-12-17)

**Status: done.** The `.env` file (git-ignored) was updated by the operator with
the CLI access token of a fresh staging bot (`app9201387978`, revision 0,
0 modules). `.env` holds the secret only and is never committed.

- `npx tgcloud fetch` → snapshot refreshed: 0 modules, revision 0.
- `npx tgcloud push tgcloud/schema.js` → deployed the skeleton (1 module:
  `tgcloud/schema.js` placeholder; NO handlers, 0 modules flagged).
- `npx tgcloud status` → `Working directory clean.`, `Local revision: 1`,
  `Webhook: in sync`. Only the expected `Static (dist/) folder not found`
  warning remains (Mini App build arrives in Phase 8).
- Note: before the operator swapped tokens, `.env` briefly pointed at
  `app8763909692` which had 46 old modules (old bot); `push` correctly refused
  to overwrite without `--force`, nothing was pushed there, and `--force` was
  never used.
- Gate results: `tgcloud status` works and is in sync; local folder matches
  spec §3; commit exists (`task 0.1: Project scaffold, AGENTS.md, staging bot login`).

## Task 0.1 — re-verification pass (2026-12-17, second session)

**Status: already complete — re-verified, nothing rewritten** (Master Preamble
resume protocol step 3). A new session was asked to execute task 0.1; the entry
check found every deliverable present and every gate green, so no code was
touched. Fresh evidence:

- **Entry check:** `npx tgcloud status` → `Linked to app9201387978 (from env)`,
  `Local revision: 1`, `Working directory clean.` Only the expected
  `Static (dist/) folder not found` warning remains (Mini App build arrives in
  Phase 8 — already flagged for task 8.1 above).
- **Layout (spec §3):** `find tgcloud miniapp scripts tests` shows
  `tgcloud/schema.js` (placeholder `export {}` — contents are task 1.1),
  `handlers/` `endpoints/` `tasks/` flat with `.gitkeep` only (scaffold sample
  deleted), `lib/{i18n,render,giveaways,wallet,users,channels,fsm,security,text,time,domains/games}`,
  `miniapp/src/`, `scripts/`, and `tests/unit/{text,time,security,render,screens,fsm,i18n,giveaways,wallet,entry}`
  (QA §3 subdirs). Names match spec §3 exactly.
- **First-push gate:** revision 1 is the skeleton deploy — NO handlers exist
  locally or in the cloud; `status` flags 0 modules (clean).
- **Config:** `tgcloud.jsonc` = `$schema` + `static: { source: "dist", spa:
  true, immutable: ["/assets/*"] }` (spec §2.2 verbatim) + `schedules: {}`;
  `package.json` scripts per QA §2.2 (`test-unit`, `i18n-parity`,
  `import-lint`, `migrate-dryrun`, `deploy` placeholder failing with the
  Phase-8 note) plus scaffold `status`/`run`.
- **Secrets:** `git check-ignore -v .tgcloud .env node_modules` → all ignored
  (`.gitignore` lines 1/4/2); `TGCLOUD_TOKEN` lives only in git-ignored `.env`;
  token value never printed or logged.
- **Git:** `293c3e4 task 0.1: Project scaffold, AGENTS.md, staging bot login`
  present; tree clean before this entry's own commit.

No deviations, no new flags. Existing flags for tasks 0.2 and 8.1 above stand.

## Task 0.2 — Test toolchain: tgr driver, seed, drive-bot, loadgen scaffolds (2026-12-17)

**Status:** done. Spec refs read before coding: QA §2.2 (toolchain contract),
QA §2.3 (test data rules), QA §8.1 (synthetic population), S §19
(deployment/CI gates), Appendix D row 0.2. Out of scope respected: no real
test cases, no platform logic, no `tgcloud/tasks/seed.js` (deferred to 10.1).

**Files created/changed:**
- `scripts/lib/harness.mjs` — shared helpers: `.env` loader, `npx tgcloud`
  spawn wrapper (captures stdout/stderr/elapsed), `tgcloud run` output parser
  (JSON5 return line + CLI elapsed ms; handles JSON5 objects and unquoted plain
  string returns), declarative assertion engine (`equals`, `notEquals`,
  `contains`, `notContains`, `truthy`, `falsy`, `exists`, `length`, `match`,
  `marker`), run-id generator.
- `scripts/test-unit.mjs` — discovers `tests/unit/**` test files and runs
  `node --test --experimental-test-coverage`; exits non-zero on failures;
  empty suite exits 0 with warning (`[test-unit] No test files found ...`).
- `scripts/tgr.mjs` — L2/L3 driver: loads `tests/l2/definitions.mjs` keyed by
  test ID, wraps `npx tgcloud run <module> '<json5 payload>'` (+ optional
  `--ctx`), captures returned JSON and CLI elapsed, applies declarative assert
  blocks, prints pass/fail + elapsed, supports `--id`, `--demo`,
  `--include-demo`, `--bail`, `--record`, `--run-id`, `--results-dir`,
  `--list`; writes `tests/results/<run-id>.json` ledger with per-test
  pass/fail/elapsed/run elapsed/CLI elapsed.
- `tests/l2/definitions.mjs` + `tests/l2/fixtures/demo-marker.txt` — 2 DEMO
  definitions marked `demo: true`: `DEMO-01` trivially true assertion,
  `DEMO-02` marker-file assertion (`tgr-demo-marker`). Skipped automatically
  once any non-demo definition exists.
- `scripts/seed.mjs` — synthetic population scaffold per QA §2.3/§8.1:
  id range starts at `9_000_000_000 + seed` (default seed 1, count 100,000),
  full 1,152-row giveaway matrix (6×2×2×2×2×4×3), SQLite variable-cap chunk
  planning (`chunkRows`/`planChunks`, cap 900 vars below 999), payload builder
  for `tasks/seed`; `--self-check` validates parameters/id range/matrix/chunks
  with no DB access. Without `--self-check` it delegates to
  `tgcloud run tasks/seed` only if `tgcloud/tasks/seed.js` exists; otherwise
  warns and exits 0 (seeding task lands in task 10.1).
- `scripts/drive-bot.mjs` — L3 journey driver scaffold: `JourneyRegistry` +
  `normaliseJourney`/`normaliseStep`, step expectations
  (`send`/`callback` → `{ screen, contains, notContains, excludes, path,
  equals, ..., assert }`), `runJourney`, staging `/q` transport via
  `tgcloud run handlers/message` (`text: '/q <step JSON>'`, tester id from
  synthetic range), optional `tests/l3/journeys.mjs` loader, `--list`,
  `--journey`, `--bail`, `--self-check` (fixture engine proof, no staging).
- `scripts/loadgen.mjs` — L4 concurrent runner scaffold: bounded worker pool
  (`runPool`, concurrency knob default 5, peak tracking), ad-hoc
  `--module/--payload/--count/--concurrency/--seed`, optional
  `tests/l4/scenarios.mjs` registry (Phase 10), per-invocation ok/elapsed/CLI
  elapsed, `--record` ledger to `tests/results/<run-id>.json`, `--self-check`
  pool proof without staging.
- `scripts/i18n-parity.mjs` — inactive (green warning) until
  `tgcloud/lib/i18n/{en,fa,ru}.js` exist; when present: requires all three,
  flat key→string maps, key parity across en/fa/ru, `{placeholder}` parity,
  and scans rendered fixture JSON under `tests/fixtures/{rendered,screens}/`
  for raw `${` / `{name}` leftovers.
- `scripts/import-lint.mjs` — domain isolation gate: `lib/giveaways/**` must
  not import `lib/domains/games/**`; `lib/domains/games/**` may import only
  itself + allowlist (i18n, render, fsm, telegram, security, time, text,
  config). Scans existing `.js`/`.mjs` files; passes trivially on empty tree;
  structure ready for task 9.1's 10 rule families.
- `scripts/migrate-dryrun.mjs` — loads `.env`, runs
  `npx tgcloud migrate --dry-run`, exits non-zero on non-zero CLI exit, any
  pending schema change (`Schema out of sync`/dry-run notice), or local
  schema divergence; passes only on `No schema changes` clean output;
  `--self-check` proves classification offline.
- `package.json`/`package-lock.json` — added direct devDependency
  `json5@^2.2.3` (already transitive via `@tgcloud/cli`) so the harness can
  parse the CLI's JSON5 return line. No new npm scripts added (0.1 fixed
  `package.json` scripts per QA §2.2).

**DECISION:** `scripts/lib/harness.mjs` parses `tgcloud run` output with
JSON5 (the CLI's `formatRunReturn` uses `JSON5.stringify`, e.g. `{ok:true}`,
and returns plain strings unquoted). Task 0.2 did not name a parser; declared
`json5` as a direct devDependency rather than relying on CLI hoisting.
Affected: `scripts/lib/harness.mjs`, `scripts/tgr.mjs`.

**Verification / gates (all on empty project tree):**
- `npm run test-unit` → exit 0, warning `No test files found under tests/unit/`;
  with temporary passing test file → exit 0 + coverage report; with temporary
  failing test file → exit 1 (probe files removed).
- `node scripts/tgr.mjs --demo` → `2 passed, 0 failed` (both DEMO defs green,
  `[demo]` tag); `--record` ledger shape verified in temp results dir;
  temporary failing definitions → `--bail` stopped after 1 (`not run 1`,
  exit 1), without bail ran both and exit 1; restored.
- `node scripts/seed.mjs --self-check` → exit 0 (`seed=1, count=100000,
  idRange=9000000001..9000100000, matrix=1152 rows (9 chunks), userChunks=893`);
  default run → warning + exit 0.
- `node scripts/drive-bot.mjs --self-check` → exit 0 (positive/negative
  expectation + fixture journey); default → warning + exit 0.
- `node scripts/loadgen.mjs --self-check` → exit 0 (pool peak 3 for cap 3);
  default → warning + exit 0.
- `npm run i18n-parity` → exit 0 (`No catalogs found ... gate inactive until
  task 1.4`); temporary valid/invalid catalogs verified missing-key and
  placeholder failures (probe files removed).
- `npm run import-lint` → exit 0 (`0 giveaways file(s), 0 games file(s)
  checked`); temporary cross-domain/games-allowlist violations → exit 1,
  valid `../../i18n/t.js` → exit 0 (probe files removed).
- `npm run migrate-dryrun` → exit 0 (`OK: no pending schema changes on
  staging`, live staging `app9201387978`); `--self-check` → exit 0.
- `node --check` over all scripts → clean; no TODO/FIXME; transient
  `tgcloud run` probe verified real JSON5 stdout parsing (`tasks/tgrProbe`,
  probe removed).
- Spec quotes implemented: QA §2.2 `scripts/tgr.mjs` = "wraps `npx tgcloud
  run` ... applies assertions, and maintains a results ledger
  (`tests/results/<run-id>.json`)" and `scripts/seed.mjs` = "creates N
  synthetic users ... plus giveaways in every status × configuration matrix";
  QA §2.3 = "Synthetic users ... distinct Telegram-id ranges
  (`9_000_000_000+seed`)" and matrix "6×2×2×2×2×4×3 = 1,152 rows"; S §19 =
  "CI gates: (a) unit tests ... (b) i18n key parity ... (c) import-lint ...
  (d) syntax ... (e) Mini App build".

**Flagged (for task 2.1):** `scripts/drive-bot.mjs`'s staging transport sends
`/q <JSON>` message text (`{"action":"send","text":"..."}` or
`{"action":"callback","data":"..."}`) through `tgcloud run handlers/message`;
task 2.1's dev-only `/q` route should accept this step contract (or adjust
the transport in drive-bot.mjs when defining the route).

**Flagged (for task 10.1):** finish `scripts/seed.mjs` + add
`tgcloud/tasks/seed.js` for the full 100k synthetic population, chunked
batched inserts, 1,152-row matrix and stress giveaways; current default mode
safely warns while the task file is absent.

**Flagged (for task 10.3 / Phase 10):** load scenarios should be registered
in `tests/l4/scenarios.mjs` (`{ title, module, payload|payloads, count,
concurrency, buildPayload? }`), consumed by `scripts/loadgen.mjs`.

**Flagged (for task 1.4):** `scripts/i18n-parity.mjs` loads
`tgcloud/lib/i18n/{en,fa,ru}.js` as flat key→string maps (default/named/language
export) and scans JSON fixtures under `tests/fixtures/{rendered,screens}/` for
raw `${`/`{placeholder}` leftovers; extend or align fixture path when screens
are added. Node shows the typeless-package warning for `.js` catalogs until
the repo declares ESM package metadata if desired.

No other deviations; previous task 8.1 flag stands.

## Task 0.3 — config.js + constants, tgcloud.jsonc final review (2026-12-17)

**Status:** done. Spec refs read before coding: S §3 (`lib/config.js`), §5.4
(key/TTL table), §7.1 (styles), §8.11 (News/Support), §16 (custom emoji), §19
(`STAGE` module constant); F §2 (icons/standards); QA §2.2 T-BOUND, §3;
Appendix D row 0.3.

**Files created/changed:**
- `tgcloud/lib/config.js` — frozen named exports: `LIMITS` (all 20 task
  constants), 19 key template functions + `KEYS`, `TTL` + `KEY_STORES` tables,
  `STYLES`, `URLS`, `EMOJI` + `EMOJI_POLICY` + `resolveEmojiId()`, `BANNER`,
  `PHASE: { STAGE: 'staging' }`; every export has a JSDoc block and every
  property has an inline documentation comment; zero imports, zero
  `process.env`/`Deno.env` reads (pure-Node import-safe for QA T-BOUND).
- `tests/unit/config.test.mjs` — 23 tests / 10 suites: pure-Node import
  boundary and no SDK/import/env reads; `LIMITS` exact values + integer/range
  invariants; all key patterns exact and max-id key length ≤128; `TTL` table
  exact per §5.4 and non-null TTLs ≤30 days (L8); `KEY_STORES` store mapping;
  `STYLES` completeness; `URLS` valid HTTPS + placeholder marking; `EMOJI`
  named slots/policy/degrade logic; `BANNER`/`PHASE`; documentation
  completeness (JSDoc per export, inline comment per object property); and
  `tgcloud.jsonc` final review against spec §2.2.

**tgcloud.jsonc final review:** reviewed and left unchanged — current file
is spec §2.2 verbatim: `static: { source: "dist", spa: true, immutable:
["/assets/*"] }`, plus `$schema` and `schedules: {}`; `npx tgcloud status`
accepts it cleanly. Pre-existing task 8.1 flag (`source: "dist"` vs spec §3
`miniapp/dist/`) remains open for task 8.1 and was not touched here.

**DECISION:** Task 0.3 names five key builders outside the §5.4 table
(`reftKey`, `tokbalKey`, `qKey`, `errKey`, `broadcastStateKey`). Patterns are
documented from §6.1/§8.8/§10.1/§17; they are persistent `kv` keys with
`TTL = null` and `KEY_STORES = 'kv'`. Affected: `config.js`, unit test TTL and
store tables.

**DECISION:** §5.4 lists `lang:<tgId>` as `none (30 d)` cache with no explicit
TTL. Encoded as `TTL.langKey = null` with `KEY_STORES.langKey = 'cache'` (notes
cache max 30 d); `null` TTL means "write without explicit ttl", disambiguated
from persistent kv keys by `KEY_STORES`. Affects `config.js` and its unit test.

**DECISION:** `STYLES.default` is `null`, meaning the `style` field is omitted
from the button payload entirely (not a literal `"default"`), per spec §7.1
"`style`: success/primary/danger, or omitted (default)". Affected: `STYLES`,
tests, future render/buttons.js consumption.

**DECISION:** `URLS` (`NEWS_CHANNEL_URL`, `SUPPORT_GROUP_URL`) are clearly
marked `PLACEHOLDER` HTTPS links (`https://t.me/PLACEHOLDER_*`) until the real
links are supplied — F-14 asserts against config, not literals. `EMOJI` stores
every named slot in one object with `null` placeholder ids, and the L13/R4
degrade rule is centralized in `EMOJI_POLICY` + `resolveEmojiId(name,
{ ownerHasPremium })`: ids emit only for a known non-null slot when the owner
has Premium, otherwise `null` (plain-text fallback). `BANNER.FILE_ID` is also a
marked `null` placeholder (`PATH: 'startbanner.jpg'`). Affected: config.js,
tests, tasks 1.3/2.1/11.1.

**Verification / gates:**
- Entry check: `node --check tgcloud/lib/config.js` exit 0; pure-Node
  `import('./tgcloud/lib/config.js')` exit 0 with no SDK imports (only the
  known typeless-package Node warning).
- `npm run test-unit` → **23 pass, 0 fail, 0 skipped**; coverage report:
  `tgcloud/lib/config.js` **100% lines / 100% branches / 100% funcs**.
- `npm run import-lint` → exit 0 (`0 giveaways file(s), 0 games file(s)
  checked`).
- `npx tgcloud status` (staging token from git-ignored `.env`, never printed)
  → Linked to `app9201387978` (from env), Local revision 1, Webhook: in sync;
  only expected `New (not yet deployed): tgcloud/lib/config.js` (phase-end push
  rule: no push in this task) and the pre-existing `dist/` warning.
- Spec quotes implemented: S §3 `lib/config.js # constants: limits, emoji IDs,
  timeouts`; S §5.4 key/TTL table (`fsm:<tgId>` 24 h … `dev:<userId>:<fp>` 30 d);
  S §7.1 button `style: success/primary/danger, or omitted (default)`; S §8.11
  News/Support outside-box URLs are `config.js` constants; S §16 custom emoji
  `tgiosicons` IDs are config constants, one config edit; S §19 `STAGE` module
  constant (never env); F §2 `tgiosicons` custom emojis + `Green/Blue/Red/
  Default` buttons; QA §2.2 pure-Node import boundary (T-BOUND).

**Flagged (for task 11.1):** replace `URLS` placeholders with the real official
News channel / Support group links; upload the real `startbanner` and record
its `BANNER.FILE_ID`; populate and verify the real `tgiosicons` custom-emoji
IDs (numeric strings) from `t.me/addemoji/tgiosicons` on the owner's Premium
account (L13). The pack landing page exposes no usable IDs offline/without
Premium, so all `EMOJI` slots are `null` and degrade to plain text by design;
unit tests conditionally require placeholder markers only while placeholders
remain.

No other deviations; existing task 8.1 and prior flags stand.

## Task 1.1 — schema.js (all tables) + first migrate on staging (2026-12-17)

**Status:** done. Spec refs read before coding: S §4 (L5 no FKs, L6 async/raw
modes, L15 push≠migrate), §5.1 (entity overview), §5.2 (full canonical schema
listing — copied verbatim), §5.3 (index strategy), §9.1 (`drawRetryAt` retry
grace), QA §13 M-01 (fresh deploy: push + migrate on empty staging DB, all
tables created, `migrate --dry-run` zero pending), Appendix D row 1.1.

**Files changed/created:**
- `tgcloud/schema.js` — replaced the scaffold stub with the spec §5.2 listing
  verbatim (`diff` against spec lines 211–396 = zero differences). 12 named
  table exports: `users`, `channels`, `userChannels`, `giveaways`,
  `giveawayChannels`, `participants`, `winners`, `tokenLedger`, `referrals`,
  `admins`, `adminAudit`, `drafts` (DB tables `users`, `channels`,
  `user_channels`, `giveaways`, `giveaway_channels`, `participants`, `winners`,
  `token_ledger`, `referrals`, `admins`, `admin_audit`, `drafts`). Every
  column name/type/mode/default/unique and all named indexes/constraints match
  §5.2: `idx_users_tg`, `idx_users_ref_by`, `uq_channels_tgid`,
  `uq_user_channel`, `idx_uc_user`, `idx_gw_owner`, `idx_gw_status`,
  `idx_gw_pub`, `uq_gw_channel`, `uq_participant`, `idx_part_gw`, `uq_winner`,
  `idx_win_gw`, `idx_tl_user`, `uq_referral`, `idx_ref_referrer`,
  `idx_admins_tg`, `idx_audit_admin`, `uq_draft_user`; includes
  `giveaways.drawRetryAt` (`draw_retry_at`). No `.references()`/foreign keys
  (L5), no placeholder markers.
- `tests/unit/schema.test.mjs` — 6 pure-Node source-inventory regression tests
  (no SDK import) with a hardcoded §5.2 inventory: exact 12-export/table set,
  canonical SDK import line only, every table's ordered column declarations
  byte-exact, every named index/unique constraint byte-exact + full index-name
  set, no FK/deprecated/placeholder-marker patterns, and presence of
  `drawRetryAt`.
- `PROGRESS.md` — appended ledger row + this section; prior entries untouched.

**Staging migration (M-01):**
- `npx tgcloud push tgcloud/schema.js` → deployed schema only at revision 2
  (targeted push, same pattern as task 0.1, because full push is blocked by
  the pre-existing task 8.1 `static.source: "dist"` missing-folder flag; no
  `--force`, no config change). Push reported no DB changes applied and listed
  `Schema out of sync — 12 changes` (all 12 new tables).
- `npx tgcloud migrate --dry-run` → reviewed all 12 exact `CREATE TABLE`
  statements (all new tables; no warnings/manual changes).
- `npx tgcloud migrate --safe` → applied **12 safe changes**, skipped 0:
  `admin_audit`, `admins`, `channels`, `drafts`, `giveaway_channels`,
  `giveaways`, `participants`, `referrals`, `token_ledger`, `user_channels`,
  `users`, `winners` (no `--yes` used).
- `npm run migrate-dryrun` → `[migrate-dryrun] OK: no pending schema changes
  on staging (1107 ms)`, exit 0 (M-01/R2 gate).
- `npx tgcloud status` → Linked `app9201387978` (from env), Local revision 2;
  only `New (not yet deployed): tgcloud/lib/config.js` (task 0.3 did not push)
  and the pre-existing task 8.1 `Static (dist/)` warning.

**Gates:**
- Entry check: `diff -u` of spec §5.2 code block vs `tgcloud/schema.js` exit 0
  (verbatim match); `node --check tgcloud/schema.js` exit 0.
- `npm run test-unit` → **29 pass, 0 fail, 0 skipped** (23 existing config
  tests + 6 new schema inventory tests); `tgcloud/lib/config.js` still 100%
  lines/branches/funcs; schema test 100% lines/funcs.
- `npm run import-lint` → exit 0.
- `npm run migrate-dryrun` → exit 0 (zero pending after apply).

**Spec quotes implemented:** S §5.2 "the listing above is the canonical schema
— the committed `schema.js` must match it exactly"; S §5.1 entity overview
(users/channels/giveaways/participants/winners/user_channels/referrals/
token_ledger/admin_audit/drafts); S §5.3 "`uq_participant (giveawayId, userId)`
— the unique constraint is the race-condition killer", `idx_gw_status
(status, endAt)`, `idx_users_ref_by`, `idx_part_gw (giveawayId, id)`; S §5.2
"no foreign keys (L5)" and "All timestamps are unix seconds INTEGER"; S §9.1
`drawRetryAt` retry grace; QA §13 M-01 fresh-deploy migration + zero-pending
dry-run.

**Flagged:** full (non-targeted) `npx tgcloud push` still fails on the
pre-existing task 8.1 flag (`tgcloud.jsonc` `static.source: "dist"` absent;
`miniapp/dist` is git-ignored and Phase 8 has not built it). Task 1.1 used the
targeted `push tgcloud/schema.js` path (same as task 0.1); `tgcloud/lib/config.js`
from task 0.3 remains locally new/not yet deployed.

No other deviations; existing task 8.1 and prior flags stand.

## Task 1.2 — lib/text (parse.js, truncate.js) + lib/time (tz.js) (2026-12-17)

**Status:** done. Spec refs read before coding: S §8.2 (wizard steps 1/4/5/6a/
7b input formats), §6.3 (timezone capture formula), §6.1 (/start payload
≤64 chars base64url), §13 (Intl dates: FA Persian calendar, RU 24h, EN locale
default), F §4.1 A (date phrases `30.09 18:00`, `tomorrow 18:00`,
`in 3 days`; winners 1–1000; join button ≤40; channel refs), QA §3 rows 1–2,
QA §10 mixed-language/emoji truncation, Appendix D row 1.2.

**Files created:**
- `tgcloud/lib/text/parse.js` — pure parsers with localized error KEYS
  (`PARSE_ERROR_KEYS`): `parseDateTimePhrase(text, lang, tzOffsetMin, nowUnix)`,
  `parseWinnerCount(text)`, `parseJoinButtonText(text)`,
  `startParamEncode(value)` / `startParamDecode(param)` (pure-JS UTF-8 +
  unpadded base64url, no Buffer/TextEncoder, 64-char budget), and
  `parseChannelRef(text)` (kind `username`/`link`/`tg_id`/`forward_payload`).
  No SDK/npm/fs imports; imports only `../config.js`, `../time/tz.js`,
  `./truncate.js`.
- `tgcloud/lib/text/truncate.js` — `graphemes`, `graphemeLength`,
  `safeCutPoint`, `truncate(text, maxChars, ellipsis='…' | {ellipsis})`.
  Uses `Intl.Segmenter` with a pure-JS grapheme fallback; never splits
  emoji/ZWJ/flag/combining clusters; trims dangling whitespace/joiners and
  drops unclosed bidi isolates so FA/Latin mixed text cuts safely.
- `tgcloud/lib/time/tz.js` — `tzOffsetFromClockAnswer(answerHHMM, nowUtc)`
  (accepts `Date`, unix seconds, or unix ms snapshots; returns minutes or
  `null`), `localToUnix(localSpec, tzOffsetMin)` (validated fields, unix
  SECONDS), `unixToLocalFormat(unix, tzOffsetMin, lang)` via `Intl`
  (`en-US`, `ru-RU` hourCycle h23, `fa-IR` Persian calendar). Stored offset is
  applied as-is on every date (no DST recomputation).
- `tests/unit/text/parse.test.mjs` — 40 tests covering every QA §3 row 1 case
  in en/fa/ru (incl. Persian/Arabic digits), feature examples, leap years,
  boundaries, past/overflow/malformed rejections, winner 1..1000 boundaries,
  join-button grapheme limits, start-param roundtrip/budget/invalid-UTF-8,
  channel refs/link normalization/forward payloads, and truncate emoji/bidi/
  fallback cases.
- `tests/unit/time/tz.test.mjs` — 17 tests covering +5:30 India, +3:30 Iran,
  -3:30/-5:00 negative/half-hour, midnight wrap, Date/s/ms snapshots, mocked
  clock, malformed answers, local wall-clock ↔ UTC round-trips, Intl formats
  for en/ru/fa, and stored-offset DST-as-is behavior.
- `PROGRESS.md` — appended ledger row + this section; prior entries untouched.

**Decisions / deviations (DECISION entries):**
- **DECISION — timezone sign & midnight normalization (S §6.3 vs QA §3 row 2 /
  S §13):** S §6.3 literally writes `(utcHour*60+utcMin) - (userHour*60+
  userMin)`, which is negative for east-of-UTC zones. QA §3 row 2 requires
  positive east offsets ("India +5:30, Iran +3:30 historic") and S §13
  formats local = UTC + offset, so `tzOffsetFromClockAnswer` computes
  `user − utc` (east positive), then normalizes across midnight into
  `[-720, +840]` (e.g. UTC 23:30 / user 03:00 → +210, not −1230). Affected:
  S §6.3, §13, QA §3 row 2; consumers task 3.4 (`localToUnix` / formatting).
- **DECISION — numeric date calendar (F §4.1 A.7b / S §13):** `DD.MM[.YYYY]
  HH:MM` (`.` or `/`, optional 4-digit year, optional `at`/`в`/`ساعت`,
  Persian/Arabic-Indic digits) is parsed as Gregorian in all languages to
  match the feature examples; FA *display* uses the Persian calendar via Intl
  (`fa-IR`) in `unixToLocalFormat`. Without a year, the current local year is
  inferred and past dates are rejected (no implicit rollover to next year).
  Integer overflow/out-of-range years reject with `wiz.step7.errOverflow`.
  Affected: F §4.1 A.7b, S §13, QA §3 row 1.
- **DECISION — error key names:** catalogs arrive in task 1.4; this task
  exports `PARSE_ERROR_KEYS` = `wiz.step4.errWinners`, `wiz.step6.errJoinEmpty`,
  `wiz.step6.errJoinTooLong`, `wiz.step7.errDateFormat`,
  `wiz.step7.errTimeFormat`, `wiz.step7.errPast`, `wiz.step7.errOverflow`,
  `wiz.step1.errRef`. Task 1.4 must seed these keys in en/fa/ru. Affected:
  S §13 i18n parity, task 1.4.
- **DECISION — parseJoinButtonText vs truncate:** `parseJoinButtonText` trims,
  rejects empty and rejects >40 user-perceived characters (grapheme clusters,
  using truncate.js) instead of silently cutting; `truncate` is the separate
  safe-cutting helper for render tables/menus. Affected: S §8.2 step 6a,
  QA §3 row 1, QA §10, SEC-05.
- **DECISION — startParam codec contract:** `startParamEncode` returns an
  unpadded base64url string and throws `TypeError` for non-string/empty and
  `RangeError` when encoded length exceeds 64; `startParamDecode` returns the
  UTF-8 string or `null` for over-budget/invalid/non-canonical base64url or
  invalid UTF-8. Payload strings `ref_<code>`, `gw_<id>`, `addchannel`,
  `addgroup` all round-trip. Affected: S §6.1, task 2.1.
- **DECISION — parseChannelRef output values:** `@username` → value without
  `@` (matches `channels.username` "without @"); `t.me` links normalized to
  `https://t.me/...` (query/fragment stripped, `joinchat/hash` normalized to
  `/+hash`, `c/<id>[/msg]` and `<username>[/msg]` supported); numeric `-100…`
  ids → safe integer number; forwarded message/chat objects → `forward_payload`
  with `{ tgChatId, username, title, type }` value. Unresolvable inputs return
  `errorKey: 'wiz.step1.errRef'`. Affected: S §8.2 step 1, task 1.7 resolve
  decision table.

**Gates / verification:**
- Entry check: all five files exist; pure-Node import of all three modules
  succeeds with no SDK imports (only relative lib imports).
- `npm run test-unit` → **86 pass, 0 fail, 0 skipped** (29 existing config/
  schema + 57 new tests; parse+tz suites alone: 57 pass). Coverage:
  `tgcloud/lib/text/parse.js` **100% lines / 98.41% branches / 100% funcs**,
  `tgcloud/lib/text/truncate.js` **100% lines / 100% branches / 100% funcs**,
  `tgcloud/lib/time/tz.js` **100% lines / 100% branches / 100% funcs**.
- `npm run import-lint` → exit 0 (`OK: 0 giveaways file(s), 0 games file(s)
  checked`).
- `node --check` on all five new files → exit 0 each; grep for TODO/FIXME/
  skipped tests on new files → none.

**Spec quotes implemented:** S §8.2 step 1 "Accepts: forwarded post (extract
`chat` object), `@username`, `t.me/…` link, numeric `-100…` ID"; step 4
"typed number 1–1000. Parse rejects ≤0, >1000, non-integers"; step 5
"Timezone math in `lib/time/tz.js` (offset in minutes; scheduling stores UTC
unix seconds computed from user-local time; DST note in §20)"; step 6a
"≤40 chars"; step 7b "understood formats (per feature file): `30.09 18:00`,
`tomorrow 18:00`, `in 3 days` — parsed to UTC unix seconds via
`lib/text/parse.js` + `lib/time/tz.js`"; S §6.3 timezone capture "persisted to
`users.tzOffsetMin` and never asked again"; S §6.1 "/start with payload
(start param, ≤64 chars base64url)"; S §13 "FA uses Persian calendar via
`Intl` (`fa-IR` default calendar)"; F §4.1 A "up to 40 chars" / "1 to 1000" /
date phrase formats; QA §3 rows 1–2; QA §10 "truncate tests cover no broken
bidi ... never mid-emoji".

**Flagged (for task 1.4):** seed the eight `PARSE_ERROR_KEYS` keys in all
three catalogs (en/fa/ru) and keep parity green.
**Flagged (for task 1.7):** consume the normalized `parseChannelRef` values
(username without `@`, normalized t.me link, numeric tg_id,
`forward_payload` descriptor) in the resolve decision table.
**Flagged (standing):** full `npx tgcloud push` remains blocked by the
pre-existing task 8.1 `static.source: "dist"` missing-folder issue; task 1.2
requires no push/deploy and `tgcloud/lib/config.js` remains locally new/not
deployed until the phase-end push.

No other deviations; existing task 8.1 and prior flags stand.

## Task 1.3 — lib/render engine + screen catalog framework (2026-12-18)

**Status:** done. Spec refs read before coding: S §7.1 (R1–R4, two button
systems, render modules), §7.2 (Main Menu / banner / disabled button),
§6.2 (callback_data grammar and 1–64 byte budget), §13 (Intl/i18n/RTL),
§15.1 (Bot API error taxonomy), F §2 (UI & design standards), F §3 (Main
Menu 7-row layout), QA §3 render/table/buttons/details/screens rows, QA §10
(render battery, i18n/no en leakage), QA §6.2, Appendix D row 1.3.

**Files created:**
- `tgcloud/lib/render/table.js` — `tableCell`, `headerRow`, `tableRow`,
  `table`, `keyValueTable`, `winnersTable`/`resultsTable` (`EMPTY_CELL_TEXT =
  '—'`, `RESULTS_TABLE_MAX_ROWS = 20`). Builds RichBlockTable blocks with
  `is_striped` default true, opt-in `is_bordered`/`is_compact`, header cells
  with `is_header: true`, empty values rendered `—`, and 1000-row results
  truncated with a caller-localized "+N more" row (column-width padded).
- `tgcloud/lib/render/buttons.js` — `pack`/`assertCallbackData` for the §6.2
  `<area>:<action>[:<id>[:<arg>]]` grammar with a UTF-8 byte counter (no
  Buffer/TextEncoder) enforcing ≤64 bytes; `insideRows`/`insideButtonRow`/
  `buttonsBlock` (RichBlockButtons, `align: 'center'`, max 3/row, styles
  green→success, blue→primary, red→danger, default→omit style field) and
  `outsideRows`/`outsideButtonRow`/`inlineKeyboard` (InlineKeyboardMarkup
  with `style` and `icon_custom_emoji_id`; `disabled` is the `{}` object).
  Custom emoji IDs resolve through `config.resolveEmojiId` only when owner
  Premium is on; otherwise labels degrade to plain text.
- `tgcloud/lib/render/details.js` — `details`, `offDetails` (`Off (N)`),
  `allSettings`: RichBlockDetails `{ type: 'details', summary, blocks,
  is_open }`, collapsed (`is_open: false`) by default with an explicit
  expanded variant carrying the nested blocks.
- `tgcloud/lib/render/banner.js` — `photoBlock` (RichBlockPhoto),
  `bannerBlock` (startbanner.jpg; returns null while `BANNER.FILE_ID` is the
  task-11.1 placeholder), `headingBlock`/`sectionHeading` (section headings).
- `tgcloud/lib/render/markup.js` — `text`, `bold`, `italic`, `link`,
  `customEmoji` (tgiosicons + R4/L13 degrade to plain text via
  `resolveEmojiId`), `dateTime` (RichTextDateTime delegated to
  `lib/time/tz.js` `unixToLocalFormat` — Intl locale/offset, no string math),
  and `parts` composition.
- `tgcloud/lib/render/screens/catalog.js` — pure screen-catalog framework:
  `defineScreen`, `registerScreen(s)`, `getScreen`/`hasScreen`/`listScreens`/
  `listScreenIds`/`unregisterScreen`, `collectRenderExports`,
  `findUnregisteredRenderers`, `assertInventoryComplete`, `screenByteSize`,
  `validateScreen`/`assertScreen` (`SCREEN_MAX_BYTES = 64 * 1024`,
  `SCREEN_LANGS = ['en','fa','ru']`). Ships the registry with 0 screens
  (task 1.3 scope).
- `tgcloud/lib/telegram/send.js` — single send/edit layer:
  `classifyApiError` (429→retry with retry_after, 403→blocked + onBlocked
  hook, 400 "message is not modified"→ignore, 400 "message to edit not
  found"→fresh, else rethrow), `buildRichMessageParams`,
  `createSendLayer(apiClient, hooks)` with `send`/`edit`/`editReplyMarkup`,
  plus one-shot `send`/`edit`. Turns a screen spec into one
  `sendRichMessage` / `editMessageText({ rich_message })` call (R1/R2/L18);
  zero SDK imports (api client injected).
- `tests/unit/render/table.test.mjs` — 12 tests (cells, header, striped
  defaults, flags, key-value validation, 1000-winner truncation with
  "+980 more", max/alias).
- `tests/unit/render/buttons.test.mjs` — 13 tests (all pack shapes, byte
  budget, grammar validation, style mapping, inside/outside builders,
  Premium on/off emoji injection, disabled object, property test over
  generated callbacks ≤64 bytes).
- `tests/unit/render/details.test.mjs` — 5 tests (collapsed/expanded,
  localized `Off (N)`/`All settings`, validation).
- `tests/unit/render/markup.test.mjs` — 5 tests (bold/italic/link, emoji
  degrade, Intl date formats incl. FA Persian-calendar digits, parts).
- `tests/unit/render/banner.test.mjs` — 3 tests (photo, placeholder banner,
  headings).
- `tests/unit/render/send.test.mjs` — 9 tests (error classification, params,
  injected fake client send/edit/markup, ignored/fresh/retry/blocked/rethrow,
  one-shot helpers).
- `tests/unit/screens/catalog-framework.test.mjs` — 12 tests (empty registry,
  fixture registration, all-language fixture render + ≤64-byte callbacks +
  label pass-through, duplicate/invalid definitions, unregister, inventory
  diff, real screens directory scan, validateScreen shape/separation/callback/
  64 KB guards).
- `PROGRESS.md` — appended ledger row + this section; prior entries untouched.

**Decisions / deviations (DECISION entries):**
- **DECISION — rich block JSON field layout (S §7.1 vs Bot API docs):** the
  spec names `RichBlockTable`/`RichBlockTableCell.is_header`,
  `RichBlockButtons`/`RichMessageButton`, `RichBlockDetails`, `RichBlockPhoto`,
  `RichText*` but does not spell out their JSON keys, and `docs/tgcloud-sdk.md`
  does not document rich-message payloads. This task fixes the contract used
  by every later screen: blocks `{ type: 'table', is_striped, is_bordered,
  is_compact, rows: [[cell]] }` with `cell = { text, is_header? }`; buttons
  `{ type: 'buttons', align: 'center', rows: [[button]] }` with button
  `{ text, callback_data, style? }`; details `{ type: 'details', summary,
  blocks, is_open }`; photo `{ type: 'photo', photo: { file_id } }`;
  heading `{ type: 'heading', text, level }`; outside keyboard
  `{ inline_keyboard: [[{ text, callback_data|url, style?,
  icon_custom_emoji_id?, disabled? }]] }`; inline rich text nodes
  `{ type: 'text'|'bold'|'italic'|'link'|'custom_emoji'|'date_time', ... }`.
  Affected: S §7.1/§7.2, screen catalog fixtures, all Phase 2+ screens.
- **DECISION — localization boundary (S §7.1, §13; task 1.4 not yet run):**
  catalogs and `t()` arrive in task 1.4, so render builders accept
  already-localized strings and contain NO user-facing copy (including the
  `Off (N)` summary and `+N more` row, passed in by the screen/caller). The
  buttons/manifest tests assert non-English labels flow through verbatim.
  Task 1.4 must seed every label the screens use; the screen-catalog battery
  then asserts no raw key/English fallback for fa/ru. Affected: S §7.1/§13,
  QA §3/§10, task 1.4.
- **DECISION — send layer dependency injection (S §7.1 R1, L18; task 1.3
  entry check):** `tgcloud/lib/telegram/send.js` imports nothing from `sdk`
  so its decision logic is pure-Node unit-testable without the platform; the
  platform `api` object is injected via `createSendLayer(api)` (or the
  one-shot `send(api, …)`/`edit(api, …)`). Handlers/tasks must construct the
  layer with `api` and never call `api.send*` directly. Affected: S §7.1 R1,
  L18, task 9.1 static lint, Phase 2 handlers/tasks.
- **DECISION — callback grammar parts (S §6.2):** `pack` enforces the six
  areas (`menu, gw, wiz, lang, adm, nav`), action `[A-Za-z][A-Za-z0-9_]*`
  (camelCase allowed, e.g. `menu:createGame`), id `[A-Za-z0-9_-]+`, optional
  arg `[A-Za-z0-9_.-]+` (arg requires id), and total UTF-8 bytes ≤64; no
  per-part length cap is imposed beyond the 64-byte budget. Task 2.2's
  callback router should parse the same grammar and answer every query.
  Affected: S §6.2, QA §3 callback-grammar row, task 2.2.
- **DECISION — winners table cap + localized "+N more":** QA §3 requires a
  1000-winner results table to truncate with "+N more". `winnersTable`
  defaults to 20 data rows (`RESULTS_TABLE_MAX_ROWS`) and requires a
  `moreText(remaining)` callback supplied from `t()`; the overflow row is
  padded to the table width with `{ text: '' }` cells. Affected: QA §3 table
  row, S §9.7 results post (task 6.4), task 1.4 catalog key.
- **DECISION — banner placeholder degrade (S §7.1/§7.2; config BANNER):**
  `BANNER.FILE_ID` is `null` until task 11.1 uploads the real asset, so
  `bannerBlock()` returns `null` while unset (menu can omit the photo block
  gracefully); `photoBlock(fileId)` always builds when given a file_id.
  Affected: S §7.2, feature §3, tasks 2.1/11.1.
- **DECISION — screen-catalog fixture contract:** every `registerScreen`
  entry requires a non-empty `fixtures` array whose entries have `name` and
  a `lang` in `en/fa/ru`; `validateScreen` enforces `{ blocks, replyMarkup,
  meta }`, rejects `parse_mode`, nested `inline_keyboard` in blocks,
  `reply_markup` inside blocks, malformed/over-budget callback_data, and
  payloads over 64 KB. The inventory diff flags any exported `render*`
  function not registered. Affected: QA §3 L1 exit criteria, QA §10.

**Gates / verification:**
- Entry check: all 7 render/send modules exist, import cleanly in pure Node
  with no SDK imports (only relative `../config.js`, `../time/tz.js`,
  `../render/...` imports).
- `node --check` on all 7 lib files + 7 test files → exit 0 each.
- `npm run test-unit` → **145 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo**
  (86 existing + 59 new tests); coverage lines/funcs: `table.js` 100%/100%
  (branches 96.61%), `buttons.js` 100%/100%, `details.js` 100%/100%,
  `banner.js` 100%/100%, `markup.js` 100%/100%, `screens/catalog.js`
  100%/100%, `telegram/send.js` 100%/100% (branches 98.55%); overall lib
  99.72% lines (≥90% L1 bar), existing suites untouched and green.
- `npm run import-lint` → exit 0 (`OK: 0 giveaways file(s), 0 games file(s)
  checked`).
- Grep for TODO/FIXME/skipped tests on new files → none.

**Spec quotes implemented:** S §7.1 "inside-box buttons ... `RichBlockButtons`
block inside `InputRichMessage` ... `RichMessageButton` with `style`:
`success`, `primary`, `danger`, or omitted"; "outside-box buttons ...
`InlineKeyboardMarkup` (`reply_markup`) ... plain `InlineKeyboardButton`
with `style` field ... and `icon_custom_emoji_id`"; "`lib/render/table.js` —
`RichBlockTable` builder with `is_striped: true` ..., `is_bordered`,
`is_compact`, header row via `RichBlockTableCell.is_header`"; "`buttons.js`
— inside-box `RichBlockButtons` rows (max ~3 per row, `align: 'center'`) and
outside-box `InlineKeyboardMarkup` rows; callback_data from the §6.2
grammar"; "`details.js` — `RichBlockDetails` for collapsible sections
(`Off (N)`, `All settings`) with `summary` + `blocks` + `is_open`";
"`banner.js` — `RichBlockPhoto` for the banner image (startbanner.jpg) at top
of the Main Menu, plus section headings"; "`markup.js` — inline text:
`RichTextBold`, `RichTextItalic`, `RichTextCustomEmoji` (tgiosicons), links,
`RichTextDateTime` (dates rendered in user's locale/timezone — no string
math)"; R1 "every bot screen = one `sendRichMessage` (or edit of it) ... it
returns a screen spec `{ blocks, replyMarkup, meta }`"; R2 "`editMessageText`
is preferred ... on 400 'message is not modified' we swallow the error";
R3 "long lists ... paginate inside the rich message via callback
`nav:page:<n>`; page size 5"; R4 "custom emoji degrade to plain text if the
owner ever loses Premium ... falls back per-field"; S §7.2 "One
`sendRichMessage` with: banner photo block → headings → outside-box keyboard
... `Create a game` renders as a disabled button ... `disabled: {}` in Bot
API 10.5, not a boolean"; S §6.2 "`callback_data` budget is 1–64 bytes ...
`<area>:<action>[:<id>[:<arg>]]`"; QA §3 table row "empty value cells render
as `—`; 1000-winner results table truncates with '+N more' per R3"; buttons
row "inside-box rows ... `RichBlockButtons` with `RichMessageButton` styles
success/primary/danger/omitted; outside-box as `InlineKeyboardMarkup`;
callback_data ≤ 64 bytes ... tgiosicons emoji IDs injected only when Premium
flag on (L13) and degrade without it (R4); button-label i18n"; details row
"`Off (N)` and `All settings` produce `RichBlockDetails` with correct
summary, `is_open: false`; expanded variant carries full nested blocks;
labels localized"; screens row "the screen catalog battery ... no screen
exceeds 64 KB serialized ... all strings localized (no `en` leakage when
lang=`fa`/`ru`)"; F §2 inside/outside strict distinction and native tables /
colored buttons / collapsible sections; F §3 7-row Main Menu (outside-box
under banner, rows 4 two buttons, row 6 links, exclusions).

**Flagged (for task 1.4):** seed catalogs with every label consumed by
render/screens (`wiz.review.off`/`All settings`, `results.more`/`+N more`,
menu/hub/buttons labels) and make the screen-catalog battery assert no raw
keys/English fallback for fa/ru; render modules contain no copy and receive
all strings via `t()`.
**Flagged (for task 2.2):** build the callback parser matching this task's
`pack` grammar/64-byte budget; answer every callback query (H-07) and route
the six areas safely.
**Flagged (for task 2.1/11.1):** `bannerBlock()` returns `null` until
`BANNER.FILE_ID` is set in task 11.1; the Main Menu must tolerate the null
photo block until then (and use `photoBlock` once the file_id exists).
**Flagged (for task 9.1):** `tgcloud/lib/telegram/send.js` intentionally
imports no `sdk`; handlers/tasks must inject `api` into `createSendLayer`
(or use the one-shot helpers), and static-lint rules should enforce no
direct `api.send*`/`api.editMessage*` calls outside this file.
**Flagged (standing):** full `npx tgcloud push` remains blocked by the
pre-existing task 8.1 `static.source: "dist"` missing-folder issue; task 1.3
requires no push/deploy (all new modules remain local until phase-end push).

No other deviations; existing task 8.1 and prior flags stand.

## Task 1.4 — lib/i18n catalogs (en/fa/ru) + t() + parity gate activation (2026-12-18)

**Status: done.** Spec refs read/implemented: S §13 (Internationalization
FA/EN/RU + RTL), QA §10 (i18n / RTL testing), QA §2.2 (i18n parity gate
definition), Appendix D row 1.4 (flat dot-namespaced keys; `t(lang,key,params)`;
`Intl.PluralRules`; en/fa/ru key parity as build gate), plus feature §2–§4.7,
§11.2 admin screens, §6.3 timezone capture, §9.5/§9.7 results notes, and task
1.2/1.3 flagged keys.

**Files created/changed:**
- `tgcloud/lib/i18n/en.js`, `fa.js`, `ru.js` — flat dot-namespaced key → string
  maps, **388 keys each**, same key sets and same placeholder counts. Seeded
  screen-by-screen from the feature file for Phases 2–8: `common.*`, `errors.*`
  (`generic`, `flood`, `notYourGiveaway`, `slowDown`, plus not-found/not-admin/
  already-joined/finished/friends-only/not-eligible/invalid-input),
  `menu.*` (7-row Main Menu, `Create a game`/`Coming soon`, no excluded
  `Subscription`/`Top chats`), `hub.*`, `wiz.step1.*`–`wiz.step7.*` (titles,
  prompts, presets, errors including all 8 `PARSE_ERROR_KEYS`), `wiz.tz.*`,
  `wiz.review.*` (incl. `wiz.review.off` = `Off ({n})`, `allSettings`, toggles,
  `Delete draft`), `review.*` table labels (POST/RESULTS/ENTRY FILTERS/TOKENS,
  no `Gift link`/`Results video`/`NFT in the profile`), `launch.*`, `manage.*`,
  `edit.*`, `conditions.*` (incl. `conditions.oneDevice` = `One device, one
  entry` + note, premium/level/boosts/countries/subscribe/join/check-again),
  `mygiveaways.*`, `profile.*`, `stars.*`, `stats.*`, `referrals.*`,
  `commands.*`, `news.*`, `support.*`, `lang.*` (incl. multilingual header key
  `lang.header` = `Language · زبان · Язык`, same in all three catalogs),
  `adm.*` for all §11.2 screens (overview/broadcast/giveaways/users/admins/
  audit + audit action labels), `draw.*` (results copy, fewer-participants
  note, redrawn note, fingerprint/commit/seed, owner/winner DM/cancel notice),
  `tokens.*` (per-friend/first/daily/friends-only/grants/ledger + count
  family), `results.more` (`+{n} more`), and plural families
  `results.participants`, `tokens.count`, `draw.participants`,
  `review.characters`. FA and RU copy is native (not transliterated English).
- `tgcloud/lib/i18n/t.js` — pure module (no SDK/npm imports). Exports
  `t(lang,key,params,options)`, default `t`, `interpolate`,
  `pluralCategory`, `isRtl`, `dir`, `rtlAttrs`, `formatDate` /
  `formatDateTime`, `hasKey`, `getCatalog`, `resolveLang`,
  `isSupportedLang`, `setStrictMissingKeys` / `isStrictMissingKeys`,
  `CATALOGS`, `LANGS`, `RTL_LANGS`, `PLURAL_CATEGORIES`. `t()` resolves flat
  keys, interpolates `{placeholder}` tokens, and when `params.n` is a finite
  number selects `key.<Intl.PluralRules category>` then `key.other` then exact
  `key`. Missing keys throw in unit-test runtime / strict option and return the
  key in the production path; unknown language falls back to `en`. Dates
  delegate to `lib/time/tz.js#unixToLocalFormat` — no string math.
- `scripts/export-messages.mjs` — deterministic export merging en/fa/ru into
  `miniapp/src/messages.json` (`{ en, fa, ru }`, sorted keys, 2-space JSON +
  trailing newline), `--check` drift mode, and exported pure helpers
  (`loadCatalogs`, `buildMessages`, `serializeMessages`, `exportMessages`,
  `validateMessagesExport`, `checkMessagesExport`) consumed by tests and the
  parity gate.
- `miniapp/src/messages.json` — committed single-source export (388 keys × 3
  languages), verified in sync.
- `scripts/i18n-parity.mjs` — fully activated: real fail (exit 1) when catalogs
  missing/empty/invalid, key missing in any language, placeholder names or
  occurrence counts differ, `messages.json` missing/drifted, or any JSON
  fixture under `tests/fixtures/{rendered,screens}` contains raw `${` /
  `{placeholder}` leftovers. Exports `validateCatalogs`, `placeholdersOf`,
  `findRawLeftovers`, `collectFixtureFiles`, `resolveCatalogExport`,
  `isStringMap` and only runs `main()` on direct CLI execution.
- `package.json` — added `"messages-export": "node scripts/export-messages.mjs"`
  (existing scripts and devDependencies unchanged).
- `tests/unit/i18n/t.test.mjs`, `catalog.test.mjs`, `parity.test.mjs`,
  `dates-rtl.test.mjs` — 28 new tests covering interpolation, strict vs
  production missing-key behavior, invalid-input validation, plural categories
  and "N participants"/"N tokens"/"N participants entered" forms for
  en/fa/ru, required key families + all `PARSE_ERROR_KEYS` + §11.2 admin
  screens, multilingual header/native copy/exclusions, parity harness
  positive/negative cases (missing key, placeholder name/count mismatch,
  empty/invalid catalogs), rendered-leftover scanner, committed export sync and
  drift detection, deterministic serialization, FA Persian-calendar date
  formatting (year 1402 / Aban), RU 24h / EN locale default, and RTL marker
  only for `fa`.

**DECISION entries:**
- **DECISION — plural families in flat maps (S §13 "flat key → string maps" +
  "No plural inline hacks: counts use `Intl.PluralRules`"):** catalogs keep
  flat string keys only, using `base.one` / `.few` / `.many` / `.other`
  variants for count bases; `t()` selects via `Intl.PluralRules` per language
  (`en-US`/`fa-IR`/`ru-RU`). All three catalogs define all four categories so
  strict key parity holds; unused categories duplicate the correct local copy.
  Affected: S §13, QA §3 i18n row, QA §10 parity gate.
- **DECISION — missing-key behavior (task 1.4 "throw in tests / return key in
  production path"):** default strict mode is enabled when running under a
  test path (`*.test.*`, `tests/`, `--test`) and off in production/browser
  isolates; explicit `{strict}` option / `setStrictMissingKeys` override it.
  Parity gate makes missing keys unreachable in shipping catalogs. Affected:
  S §13, task 1.4.
- **DECISION — multilingual language-selector header (F §4.7):**
  `lang.header` stores the combined readable header `Language · زبان · Язык`
  identically in all three catalogs (plus localized `lang.title`,
  `lang.explanation`, `lang.en/ru/fa`, `lang.item`, `lang.itemActive`,
  `lang.mainMenu`, `lang.switched`, `lang.current`). Affected: F §4.7,
  S §8.12, QA §10.
- **DECISION — Mini App messages export shape (S §2.2/§13):**
  `miniapp/src/messages.json` is `{ en, fa, ru }` with sorted keys and 2-space
  JSON + trailing newline; `npm run messages-export` writes it and
  `node scripts/export-messages.mjs --check` (and `npm run i18n-parity`)
  verifies exact byte sync. Affected: S §13, QA §2.2, Phase 8 consumption.
- **DECISION — RTL/date API surface (S §13; QA §10):** `isRtl`/`dir`/`rtlAttrs`
  return RTL only for `fa` (`en`/`ru`/unknown are LTR via `en` fallback);
  `formatDate`/`formatDateTime` are thin delegates to
  `lib/time/tz.js#unixToLocalFormat` (FA Persian calendar, RU 24h, EN default).
  Affected: S §13, QA §10, Phase 8 Mini App.
- **DECISION — key names for task 1.3 flagged labels:** provided exact
  `wiz.review.off` (`Off ({n})`) and `results.more` (`+{n} more`), plus
  `wiz.review.allSettings` and `manage.allSettings` (`All settings`) for the
  draft/manage collapsible sections. Affected: S §7.1/§13, QA §3 details/table
  rows.
- **DECISION — `/admin` command copy:** seeded `commands.admin` alongside the
  feature §4.5 command list because S §11.1 defines `/admin`; no user-visible
  behavior implemented here. Affected: F §4.5, S §11.1/§11.2.

**Spec quotes implemented:** S §13 "Catalogs: `lib/i18n/{en,fa,ru}.js` — flat
key → string maps (dot-namespaced: `gw.create.title`); `t(lang, key, params)`
with `{n}` interpolation. **No plural inline hacks**: counts use
`Intl.PluralRules` per language (FA/EN/RU rules differ)."; "The Mini App
bundles the same catalogs at build time (imported from a shared
`messages.json` — single source, exported by a small script to keep both in
sync; CI checks key parity across the three files — a missing key fails the
build)."; "Dates: `Intl.DateTimeFormat` ... with the user's saved offset; FA
uses Persian calendar via `Intl` ..."; QA §10 "**Parity gate:**
`scripts/i18n-parity.mjs` in CI — a key present in any catalog must be in all
three; interpolation placeholders (`{n}`) must match across languages.";
"**Render battery:** every screen-catalog fixture is rendered in all 3
languages (unit) — asserts no key leakage ..., no English fallback visible for
fa/ru users, `Intl` date formats correct (FA: Persian calendar; RU: 24h; EN:
locale-default)."; "**RTL specifics (FA):** ... assertions check string
content ..."; QA §2.2 "`scripts/i18n-parity.mjs` — fails if any key exists in
one of en/fa/ru but not the others, or if any rendered test screen contains raw
`${}`/`{n}` leftovers in any language."; Appendix D row 1.4 "flat
dot-namespaced keys; `t(lang,key,params)`; `Intl.PluralRules`; key parity across
en/fa/ru is a build gate"; F §4.7 "Multilingual header & explanation so any
user can read it immediately"; F §4.1 `Off (N)`, `All settings`, `One device,
one entry`, token rules; S §9.5 fewer-participants/redrawn notes; S §11.2 six
admin screens.

**Gates / verification:**
- Entry check: `tgcloud/lib/i18n/` held only `.gitkeep`; `miniapp/src/` only
  `.gitkeep`; `scripts/i18n-parity.mjs` was the inactive scaffold; prior tree
  clean at HEAD `943a48e`.
- `node --check` on `en.js`, `fa.js`, `ru.js`, `t.js`,
  `scripts/export-messages.mjs`, `scripts/i18n-parity.mjs` → exit 0 each.
- `npm run messages-export` → wrote `miniapp/src/messages.json`
  (`en=388 fa=388 ru=388`).
- `npm run i18n-parity` → exit 0: `[i18n-parity] OK: en=388 fa=388 ru=388
  (0 rendered fixture file(s) scanned; messages export in sync)`.
- `node scripts/export-messages.mjs --check` → exit 0: `[export-messages] OK:
  miniapp/src/messages.json is in sync`.
- `npm run test-unit` → exit 0: **173 pass, 0 fail, 0 cancelled, 0 skipped,
  0 todo** (145 prior + 28 new). New lib coverage: `en.js`/`fa.js`/`ru.js`
  100% lines/funcs, `t.js` 100% lines/funcs/branches 96.55%; all prior suites
  untouched and still green.
- `npm run import-lint` → exit 0: `[import-lint] OK: 0 giveaways file(s), 0
  games file(s) checked`.
- Forbidden-marker scan on new/modified files for `TODO|FIXME|.skip(` → no
  matches. No secrets hardcoded; no `tgcloud.jsonc` changes; no push/deploy
  performed (none required for task 1.4).

**Flagged (for task 2.x screens):** renderers must pull all visible strings
through `t(lang, key, params)` using the seeded families; count strings must
call the plural base keys (`results.participants`, `tokens.count`,
`draw.participants`, `review.characters`) with `{ n }` so
`Intl.PluralRules` selects the form; draft review labels
`wiz.review.off`/`wiz.review.allSettings` and manage `manage.allSettings`;
tables use `results.more` for truncation. Screen catalog fixtures should add
real `tests/fixtures/{rendered,screens}/*.json` so the parity gate scans them
for raw leftovers.
**Flagged (for Phase 8 Mini App):** import/consume `miniapp/src/messages.json`
(exported by this task via `npm run messages-export`), and apply
`dir('fa') === 'rtl'` / `rtlAttrs(lang)`; build/CI should run
`node scripts/export-messages.mjs --check` before bundling.
**Flagged (QA §10 human pass):** native Farsi and Russian speaker sign-off of
the seeded copy (menu, wizard, conditions, results) is still required before
launch; not automatable in L1.
**Flagged (standing):** full `npx tgcloud push` remains blocked by the
pre-existing task 8.1 `static.source: "dist"` missing-folder issue and
`tgcloud.jsonc` was intentionally untouched; task 1.4 performed no push/deploy.
No other deviations; prior flags stand.

## Task 1.5 — lib/fsm/wizard.js (kv-backed FSM) (2026-12-18)

**Status:** done.

**Deliverables:**
- `tgcloud/lib/fsm/wizard.js` — pure reducer core `(stateIn, event) ->
  { stateOut, actions[] }` with relative import `../config.js` only (no sdk,
  no npm packages). State shape: `{ step, data, history, updatedAt }` (unix
  seconds). Exports the declarative step registry (`defineStep`,
  `registerStep`, `hasStep`, `getStep`, `listSteps`, `unregisterStep`),
  `createWizardReducer` (injectable steps/transitions/clock) and default
  `reduce`/`wizardReducer`, `createInitialState`, `isExpired`, `kvByteLength`,
  `kvBudget`, canonical step names (`step1`–`step7` + `timezone` + `filters`),
  TTL/spill constants, and event/action type constants.
- `tgcloud/lib/fsm/fsmStore.js` — thin injected-kv adapter (`getState`,
  `saveState`, `deleteState`, `createFsmStore(kvClient)`) using
  `KEYS.fsmKey(tgId)` (`fsm:<tgId>`) and `TTL.fsmKey` (24 h = 86400 s) from
  `../config.js`; no sdk import, marked `PHASE 2 WIRING` / `PHASE 3 WIRING`.
- `tests/unit/fsm/wizard.test.mjs` — pure-Node unit suite covering every QA §3
  fsm row case: all seven step transitions + timezone sub-dialog + filters
  editor; Back pops with data intact; invalid text/callback keeps the step
  with `errorKey` and no advance; new wizard replaces old (with draft-exists
  `confirmReplace`/`cancelReplace` flow); 24 h expiry boundary; ~50 KB spill
  boundary; store adapter key/TTL/error paths.

**Behavior contracts:**
- Step definition contract: `{ render(user, data, { errorKey }), onText(data,
  text), onCallback(data, arg) }`; directives are `{ data?, errorKey?, next? |
  advance?, back?, cancel?, deleteDraft? }`. `data` is a shallow patch merged
  into accumulated wizard data.
- Parse failure (`errorKey`) re-renders the current step and takes precedence
  over every transition directive, so invalid input never advances.
- `next: true` walks `step1 → step2 → … → step7`; named sub-dialog targets
  (`timezone`, `filters`) and any step name registered by Phase 3 are allowed
  unless a custom transition policy rejects them. Back pops the history stack
  with data intact (including sub-dialog returns and root no-op).
- `start` with an active non-expired wizard emits `confirmReplace` without
  replacing; `confirmReplace`/`start {confirmed:true}` replaces via
  `deleteState('replaced')` + `saveState`; expired state is deleted on input,
  back, cancelReplace, or start (`reason: 'expired'`); cancel/deleteDraft
  clears state.
- `kvBudget(data)` computes JSON UTF-8 byte length and returns `'spill'` only
  when strictly greater than `LIMITS.DRAFT_SPILL_BYTES` (50 KiB), else `'kv'`.
- `isExpired(state, now, ttlSec = 24h)` returns true strictly when
  `floor(now) - floor(updatedAt) > ttlSec`; missing `updatedAt` is not proven
  stale (kv TTL still bounds it).
- Every transition emits `saveState` (`storage: 'kv'|'spill'`) and `render`
  actions; reducer never touches kv. `fsmStore` validates kv client shape
  (`get`/`set`/`delete`), keys via `KEYS.fsmKey`, and writes with
  `{ ttl: TTL.fsmKey }`.

**Spec quotes implemented (S §6.3; QA §3 fsm row):**
- S §6.3: "State: `kv.set('fsm:<tgId>', { step, data })` — one active wizard
  per user; starting a new one replaces the old (with a confirm screen if a
  draft exists)."
- S §6.3: "Steps are declarative: each step = `{ render(user, data),
  onText(data, text), onCallback(data, arg) }`; `wizard.js` persists `data`
  after each transition and enforces **back-navigation** (`← Back` pops to
  previous step's render with data intact)."
- S §6.3: "on parse failure the step re-renders with a localized error and
  **does not advance**."
- S §6.3: "Draft expiry: `sweepStaleWizards.js` (hourly cron) drops FSM states
  older than 24 h and their `drafts` rows; `Delete draft` button deletes
  immediately."
- QA §3: "`tests/unit/fsm/wizard.test.mjs` | §6.3 | reducer: step transitions
  for all 7 steps + timezone sub-dialog + filters editor; Back pops with data
  intact; invalid text keeps step; new wizard replaces old; draft-expiry
  predicate (24 h)".
- Task 1.5 plan: draft payload spill `> ~50KB (L8 — the spill path is a pure
  function decision: kvBudget(data) → 'kv' | 'spill')`; entry check "reducer
  imports cleanly; store adapter marked for Phase 2 wiring."

**Decisions:**
- **DECISION — spill persistence boundary:** the pure reducer decides the
  storage route via `kvBudget` and emits `saveState` with `storage:
  'kv'|'spill'`; writing the spilled payload to the `drafts` table (and the
  small kv pointer via `draft:<tgId>`) is left to the Phase 3 step/handler
  wiring, matching task 1.5's pure-decision scope. Affected: S §6.3/L8,
  task 1.5, Phase 3.
- **DECISION — state/history shape and step IDs:** wizard state persists
  `{ step, data, history, updatedAt }` (superset of §6.3's `{ step, data }`)
  so Back can pop the stack with data intact; canonical IDs are `step1`–`step7`,
  `timezone`, `filters` with Phase 3 registering real step modules by name.
  `updatedAt` uses unix seconds per conventions. Affected: S §6.3/§8.2, QA §3
  fsm row, Phase 3.
- **DECISION — injected store adapter:** `fsmStore.js` accepts an
  `sdk/kv`-shaped client (`createFsmStore(kv)` / named functions taking
  `kvClient`) instead of importing `sdk/kv`, keeping it pure-Node importable
  and testable; marked for Phase 2 wiring with the platform kv client.
  Affected: task 1.5 entry check, Phase 2.

**Gates / verification:**
- Entry check: `tgcloud/lib/fsm/` and `tests/unit/fsm/` held only `.gitkeep`;
  prior tree clean at HEAD `bb944d2`; config constants and adjacent pure-module
  conventions reviewed.
- `node --check tgcloud/lib/fsm/wizard.js` / `fsmStore.js` /
  `tests/unit/fsm/wizard.test.mjs` → exit 0 each.
- Pure-import check in suite: source files import only `../config.js`, no
  `sdk`/npm imports, no dynamic import/require.
- `npm run test-unit` → exit 0: **210 pass, 0 fail, 0 cancelled, 0 skipped,
  0 todo** (37 new tests). Coverage: `wizard.js` 99.41% lines / 97.28%
  branches / 100% funcs; `fsmStore.js` 100% lines/branches/funcs; overall lib
  coverage above the ≥90% line gate (all files 94.18% lines, `tgcloud/lib`
  modules 100% except `wizard.js` at 99.41%).
- `npm run import-lint` → exit 0: `[import-lint] OK: 0 giveaways file(s), 0
  games file(s) checked`.
- `npm run i18n-parity` → exit 0: `[i18n-parity] OK: en=388 fa=388 ru=388
  (0 rendered fixture file(s) scanned; messages export in sync)`.
- Forbidden-marker scan (`TODO|FIXME|.skip(` / skipped tests) on new files →
  no matches. No secrets; no `tgcloud.jsonc` changes; no push/deploy
  performed (not required for task 1.5).

**Flagged:**
- **Flagged (for Phase 2 handlers):** instantiate `createFsmStore(kv)` with
  platform kv, execute returned actions (`saveState`/`deleteState`/`render`),
  and route `confirmReplace` actions to the draft-exists confirm screen before
  committing replacement.
- **Flagged (for Phase 3 wizard steps):** register the real `step1`–`step7`,
  `timezone`, and `filters` definitions with `registerStep`; on
  `saveState.storage === 'spill'`, persist the payload in the `drafts` table
  (unique per user) and keep only the small kv pointer/state.
- **Flagged (standing):** prior flags remain; full `npx tgcloud push` stays
  blocked by the pre-existing task 8.1 `static.source: "dist"` missing-folder
  issue and `tgcloud.jsonc` was intentionally untouched.
No other deviations; prior flags stand.

## Task 1.6 — lib/security: guards.js + draw.js (RNG core) (2026-12-18)

**Status:** done.

**Deliverables:**
- `tgcloud/lib/security/draw.js` — pure-JS commit-then-reveal RNG core
  (spec §9.2, §9.3; QA §3 draw row, §7.2): exports `SEED_BYTES=16`,
  `SEED_HEX_LENGTH=32`, `RAND31_SPACE=2^31`, `RAND31_MAX`, `RAND31_REJECTION_CAP=64`,
  `utf8Bytes` (lone surrogates → U+FFFD, matches `TextEncoder`/`Buffer`),
  pure-JS `sha256Hex` (FIPS 180-4, verified against known vectors + Node
  crypto across padding boundaries), `secureSeed()` (128 bits from
  `crypto.getRandomValues`, 32 lower-case hex chars), `commitHash(seed,
  giveawayId, n)`, `createRng(seed)` (sfc32 32-bit stream), `rand31(source)`,
  `randBelow(max, source, cap)` (rejection sampling with bounded cap),
  `fisherYatesSample(ids, k, seed)` and `replay(seed, ids, k)`. No imports, no
  sdk/npm, no `Math.random`, no timers.
- `tgcloud/lib/security/guards.js` — pure decision helpers (spec §6.1, §9.1,
  §11.1/§11.2, §15.2, §16; QA §7.4): `floodCheck(counters, limit)` (count ≤
  limit allowed; `> 20` trips), `adminGate(role, action)` with the full
  `ADMIN_ROLE_MATRIX` (super/operator/support/non-admin × all nine QA §7.4
  actions; unknown/missing/prototype names fail closed), `ownershipCheck`,
  exact key derivations (`sentClaimKey`, `publishClaimKey`, `resultsClaimKey`,
  `broadcastUserClaimKey`, `drawLockKey`, `joinLockKey`, `broadcastLockKey`,
  `dailyClaimKey`, `referralClaimKey`) via `../config.js` `KEYS`, and
  `FLOOD_LIMITS`/`FLOOD_WINDOWS_SEC` constants. Imports only `../config.js`.
- `tgcloud/lib/security/guardsStore.js` — thin injected kv/cache adapter
  (task 1.5 `fsmStore.js` pattern): `createGuardsStore({ cache, kv })` with
  `flood`, one-time `claim*`/`lock*` helpers and `releaseJoinLock`, plus
  exported `floodCmd`/`floodCb`/`claim` helpers. All keys/TTLs come from
  `config.js`/`guards.js`; all calls awaited and atomic (`incr`/`add`/`delete`).
- `tests/unit/security/draw.test.mjs` — 26 tests: sha256 known vectors +
  Node cross-checks; UTF-8 edge cases; `secureSeed` (128 bits/stub/error);
  `commitHash` fixture `5793883cffb9bdc31b0195a12f3c533febc8f9472d8b9358b07051345ab5aa9f`
  + Uint8Array seed variant; PRNG/rejection-sampling boundary + bounded cap
  test; partial Fisher-Yates permutation/tail property + min(n,k) edges
  (k=0, empty, k≥n); replay determinism 3× over 100 random fixtures;
  per-commit battery 20 seeds × n=1000, k=50 (chi-square p > 0.01); deep
  battery n=100, k=10 (100k per commit; full 1M under `RNG_NIGHTLY=1` or
  `--nightly` — chi-square p > 0.001, strict ±1.5% of k/n).
- `tests/unit/security/guards.test.mjs` — 21 tests: source purity; flood
  thresholds/forms/validation; complete admin matrix table test + fail-closed
  cases; ownership allow/deny; every key derivation exact shape/config
  template/frozen registry/validation; adapter client validation, exact
  store/key/TTL call assertions, false-return propagation.
- `PROGRESS.md` — appended ledger row + this section only (prior entries
  untouched).

**DECISION:** Spec §9.2 writes `sha256(seed || giveawayId || n)` without a
byte encoding. Chosen canonical layout: seed bytes (UTF-8 of a string seed —
including 32-char hex seeds — or raw bytes for a `Uint8Array` seed) followed
by UTF-8 decimal `giveawayId` and UTF-8 decimal `n`, no separators; fixture is
the SHA-256 of `"00112233445566778899aabbccddeeff42421000"` (matches Node
`crypto.createHash('sha256')`).

**DECISION:** Pure-JS PRNG is sfc32 over four 32-bit state words derived from
128 seed bits (32-char hex seeds decoded to 16 bytes; other non-empty strings
and non-16-byte `Uint8Array`s SHA-256-hashed to 16 bytes). All draws use
`crypto.getRandomValues` only for the seed; no `Math.random`.

**DECISION:** Partial Fisher-Yates runs `min(n,k)` swaps; the returned array
lists winners in rank order first, then the unselected `n−k` ids restored to
their original relative order (satisfies QA "remaining n−k keep original
order" while winners match §9.2's partial-shuffle pseudocode; `k ≥ n` yields
all ids ranked by full shuffle). `randBelow` rejects mod-bias values from the
31-bit stream and falls back deterministically after the documented 64-draw
cap so no source can loop forever.

**DECISION:** Deep battery split follows the task block: per-commit default
runs 100k draws with a 5-sigma multinomial tolerance per participant plus the
same chi-square p > 0.001 gate; the full 1M battery asserts the strict reading
of QA §7.2 ("within ±1.5% of k/n" = `0.015 * k/n`) and p > 0.001. Because
`scripts/test-unit.mjs` passes no extra CLI flags to test files, nightly is
enabled via `RNG_NIGHTLY=1` (the test also accepts `--nightly` when the file
is invoked directly). Full 1M run executed now and passed (26/26 tests,
8.4 s); must remain green before Phase 6.

**DECISION:** Role matrix per spec §11.1/§11.2 + QA §7.4: `super` all nine
actions; `operator` all except `admins.add`/`admins.remove`; `support` only
`audit.read` (read-only); `non-admin` none. Task 7.2 should consume
`adminGate` directly if screen-level refinements are later requested.

**Flagged:**
- **Flagged (for Phase 6 `drawGiveaway.js`):** use `drawState` commit step
  ordering from spec §9.2 exactly: `secureSeed()` → `commitHash(seed, gid, n)`
  stored with `phase:'committed'` before reveal → participant ids in
  `(giveawayId, id ASC)` order → `fisherYatesSample(ids, winnerCount, seed)` →
  insert winners with rank → reveal `phase:'revealed'` (seed + commitHash +
  ids-hash) → enqueue verifyWinners. Re-verify with `replay(seed, ids, k)`
  for audits.
- **Flagged (for Phase 2/7 wiring):** handlers/endpoints/tasks instantiate
  `createGuardsStore({ cache, kv })` with platform clients; call
  `store.flood('cmd'|'cb', tgId)` for the flood guards and `adminGate(role,
  action)` before every admin action; write the QA §7.4 audit-attempt row for
  denied non-admin attempts (task 7.2).
- **Flagged (nightly CI):** add an off-peak CI job running
  `RNG_NIGHTLY=1 npm run test-unit` (or direct node invocation) before Phase 6
  so the full 1M fair-draw battery stays exercised; per-commit runs the 100k
  subset.
- **Flagged (standing):** prior flags remain; full `npx tgcloud push` stays
  blocked by the pre-existing task 8.1 `static.source: "dist"` missing-folder
  issue and `tgcloud.jsonc` was intentionally untouched.
No other deviations; prior flags stand.

## Spec-validity follow-up — align 0.1–1.6 code with the corrected spec (2026-12-21)

**Status:** done locally. Spec refs: S §5.2 `resultsInChannel`, §5.4 / §10.1
`lock:broadcast` start-only kv claim, F §4.1 A.7c Results in channel, S §6.3
timezone sign (already implemented in 1.2).

**Files changed:**
- `tgcloud/schema.js` + `tests/unit/schema.test.mjs` — added
  `resultsInChannel` (`results_in_channel`, default `separate_post`; enum
  `separate_post` | `reply_to_post` | `edit_original`).
- `tgcloud/lib/config.js` + `tests/unit/config.test.mjs` —
  `KEY_STORES.lockBroadcastKey` is `kv` (was incorrectly `cache`).
- `tgcloud/lib/security/guardsStore.js` + `tests/unit/security/guards.test.mjs`
  — `lockBroadcast()` uses `kv.add`; comments note continuation chunks must
  `kv.set`, not `add`.
- `tgcloud/lib/security/guards.js` — flood comments: 20 cmds / 60 s and 20
  callback taps / 10 s (logic unchanged).
- `tgcloud/lib/i18n/{en,fa,ru}.js` + `miniapp/src/messages.json` + catalog
  tests — added `wiz.step7c.*`; replaced `review.samePost` with
  `review.replyToPost` and `review.editOriginal`; catalogs now 394 keys each.
- `tgcloud/lib/time/tz.js` + `tests/unit/time/tz.test.mjs` — comments match
  the corrected formula; explicit UTC 11:00 + user 14:30 → +210 (already the
  implementation).

**Gates:** `npm run test-unit` → **258 pass, 0 fail**; `npm run i18n-parity`
→ en=fa=ru=394; `npm run import-lint` green.

**Blocked: staging migrate.** This environment has no `TGCLOUD_TOKEN` /
`.env`, so `npm run migrate-dryrun` failed with "No CLI access token". After
login, run `npx tgcloud push tgcloud/schema.js` then `npx tgcloud migrate`
(expected: one safe additive column on `giveaways`) and
`npm run migrate-dryrun` until zero pending. Do not `--yes` a warning-class
change.

**Flagged (for task 7.1):** `store.lockBroadcast(jobId)` is the **start-only**
claim. Continuation chunks must `kv.set('lock:broadcast:<jobId>', …)` and
must not call `lockBroadcast` again.

**Flagged (standing):** task 8.1 `static.source: "dist"`; Join Mini App
`?gw=<id>` still starts in tasks 5.1 / 8.1 / 8.2.

## Session S1 — Remaining pure domain (2026-12-22)

**Status:** done. Spec refs read: S §5.1, §6.4, §8.8, §8.10, §18.2, §20
D6/D12/D13; Q §3 wallet + validate + entry rows. Out of scope respected:
no handlers, no screens.

**Files created:**
- `tgcloud/lib/users/{register,language,timezone}.js` — upsert on `tgId`
  (`onConflictDoUpdate`); lang cache → db → `language_code` (fa/en/ru else
  en); tz + `tz:` kv mirror; local calendar date for D12.
- `tgcloud/lib/channels/{resolve,adminCheck,membership}.js` — L10 rights
  (channel `can_post_messages`, group `can_send_messages`); injected api;
  `subs:` memo key + chat_member invalidation helper.
- `tgcloud/lib/wallet/{ledger,tokens,stars}.js` — append-only ledger;
  referral 1–4 → +1, 5th → +3, 10th → +6; daily claim
  `daily:<gid>:<uid>:<YYYY-MM-DD>` TTL 48h; Stars `spend`/`deposit` throw
  `NOT_IMPLEMENTED`.
- `tgcloud/lib/giveaways/{validate,entry}.js` — create/edit limits,
  `resultsInChannel` enum, no Friends-only toggle while running, optimistic
  `version`; `checkConditions` shared array (bot + Mini App).
- `tests/unit/users/register.test.mjs`, `tests/unit/channels/resolve.test.mjs`,
  `tests/unit/wallet/ledger.test.mjs`, `tests/unit/giveaways/validate.test.mjs`,
  `tests/unit/entry/checkConditions.test.mjs`.

**Gates:** `npm run test-unit` → **323 pass, 0 fail**; `npm run i18n-parity`
→ en=fa=ru=394; `npm run import-lint` green.

**DECISION:** Spec §8.8 writes `amount = 1 + (count >= 5 ? 2 : 0) + (count >= 10 ? 5 : 0)`,
which pays **8** on the 10th friend. QA §3 and session S1 bind 10th → **+6**
(1+5, not stacked with the 5th's +2). Implemented the QA table.

**DECISION:** Daily token is the user-local calendar day (D12), not a rolling
24 h window. QA's "rolling-window predicate" is implemented as "same local
date → denied; next local date → allowed".

**Flagged (for S2):** instantiate language/timezone/register with platform
`cache`/`kv`/table builders; `chat_member` must call
`invalidateMembershipMemo`; `my_chat_member` should upsert `channels.isBotAdmin`
via `planChannelStore`.
**Flagged (for S5):** `checkConditions` + `applyGrant` / `grantDailyToken` /
`grantJoinToken`; friends-only = `user.referredBy != null`; one-device line
is informational (`met: true` always); fingerprint is advisory-only.
**Flagged (standing):** prior flags remain (8.1 `static.source`, staging
migrate for `resultsInChannel`, broadcast start-only lock).

## Session S2 — Core bot surfaces (2026-12-22)

**Status:** done locally. Spec refs read: F §3, §4.3–§4.7; S §6.1–§6.2,
§7.2, §8.1, §8.9, §8.12. Staging `npx tgcloud push` blocked (no CLI token).

**Files created:**
- `tgcloud/handlers/{message,callback_query,my_chat_member,chat_member,channel_post}.js`
- `tgcloud/lib/bot/{pipeline,platform,screens,loadScreens,startPayload,referralCode,chatMembers}.js`
- `tgcloud/lib/callbacks/grammar.js` — unpack `<area>:<action>[:<id>[:<arg>]]`
- `tgcloud/lib/render/screens/{mainMenu,hub,profile,stars,stats,referrals,commands,language,comingSoon,_blocks}.js`
- `tests/unit/bot/{pipeline,startPayload,chatMembers}.test.mjs`
- `tests/unit/callback-grammar.test.mjs`, `tests/unit/screens/core-screens.test.mjs`

**Files changed:**
- `tgcloud/lib/config.js` — `miniAppOrigin` / `miniAppBrowseUrl` / `miniAppJoinUrl`
- `tgcloud/lib/render/buttons.js` — outside-box `web_app` URLs
- `tests/l2/definitions.mjs` — H-01, H-03 (live `tgr` still needs a token)

**Gates:** `npm run test-unit` → **345 pass, 0 fail**; `npm run i18n-parity`
→ en=fa=ru=394; `npm run import-lint` green.

**DECISION:** Create a game is **disabled** (Bot API `disabled: {}`) and
`menu:game` / `gw:create` / `gw:mine` render coming-soon until S3/S4.
**DECISION:** `/start gw_<id>` opens the giveaways hub in S2; conditions +
Join Mini App are S5.
**DECISION:** Catalog `registerScreen.render` is the exported `render*`
function (fixture-inventory identity); renderers accept fixture or
`(user, data)`.

**Blocked: staging push / live H-01.** Tried `npx tgcloud push` (after a
local `dist/index.html` so the CLI could pass the static-source check).
Failed: "No CLI access token". Live `tgr` H-01/H-03 not run. No migrate
(schema unchanged).

**Flagged (for S3):** `dispatchWizard` hook is unused; `gw:create` still
coming-soon.
**Flagged (for S5):** `gw_` deep-link should open conditions, not hub.
**Flagged (standing):** 8.1 `static.source: "dist"` blocks push until
Mini App build or config change; staging migrate for `resultsInChannel`;
broadcast start-only lock.

## Session S3 — Create wizard + publish + sweeps (2026-12-22)

**Status:** done locally. Spec refs read: F §4.1 A (incl. 7c); S §8.2, §6.3,
§9.4. Staging push still blocked (no CLI token).

**Files created:**
- `tgcloud/lib/giveaways/{wizardSteps,wizardDispatch,post,publish,sweeps,participantCount}.js`
- `tgcloud/lib/render/screens/wizard.js` — step/review/confirm/posted/manage screens + catalog fixtures
- `tgcloud/tasks/{publishGiveaway,sweepDueGiveaways,sweepStaleWizards,orphanSweep,updateParticipantCount}.js`
- `tgcloud/tasks/drawGiveaway.js` — stub so §9.4 enqueue has a module (real draw is S6)
- `tests/unit/giveaways/wizard-s3.test.mjs`

**Files changed:**
- `tgcloud/lib/bot/{pipeline,platform,loadScreens}.js` — `gw:create` starts the wizard; `gw:launch` / `wiz:*`; FSM/draft/giveaway adapters
- `tgcloud.jsonc` — `sweep-due` `* * * * *`, `sweep-wizards` hourly, `orphan-sweep` 03:00 UTC
- `tests/l2/definitions.mjs` — H-04/05/08/09/10 (live `tgr` still needs a token)

**Gates:** `npm run test-unit` → **355 pass, 0 fail**; i18n 394; import-lint green.
H-04/05/08/09/10, K-01/02/09/09b/10/12, F-02 core covered in unit.

**DECISION:** Inside-box max 3 buttons/row (spec §7.1) so winners `1/3/5` + `10`
and count `100/500/1000` + `5000` wrap; feature file listed four on one row.
**DECISION:** `drawGiveaway.js` is a `NOT_IMPLEMENTED` stub so the due sweep
can enqueue the name; S6 replaces it.

**Blocked: staging push / live H-04.** No `TGCLOUD_TOKEN`. No migrate.

**Flagged (for S4):** My Giveaways list still coming-soon; manage card exists
for post-launch only.
**Flagged (for S5):** `/start gw_<id>` still opens the hub.
**Flagged (for S6):** replace `drawGiveaway` stub; verifyWinners.
**Flagged (standing):** `static.source: dist`; staging migrate; broadcast lock.

## Session S4 — Owner management (2026-12-22)

**Status:** done locally. Spec refs read: F §4.1 B + Edit + Link trackers;
S §8.3–§8.5, §8.7, §15.1. Staging push still blocked (no CLI token).

**Files created:**
- `tgcloud/lib/giveaways/{list,edit,owner,ownerDispatch}.js`
- `tgcloud/lib/render/screens/owner.js` — myGiveaways, linkTrackers, editGiveaway, confirms
- `tgcloud/tasks/{notifyCancelled,retryLostAdmin}.js`
- `tests/unit/giveaways/owner-s4.test.mjs`

**Files changed:**
- `tgcloud/lib/render/screens/wizard.js` — full manage card (All settings, Edit, trackers, draw, cancel)
- `tgcloud/lib/bot/{pipeline,platform,loadScreens,screens}.js` — `gw:mine` list; owner callbacks; adapters
- `tgcloud/handlers/my_chat_member.js` — lost-admin ladder on kick / resume on re-add
- `tgcloud/lib/config.js` — `lostAdminKey`, `LIMITS.LOST_ADMIN_DAYS`
- `tgcloud/lib/i18n/{en,fa,ru}.js` + `miniapp/src/messages.json` — trackers + bot-lost-admin keys
- `tests/unit/config.test.mjs`, `tests/l2/definitions.mjs` — H-06

**Gates:** `npm run test-unit` → **362 pass, 0 fail**; i18n parity + import-lint green.
F-05/06/10/17 and H-06 covered in unit.

**DECISION:** `updateGiveawayWhere` loads then updates (status/version guards in
app code) because prior sessions only used `eq()` on `sdk/db`.
**DECISION:** Daily lost-admin retry uses `tasks.enqueue(..., { delay: 23h })`
(L1 24 h horizon) instead of a new cron.

**Blocked: staging push / live F-05.** No `TGCLOUD_TOKEN`. No migrate.

**Flagged (for S5):** `/start gw_<id>` still opens the hub.
**Flagged (for S6):** replace `drawGiveaway` stub; verifyWinners.
**Flagged (standing):** `static.source: dist`; staging migrate; broadcast lock.

## Session S5 — Join (bot + endpoints) (2026-12-22)

**Status:** done locally. Spec refs read: F §4.1 C; S §8.6, §8.8, §12.2–§12.3.
Staging push still blocked (no CLI token).

**Files created:**
- `tgcloud/lib/giveaways/{join,joinDispatch}.js`
- `tgcloud/lib/render/screens/conditions.js`
- `tgcloud/endpoints/{getGiveaway,verifyTask,joinGiveaway,getMyStatus,claimDailyToken}.js`
- `tests/unit/giveaways/join-s5.test.mjs`

**Files changed:**
- `tgcloud/lib/bot/{pipeline,platform,loadScreens,screens}.js` — `/start gw_<id>` → conditions; `gw:check` invalidates `subs:`
- `tgcloud/lib/i18n/{en,fa,ru}.js` + `miniapp/src/messages.json` — `errors.captchaLocked`
- `tests/l2/definitions.mjs` — H-02, E-01..E-07

**Gates:** `npm run test-unit` → **372 pass, 0 fail**; i18n parity + import-lint green.
H-02, E-01..E-07, F-04 bot-side, concurrent join = one row (uq).

**DECISION:** Captcha attempt/lock/done keys reuse `sent:<job>:<id>` builders (no new KEYS family).
**DECISION:** Fingerprint `dev:` is recorded on join and never blocks (D13).

**Blocked: staging push / live H-02.** No `TGCLOUD_TOKEN`. No migrate.

**Flagged (for S6):** replace `drawGiveaway` stub; verifyWinners.
**Flagged (standing):** `static.source: dist`; staging migrate; broadcast lock.

## Session S6 — Draw + results (2026-12-22)

**Status:** done locally. Spec refs read: S §9.1 (WHERE verbatim), §9.2, §9.5, §9.7; Q §7.2.
Staging push still blocked (no CLI token).

**Files created:**
- `tgcloud/lib/giveaways/{draw,verify,results,drawDispatch}.js`
- `tgcloud/lib/bot/drawPlatform.js`
- `tgcloud/tasks/{drawGiveaway,verifyWinners,publishResults,notifyWinners}.js` (stub replaced)
- `tests/unit/giveaways/draw-s6.test.mjs`

**Files changed:**
- `tgcloud/lib/giveaways/{joinDispatch,sweeps}.js` — by_count join enqueues `drawGiveaway`; K-11 orphan participants + tokenLedger
- `tgcloud/tasks/orphanSweep.js` — deletes those orphans; `kv.set('orphan:report', …)`
- `tgcloud/lib/bot/loadScreens.js` — register results screens
- `tgcloud/lib/telegram/send.js` — `reply_to_message_id` for `reply_to_post`
- `tests/l2/definitions.mjs` — K-03..K-06 stubs

**Gates:** `npm run test-unit` → **390 pass, 0 fail**; i18n parity + import-lint green.
K-03 replay 10k/k=10; K-04 double-trigger one set; K-04b grace re-claim; K-05 n<k fewer-participants copy; K-06 40×25 + 2 same-seed redraws; K-09b/F-03/F-08/F-09 sweep planners; K-11 orphans; F-07 by_count enqueue + fingerprint/DMs.

**DECISION:** `drawGiveaway` applies the guarded claim UPDATE **before** `DELETE winners WHERE verified=0`. Spec §9.1 lists step 0 first; doing delete first lets a losing double-trigger wipe an in-flight unverified set (K-04). Crash-retry still deletes leftover `verified=0` rows after the grace-clause UPDATE wins. Affected: S §9.1 order, Q K-04 / 7.2.

**Blocked: staging push / live F-07/F-08.** No `TGCLOUD_TOKEN`. No migrate.

**Flagged (for S7):** broadcastChunk + admin console.
**Flagged (standing):** `static.source: dist`; staging migrate; broadcast lock.

## Session S7 — Broadcast + admin (2026-12-22)

**Status:** done locally. Spec refs read: S §10.1 (start-only lock), §11, §17.
Staging push still blocked (no CLI token).

**Files created:**
- `tgcloud/lib/{broadcast,admin,adminDispatch}.js`
- `tgcloud/lib/giveaways/broadcastDispatch.js`
- `tgcloud/lib/render/screens/admin.js`
- `tgcloud/tasks/{broadcastChunk,healthSweep}.js`
- `tests/unit/admin/broadcast-s7.test.mjs`

**Files changed:**
- `tgcloud/lib/bot/{pipeline,platform,loadScreens}.js` — `/admin` + `adm:*` routing; admin/broadcast deps
- `tgcloud.jsonc` — `healthSweep` cron `0 3 * * *`
- `tests/l2/definitions.mjs` — K-07/K-08 stubs

**Gates:** `npm run test-unit` → **401 pass, 0 fail**; i18n parity + import-lint green.
K-07 100 users chained + 403 blocked; K-08 429 same cursor no dupes; F-15 compose/send/cancel + audit; F-16 force-draw/cancel + non-admin denied audit.

**DECISION:** 429 retry of cursor 0 passes `attempt` so the start lock uses `kv.set` (not a second `kv.add`), otherwise the same-cursor retry is frozen by the start-only add (K-08). Sent-claim for a 429 recipient is deleted so that user is retried. Affected: S §10.1, Q K-08.

**Blocked: staging push / live F-15.** No `TGCLOUD_TOKEN`. No migrate.

**Flagged (for S8):** Mini App Join/browse ship; `static.source` vs `miniapp/dist`.
**Flagged (standing):** `static.source: dist`; staging migrate.

## One Mini App spec (2026-12-22)

**Status:** done — markdown contract only. Next coding session is **S8**.

**DECISION:** Features previously said two separate Mini Apps. Product is **one Mini App** (one origin, one Vite app, two Phase-1 pages with separate CSS). Phase 2 games are more routes (`/arena`, `/game/:id`) in the same app, not a second Mini App. Affected: F §1/§4.2/§5.1, S §2.2/§12/§18/D15, Q §9, implementation S8.

**S1–S7 code audit:** Join `miniAppJoinUrl` and Browse `miniAppBrowseUrl` already share `https://app<id>.tgcloud.ai`. No second Mini App to unwind. Leftovers deferred to S8:
- comment wording (“Active Giveaways Mini App URL”)
- `web_app` vs `webApp` on Join vs Active buttons
- `botSetup.js` + BotFather: one Mini App, menu → `/browse`
- folder layout `pages/join`, `pages/browse`, reserved `pages/arena`, `shared/`

**Files changed:** `spec/01-features.md`, `spec/02-technical-spec (1).md`, `spec/03-testing-qa.md`, `spec/implementation-plan.md`, `spec/implementation-plan-full.md` (archive header), `spec/old-bot-cleanup-guide.md`, `AGENTS.md`, this ledger.

## Session S8 — One Mini App, two pages (ship) (2026-12-22)

**Status:** done locally. Spec refs read: F §4.2; S §2.2, §12.1–§12.4, §20 D2/D3.
Staging push / live W-* on Telegram still blocked (no CLI token).

**Files created:**
- `miniapp/` Vite React 18 + TypeScript (`/` Join from `?gw=`, `start_param` fallback; `/browse` inline detail)
- `tgcloud/lib/giveaways/browse.js` — D2/D3 page, Mini App copy, list/setLanguage handlers
- `tgcloud/lib/botSetup.js` — `setChatMenuButton` for `/browse`
- `tgcloud/endpoints/{listActiveGiveaways,setLanguage}.js`
- `scripts/bundle-budget.mjs`
- `tests/unit/miniapp/s8.test.mjs`

**Files changed:**
- `tgcloud.jsonc` static block kept `source: dist` (Vite `outDir` is repo `dist/`)
- `package.json` `deploy` = miniapp-build + bundle-budget + `tgcloud push`
- `tgcloud/lib/bot/platform.js` `listActiveGiveaways`
- `tgcloud/endpoints/getGiveaway.js` attaches localized `copy`
- i18n en/fa/ru + `miniapp/src/messages.json` (`ma.*`, `errors.unauthorized`)
- `tests/l2/definitions.mjs` — E-08/E-09 stubs

**Gates:** `npm run test-unit` → **414 pass, 0 fail**; i18n parity + import-lint green; gzip JS **66349** ≤ 150 KB; no `api/` in dist.
W-01..W-09 unit-covered (routing, gate, join panel, edges, inline browse, toasts, theme/RTL CSS, reload). Live Playwright/Telegram and `npx tgcloud run lib/botSetup` need staging.

**DECISION:** Host path stays spec §2.2 `"source": "dist"`; Vite writes `../dist` instead of `miniapp/dist` so the standing 8.1 missing-folder flag is the build output, not a jsonc fork. Affected: S §2.2, task 8.1.

**Blocked: staging `npm run deploy` / live W-01..W-09.** No `TGCLOUD_TOKEN`.

**Flagged (for S9):** hardening SEC/i18n battery; run `botSetup` once on staging after first push.
**Flagged (standing):** staging migrate.

## Session S9 — Hardening (after ship) (2026-12-22)

**Status:** done. Spec refs read: S §16, §18, §19; Q §11–§13.

**Files created:**
- `tests/unit/hardening/s9.test.mjs` — SEC-01..09, 3-lang catalog battery, M-01..M-08 classifiers/deploy path, D-01..D-07 planners.

**Files changed:**
- `scripts/import-lint.mjs` — full S9 families (domain isolation, parse_mode/L12, endpoint identity/SEC-02, no timers/L1, no npm except sdk/L7, secret literals/SEC-01, `node --check`, adminAudit append-only/SEC-09, no `.references()`/L5); `runAllLints` export; main only when invoked.
- `scripts/migrate-dryrun.mjs` — `main()` guarded so importing `classifyMigrateOutput` does not hit live migrate.
- `tgcloud/lib/bot/platform.js` — `saveGiveaway` duplicate `row` binding (isolate SyntaxError; Node `--check` did not flag rest+`const`).

**Gates:** `npm run test-unit` → **427 pass, 0 fail**; i18n `en=fa=ru=410`; import-lint `102` modules green. Mini App gzip JS **66349** ≤ 150 KB.

**Live staging (M-01 / D-05 / D-04 / D-06):**
- Linked `app9201387978` via `TGCLOUD_TOKEN` env (gitignored `.env`; never committed).
- First `push` rejected (no snapshot / optimistic concurrency) — `fetch` then `push` (no `--force`).
- Deployed 107 modules + 4 schedules + `dist/` static (`https://app9201387978.tgcloud.ai/`). Local revision **3**. Webhook in sync; pending updates 0; never `--drop-pending`.
- `migrate --dry-run` classified one **safe** additive column `giveaways.results_in_channel`. `migrate --safe` applied it (never `--yes`). Second dry-run: no pending.

**DECISION:** Platform `run` only accepts `handlers/`, `endpoints/`, `tasks/`. `npx tgcloud run lib/botSetup` is not executable. Menu-button wiring still needs a thin `tasks/` wrapper (S10+). Affected: S §2.2 / S8 leftover.

**DECISION:** Catch-must-rethrow-or-`err:`incr (Q §12.1) is **not** activated as a lint family — it would rewrite many S2–S8 modules outside this session. Flagged for a dedicated pass.

**Chaos D-01/D-02/D-07:** planner + unit coverage (same-cursor broadcast, draw grace claim, kv spill). Live kick / kv-full / second-machine overwrite not planted.

**Flagged:** `tasks/botSetup.js` wrapper so menu button can be set via `tgcloud run`. Catch/err:incr lint. Live D-03 kick and D-07 kv-full.

## S9 follow-up — /start silent on staging (2026-12-22)

**Status:** done. Live `/start` returned no bubble because `sendRichMessage` 400'd: Main Menu always attached a photo block with `photo.file_id = startbanner.jpg` (not InputMediaPhoto `{ type, media }`). The error handler then rethrew, so Telegram showed nothing. CLI token was sufficient; no extra secrets.

**Fix:** omit banner until `BANNER.FILE_ID` is a real upload; map screen blocks to Bot API 10.2 at send time (`heading.size`, `table.cells`, `buttons.buttons`, photo `media`). `tgcloud run handlers/message /start` now fails only on dummy `chat_id` 1 (`chat not found`), not on block parse.

## S9 follow-up — Main Menu polish, icons, /admin, speed (2026-12-22)

**Status:** done and pushed to staging.

- Main Menu is banner-only (`spec/startbanner.jpg` hosted at `/startbanner.jpg`; `banner:file_id` cached in kv).
- tgiosicons custom-emoji ids filled in `config.js`; outside buttons emit `icon_custom_emoji_id` (needs bot-owner Premium, L13).
- Chat input **Menu** button: `setChatMenuButton({ type: 'commands' })` + `setMyCommands` (en/ru/fa) via `tasks/botSetup`.
- `/admin` bootstrap supers `5582070508` and `6082750182` (same allowlist as PR #12).
- `/start` speed: cache `getMe` in kv; skip `listUserChannels` on start/menu.

## Banner timestamp, flag-only language, Giveaways edit error (2026-12-22)

**Status:** done.

**Done:**
- Main Menu photo-only screens now send via `api.sendPhoto` so Telegram overlays the post time on the banner (same as a normal photo message). Cached `banner:file_id` is stored from the largest photo size.
- Language picker buttons are flag-only (`🇬🇧` `🇮🇷` `🇷🇺`) with no tgiosicons globe; active language still gets `✅`.
- Tapping Giveaways after a photo menu no longer shows `errors.generic`: `editMessageText` 400s like "there is no text in the message to edit" are treated as `fresh` and a new hub message is sent.

**DECISION:** Feature file §4.7 shows `🇷🇺 Русский` / `🇬🇧 English` / `🇮🇷 فارسی` plus a globe icon. Operator asked for flags only and no per-button icons. Catalogs `lang.en|fa|ru` are now the flags; names are not shown on the buttons. Affected: F §4.7, S §8.12.

## Banner time strip + /start generic error (2026-12-22)

**Status:** done (code). Live bot still on S9 until this branch is pushed.

**Cause:** Main Menu as `sendRichMessage` + photo is a card with an empty body, so Telegram draws the time under the image like a caption. When that send 400s (photo URL), the fallback `sendMessage` used `errors.generic` and **dropped the keyboard** — that is the `/start` "Something went wrong" bubble.

**Fix:** Banner is `sendPhoto` with no caption (native time-on-image). Photo is never put in a rich message. `editMessageText` on a photo menu always `fresh`-sends. Keyboard-only fallback uses ZWSP + `reply_markup`, never `errors.generic`.

## Staging push — banner/lang/giveaways (2026-12-22)

**Status:** done. `npx tgcloud push` to `app9201387978` (revision **6**). Webhook in sync; working tree clean vs cloud; static `https://app9201387978.tgcloud.ai/` up to date. `tasks/botSetup` cached `banner:file_id`. Never `--force`; no migrate.

## Wizard launch, draft reuse, and validation errors (2026-12-23)

**Status:** done.

**Fixed:**
- Invalid review drafts no longer launch: `ensureDraftRow` surfaces `validateCreate` errors, keeps FSM state, and `launchFromState` refuses to fabricate `id: undefined` or delete the wizard.
- Returning to review updates the existing draft row (`saveGiveaway` upsert by id) instead of inserting orphan `giveaways` / `giveaway_channels` rows.
- Launch uses a guarded `draft` + version update, bumps version, checks ownership, and derives immediate vs scheduled from the loaded row's `scheduledAt`.
- `showLaunchConfirm` persists `giveawayId` and rejects missing/foreign drafts; `confirmLaunch` requires FSM state.
- Step-2 channel picks validate duplicate/max before `storeChannel`.
- Resolve / post-intake / `adminErrorKey` keep the real error keys (`errNotAdmin`, `errCannotPost`, `errCannotSend`, `errUnverifiable`, `wiz.step3.errMedia`).
- `validate.*` keys exist in en/fa/ru; review screen renders `errorKey`.
- by_count `fallbackAt` stays anchored to the step-7 timestamp / stored `createdAt`.

**Gates:** `npm run test-unit` 444 pass / 0 fail; `npm run i18n-parity` en=429 fa=429 ru=429; `npm run import-lint` green. No staging push in this fix.

## Channel resolve API params, L10 membership, join lock (2026-12-23)

**Status:** done.

**Fixed:**
- `resolveChannel` calls `getChat({ chat_id })` and `getChatMember({ chat_id, user_id })`; failed calls keep `apiError` details (`code`, `description`, `method`) instead of swallowing them.
- `membershipLive` and draw-time `conditionChecks.membership` use `channel.isBotAdmin` (L10) instead of a hardcoded `botIsAdmin: true`; non-admin channels are unverifiable and skip `getChatMember`.
- `handleJoinGiveaway` enforces the `cache.add` join lock: a failed claim throws `ALREADY_JOINED`, and the claim is released in `finally` on every exit.

**Gates:** `npm run test-unit` 449 pass / 0 fail; `npm run import-lint` green (103 modules); no staging push in this fix.

## Captcha fail-closed/random challenge and localized condition details (2026-12-23)

**Status:** done.

**Fixed:**
- `evaluateCaptcha` no longer uses `Number(answer) === Number(expected)`; it requires a positive integer stored challenge and a valid integer answer, so missing/expired/zero challenges fail closed instead of passing `0`.
- `handleGetGiveaway` creates captcha challenges from `secureSeed()` (with injectable `secureSeed`/`crypto` deps) instead of deterministic public `giveawayId + userId`; `newCaptchaChallenge` hashes a cryptographic seed through the existing PRNG.
- `entry.js` condition details (`subscription`, unverifiable, captcha, premium, account level, boosts, countries, one-device, friends-only) now go through `t(lang, key, params)` with new en/fa/ru keys; captcha task detail no longer hardcodes English.
- `checkConditions` accepts `checks.requiredChannels` / `checks.listRequiredChannels` so raw giveaway rows without attached `requiredChannels` still include required subscription rows; join and draw dispatchers pass resolved channels through.
- Mini App `messages.json` re-exported with the new keys.

**Gates:** `npm run test-unit` 454 pass / 0 fail; `npm run i18n-parity` en=432 fa=432 ru=432; `npm run import-lint` green (103 modules); no staging push in this fix.

## Channel giveaways hub screen (2026-12-25)

**Status:** done.

**Fixed:**
- Tapping Menu `Giveaways` already routed to `giveawaysHub`; the hub copy and heading now match feature §4.1 and the reference Channel giveaways card.
- Title uses the tgiosicons gift (`GIVEAWAYS`). Description: prize + conditions, bot does the rest. Blockquote: posts in the channel, checks taps and grants a token, picks winners at the set time, posts results.
- Inside-box `Create giveaway` (green, `gw:create` → wizard step 1 Channel or chat) and `My giveaways` (blue). Outside-box `Menu` (red).
- `My APIs` stays omitted, as feature §4.1 and QA F-02 require.

**Gates:** `npm run test-unit` 469 pass / 0 fail; `npm run i18n-parity` en=438 fa=438 ru=438; `npm run import-lint` green (103 modules).

## Giveaways hub rich send, chat Menu commands, and bubble cleanup (2026-12-25)

**Status:** done.

**Cause:** Inside-box buttons set custom-emoji `alternative_text` to the button label. Telegram rejected the hub with `RICH_MESSAGE_EMOJI_INVALID`, the send layer fell back to plain text (no title, no Create/My giveaways), and the photo Main Menu stayed in the chat.

**Fixed:**
- `alternative_text` is the slot’s unicode emoji (`➕`, `📁`, …).
- Callback navigation that must send a new bubble deletes the previous message.
- Chat Menu button commands are `/menu` for everyone; admins also get `/admin`.

**Gates:** `npm run test-unit` 471 pass / 0 fail; `npm run i18n-parity` en=438 fa=438 ru=438; `npm run import-lint` green (104 modules).

## Create-wizard Refresh, step labels, Back, and full-width buttons (2026-12-25)

**Status:** done.

**Fixed:**
- Channel or chat has an inside-box `Refresh` button that reloads connected channels and chats.
- Each create step heading starts with `n/8 - title` (`1/8 - Channel or chat` through review as `8/8`).
- Back moves one step. Winners Back returns to Giveaway post. Join colour, results sub-phases, schedule prompt, and custom join text Back return to the previous phase of the same step.
- Duplicate callback deliveries of the same query id are ignored, so one Back tap cannot pop two steps.
- Coming forward into a step again resets that step to its default from the previous step (Subscriptions starts with the Channel or chat pick; later steps start empty).
- A lone inside-box button omits `align`, which Telegram draws full-width. Rows with more than one button stay centered.

**Gates:** `npm run test-unit` 475 pass / 0 fail; `npm run i18n-parity` en=440 fa=440 ru=440; `npm run import-lint` green (104 modules).

### miniapp-emerald-join — 2026-12-25

**Done:**
- Mini App Join and Active pages use the emerald full-page design, with top space reserved for Telegram’s back/header chrome.
- The center character is the provided Three.js emerald dice: sculpted body, gold top pips, amber eyes, smile, tilt, blink, and tap pulse.
- Top-left language icon opens English / فارسی / Русский. The join header shows the giveaway name, info, and `#giveaway-{id}`.
- Required channels have their own section. Fake participant avatars and the sample `14,250` count are gone; the real participant count stays.
- Join sends a stable device id. A second Telegram account on the same device, or the same IP when the endpoint context supplies one, is rejected with `DUPLICATE_ENTRY`.

**Gates:** `npm run test-unit` 476 pass / 0 fail; `npm run i18n-parity` en=458 fa=458 ru=458; `npm run import-lint` green (104 modules); Mini App gzip JS 77083 ≤ 153600.

### join-notice-wizard-ui — 2026-12-25

**Done:**
- A successful Mini App join sends one private message: the user is one of the participants in this giveaway. The send is claimed with `sent:join-notice:<giveawayId>:<userId>`.
- The Mini App calls `expand()` and `requestFullscreen()` when Telegram provides them, and sizes the page to the stable viewport height.
- Draft review uses the reference emojis and colours: See the post, green Launch, Post and button, Entry filters, Time, Results, Daily token, Friends only, red Delete draft, and Menu. The post table heading is `📝 POST`.
- Winners, Start, Posting time, Button, and Button colour screens use the reference prompts, hint quotes, presets, and button colours.
- Schedule first asks for the local clock when timezone is missing. After that, the bot accepts `18:00`, `25.09 18:00`, `tomorrow 18:00`, and `in 2 hours`, plus the matching fa/ru phrases.

**DECISION:** Spec §7.1 keeps inside-box rows at most 3 buttons. The winners presets stay `1 3 5` / `10` / `20 30 50` instead of four buttons on the first row.
**DECISION:** Step titles stay `{n}/8 - {title}` from the earlier wizard request. The schedule and colour screens use the reference headings without a step number.
**DECISION:** The review Results button stays `🏆 Results`. Results video is not a current giveaway setting.
**DECISION:** A bare `18:00` means today when that local time is still ahead, otherwise tomorrow.

**Gates:** `npm run test-unit` 479 pass / 0 fail; `npm run i18n-parity` en=470 fa=470 ru=470; `npm run import-lint` green (104 modules); Mini App gzip JS 77976 ≤ 153600.

### results-step-ui — 2026-12-25

**Done:**
- Results asks when to announce the results and offers blue `⏱ By time` and `👥 By participant count`.
- Participant count asks how many participants are needed, says results come as soon as that number is reached, and quotes the 90-day fallback date in the user's timezone.
- Results time asks the owner to pick an option or send a date and time, quotes `30.09 18:00`, `tomorrow 18:00`, and `in 3 days`, and offers In 1 day, In 3 days, and In 7 days.

**DECISION:** Spec §7.1 keeps inside-box rows at most 3 buttons. Count presets stay `100 500 1000` with `5000` on the next row.
**DECISION:** Fallback dates use the existing Intl `formatDate` output in the user's language and timezone.

**Gates:** `npm run test-unit` 480 pass / 0 fail; `npm run i18n-parity` en=471 fa=471 ru=471; `npm run import-lint` green (104 modules); Mini App gzip JS 78101 ≤ 153600.

### winners-row-layout — 2026-12-25

**Done:**
- Winners presets are `1 3 5 10` on the first row and `20 30 50` on the second row.
- Participant-count presets are `100 500 1000 5000` on one row.

**DECISION:** Spec §7.1 said inside-box rows hold about 3 buttons. Telegram RichBlockButtons accepts 1–8 buttons in one row, and the reference screens use four. The renderer now allows up to 8.

**Gates:** `npm run test-unit` 480 pass / 0 fail; `npm run i18n-parity` en=471 fa=471 ru=471; `npm run import-lint` green (104 modules); Mini App gzip JS 78101 ≤ 153600.

### stretch-inside-buttons — 2026-12-25

**Done:**
- Inside-box button rows with more than one button omit `align`, so Telegram stretches them across the bubble the same way lone buttons already did.
- Winners `1 3 5 10` and `20 30 50` now fill the row instead of sitting as small centered pills.

**Gates:** `npm run test-unit` 480 pass / 0 fail; `npm run i18n-parity` en=471 fa=471 ru=471; `npm run import-lint` green (104 modules); Mini App gzip JS 78101 ≤ 153600.

### draft-results-custom-text — 2026-12-25

**Done:**
- Custom text on the button step asks the owner to send a label, and typed button text is accepted on that step.
- Draft tables keep each item value and drop the `Value` header. Post and button opens an editor with Edit post and Post button.
- The participant notice names the giveaway id. Channel results list only the winners. The owner sees participant count, fake-entry count, and clickable winner Telegram ids. Winners get a notice with the giveaway id and channel.
- A participant-count ending draws as soon as the count is reached, and otherwise draws 6 months after the count is chosen. Rejected duplicate device or IP joins increment `fake_entries_count`.

**DECISION:** Spec §9.4 used a 90-day fallback. The owner asked for 6 months from the day the count ending is chosen. `fallbackAtFrom` now adds 6 calendar months.

**DECISION:** Channel results previously included the draw fingerprint and settings. The owner asked those posts to show only the winners.

**Gates:** `npm run test-unit` 482 pass / 0 fail; `npm run i18n-parity` en=479 fa=479 ru=479; `npm run import-lint` green (104 modules); Mini App gzip JS 78378 ≤ 153600.

### entry-filters-layout — 2026-12-25

**Done:**
- The Mini App join page no longer shows the 3D dice character, and the join cards sit under the title.
- Draft Entry filters uses the reference layout: Condition / Now table, collapsed condition notes, and icon buttons for required channels, captcha, Premium, account level, and boosts.
- Captcha and Premium buttons are green when on and red when off.
- The subscriptions step accepts more than one required channel, lists connected channels that can still be added, and the draft filters screen can reopen that list without dropping channels already added.
- Account level and boosts are saved on the draft and checked at join and winner verification.

**DECISION:** Countries stay off the filters screen. Telegram does not expose a user's country or phone number, and a language code is not a country.

**DECISION:** Spec §8.10 left account-level derivation TBD. Level 1 is a username or a visible profile photo. Level 2 is both. The owner can require any, 1, or 2.

**DECISION:** Profile filters, NFT, and paid entry are on the reference image and were not added. The owner named required channels, captcha, Premium, boosts, account level, and countries only if country can be detected.

**Gates:** `npm run test-unit` 486 pass / 0 fail; `npm run i18n-parity` en=506 fa=506 ru=506; `npm run import-lint` green (105 modules); Mini App gzip JS 74614 ≤ 153600.

### draft-time-start-choice — 2026-12-25

**Done:**
- Draft Time opens `5/8 - Start` with Right away and Schedule. Schedule still opens the posting-time screen after that choice.

**Gates:** `npm run test-unit` 486 pass / 0 fail; `npm run i18n-parity` en=506 fa=506 ru=506; `npm run import-lint` green (105 modules).

### boosts-level-screens — 2026-12-25

**Done:**
- Draft Boosts opens Channel boosts with Not required, 1+, 2+, 3+, 5+, 10+, and Custom amount.
- Draft Account level opens the level screen with Don't check, 5+, 10+, 15+, 20+, 30+, and Custom amount.
- Account level checks use Telegram `getChat` `rating.level`.

**DECISION:** The earlier username-and-photo level is replaced because Bot API exposes the Telegram rating level the reference screens describe.

**Gates:** `npm run test-unit` 486 pass / 0 fail; `npm run i18n-parity` en=517 fa=517 ru=517; `npm run import-lint` green (105 modules).

### draft-results-back-fix — 2026-12-25

**Done:**
- Opening Results from the draft and going back keeps the saved results ending. The draft no longer shows “Choose whether results are drawn by time or by participant count.”

**Gates:** `npm run test-unit` 486 pass / 0 fail; `npm run i18n-parity` en=517 fa=517 ru=517; `npm run import-lint` green (105 modules).
