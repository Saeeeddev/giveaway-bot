# Giveaway Bot — Full micro-task plan (ARCHIVE)

> **Do not execute this file by default.** Agents follow `spec/implementation-plan.md`
> (sessions S1–S11). Use this archive only when a short session is blocked and you
> need the original task X.Y prompt or Appendix D row.
>
> **What this was:** a complete set of copy-paste AI prompts that build the Telegram Giveaway Bot + one Mini App (two pages) exactly as specified in `spec/01-features.md` (product), `spec/02-technical-spec (1).md` (engineering) and `spec/03-testing-qa.md` (QA). Product rule: **one Mini App**, not two (supersedes any “two Mini Apps” wording remaining in the archived prompts below).
> **Design goal:** you can run the tasks in order, restart after any interruption, switch AI models between tasks, or re-run any single task (e.g. "do task 1.3") — and the codebase never gets corrupted or redone from scratch.
> **Source of truth hierarchy:** `spec/01-features.md` (WHAT) → `spec/02-technical-spec (1).md` (HOW — laws L1–L18 are binding) → `spec/03-testing-qa.md` (DONE — test IDs are the acceptance bar). This plan never overrides them; it only sequences them.

---

## 0. How to use this document (for you, the operator)

### 0.1 One-time repo setup (5 minutes)

1. Keep the contract files in `spec/` (do **not** rename or move them):
   - `spec/01-features.md`, `spec/02-technical-spec (1).md`, `spec/03-testing-qa.md`
   - `spec/implementation-plan.md` (this file)
2. Create an empty `PROGRESS.md` in the repo root with this initial content:
   ```markdown
   # Progress ledger
   Every task must append its status here. Never edit or delete past entries.

   | Task | Status | Date | Notes |
   | --- | --- | --- | --- |
   | (none yet) | | | |
   ```
3. Initialize git in the repo (`git init && git add -A && git commit -m "docs: spec files"`) **before** task 0.1.
4. Have two BotFather bots ready: a private **staging bot** (used for all development, tasks 0.1–10.6) and the **production bot** (touched only in Phase 11). Turn Serverless on for both in BotFather → your bot → Serverless, and save each CLI token.

### 0.2 The command protocol

Each task below has a **prompt block**. To run a task, give your AI agent exactly this message:

```
Read spec/01-features.md, spec/02-technical-spec (1).md, spec/03-testing-qa.md,
spec/implementation-plan.md, PROGRESS.md and AGENTS.md — in full, before writing anything.
Then execute task <X.Y> ("Task X.Y — <name>") from spec/implementation-plan.md,
obeying the Master Preamble in its section 1 exactly. Follow the entry check,
the scope fence, and the completion protocol. Report gate results when done.
```

Replace `<X.Y>` with the task number (e.g. `1.3`). That single message is all any AI needs — every task prompt is self-contained and references the three spec files itself. **Never** paste a task without the preamble (either the agent reads §1 from the file, or you paste §1 manually before the task block).

**Weak-model safeguard:** if the AI you are using is weak, small-context, or prone to skipping reading, send this longer version instead — it forces the reading order and the spec-section lookup that weak models skip first:

```
Read spec/01-features.md, spec/02-technical-spec (1).md, spec/03-testing-qa.md,
spec/implementation-plan.md, PROGRESS.md and AGENTS.md — in full, before writing anything.
Then execute task <X.Y> ("Task X.Y — <name>") from spec/implementation-plan.md,
obeying the Master Preamble in its section 1 exactly — especially the
READ-FIRST LAW: after reading the three spec files, locate the task's
"Spec refs" line, open EACH referenced spec section (e.g. "§9.1" means
spec/02-technical-spec (1).md section 9.1) and read it line by line before coding.
Then check the task's row in spec/implementation-plan.md Appendix D (task → spec
anchor map) and read every section listed there too. Follow the entry check,
the scope fence, and the completion protocol. When you are done, quote the
spec sections you implemented and which gate results prove each requirement.
```

### 0.3 The resume guarantee (why re-running a task is safe)

Every task prompt enforces, in this order:

1. **Read PROGRESS.md + `git log`** — know what is already done.
2. **Entry check** — the task lists the files it owns; the AI diffs expected vs. actual and only fills gaps.
3. **Scope fence** — a hard "out of scope" list; the AI may not touch other modules, even if it thinks they're wrong (it must note concerns in PROGRESS.md instead).
4. **Gates before done** — the named tests must pass and the previous phases' gates must still pass; PROGRESS.md is updated and one commit per task lands (`task X.Y: <title>`).
5. **No destructive commands** — never `git push --force`, never `tgcloud push --force`, never `migrate --yes` on warning-status changes, never delete or weaken tests.

If a session dies mid-task, the next session runs the same task number and completes from where the file inventory says it stopped. If you switch AI models, the new model reads the same files and follows the same protocol — nothing depends on conversation memory.

### 0.4 Rules for you (the human)

- Run tasks **in order within a phase**; phases in order. Cross-phase dependencies are listed per task ("Prereqs").
- Never let an AI "improve" something outside its task. If it reports a problem elsewhere, run the matching task or open a fix task (Appendix B).
- If a gate is red at the end of a session, do not proceed to the next task. Re-run the same task.
- Keep the three spec files read-only after setup: they are the contract. If reality forces a spec change, record it as a decision in PROGRESS.md (Appendix B explains the procedure).
- **Weak-model check:** before accepting a task as done, verify the AI actually read the specs — its completion report must quote the spec sections it implemented (per the Master Preamble's completion protocol) and name the gate results per requirement. An AI that cannot say which spec section defined a behavior did not read the spec; re-run the task with the longer command from §0.2. Appendix D gives you the expected "which sections" answer per task, so you can spot-check in ten seconds.

### 0.5 Phase overview

| Phase | Theme | Tasks | Exit gates (test families) |
| --- | --- | --- | --- |
| 0 | Bootstrap & guardrails | 0.1–0.3 | repo, CI scripts, config constants |
| 1 | Foundations (pure `lib/`) | 1.1–1.10 | L1 unit suites green; staging DB migrated (M-01) |
| 2 | Core bot surfaces | 2.1–2.6 | H-01, H-03; F-01/F-11/F-12/F-13/F-14 bot-side |
| 3 | Create Giveaway wizard | 3.1–3.8 | H-04/05/08/09/10; K-01/02/10/12; F-02 core, F-18 |
| 4 | Owner management | 4.1–4.5 | F-05/06/10/17; §7.1 edit+cancel rows; H-06 |
| 5 | Participant entry (bot + endpoints) | 5.1–5.4 | H-02; E-01..E-07; §7.1 join row |
| 6 | Draw system | 6.1–6.4 | K-03..K-06 (incl. K-04b), K-09/K-09b, K-11; §7.2; F-03/07/08/09 |
| 7 | Broadcast + admin plane | 7.1–7.4 | K-07/08; §7.3, §7.4; F-15/16 |
| 8 | Mini Apps (2 web pages) | 8.1–8.4 | W-01..W-09; E-08/09; hosting + bundle gates |
| 9 | Hardening (security, i18n, ops) | 9.1–9.4 | SEC-01..09; §10 battery; M-01..M-08; counters lint |
| 10 | System test completion | 10.1–10.6 | Full L2 matrix, F-01..F-18, batteries §7, S-01..S-08, W final |
| 11 | Production launch | 11.1–11.3 | R1–R4 release checklist, prod smoke, shadow pass |

---

## 1. Master Preamble (binding for EVERY task)

```
You are executing ONE numbered task of a larger, fully specified project: a high-scale
Telegram Giveaway Bot with one Mini App (Join + Active pages), running 100% on Telegram Serverless (tgcloud).

READ-FIRST LAW (the #1 rule — breaking it = failed run, even if the code works):
You do NOT know this project from your training data, from the conversation so
far, or from the task title. EVERYTHING you need is written in the repo files.
Before writing a single line of code you MUST:
1. Open and read spec/01-features.md IN FULL (the WHAT).
2. Open and read spec/02-technical-spec (1).md IN FULL (the HOW — laws L1-L18 in §4 are
   binding; §5.2 is the canonical schema; §7 defines every screen element).
3. Open and read spec/03-testing-qa.md IN FULL (the DONE bar — test IDs are named
   by your task; you cannot guess them).
4. Open and read PROGRESS.md and AGENTS.md.
5. Locate YOUR task's "Spec refs / Feature refs / Tests" line, then jump to
   EACH referenced section number and read it again carefully. These section
   numbers are not decoration: they are the exact paragraphs that define the
   behavior you must implement. If your task says "spec §9.1", you read §9.1
   line by line, including any WHERE clauses it specifies VERBATIM.
6. Read Appendix D of this file (task → spec anchor map) for your task's row.
Reading "around" the task or relying on the task summary alone is the single
most common way AI models fail this project: the summary uses the spec's
words, but the spec holds the definitions, exact values, orderings, and guard
clauses. When this task block and a spec section disagree, THE SPEC WINS and
the disagreement must be reported in PROGRESS.md (Appendix B procedure).

MANDATORY READING, in full, before writing any code:
1. spec/01-features.md                 — product requirements (WHAT; source of truth for features)
2. spec/02-technical-spec (1).md       — engineering spec (HOW; runtime laws L1–L18 in §4 are BINDING)
3. spec/03-testing-qa.md               — QA spec (DONE; the test IDs named by the task are the bar)
4. PROGRESS.md           — what previous tasks completed
5. AGENTS.md             — project conventions (created in task 0.1)

HARD RULES (breaking any one = failed run):
- Obey every law L1–L18 of spec §4, including: no setTimeout/timers (deferred work =
  tasks.enqueue with at/delay, 24h horizon; anything further out is picked up by cron
  sweeps); tasks run at-most-once (idempotent sends via kv claims); fan-out only via
  task chaining; cron sweeps are thin scanners; no foreign keys; every db call awaited;
  no npm packages/filesystem at runtime; kv values ≤64KB, keys ≤128 chars; atomic kv
  ops only (no read-modify-write); getChatMember only trusted when bot is admin; flood
  caps honored; file_id persistence; rich messages for all in-box UI; custom emoji
  degrade without owner Premium; initData is verified but authorization is still
  enforced; push never migrates the DB; deployed state mirrors the folder exactly;
  never message users who never started the bot; handle BotApiError per spec §15.1.
- Idempotency (spec §15.2): EVERY side effect is guarded by exactly one of: unique DB
  constraint, guarded status UPDATE, kv claim key, or kv atomic counter.
- Scope fence: implement ONLY the modules/behaviors this task lists. Do NOT refactor,
  rename, reorganize or "improve" anything else, even code you believe is wrong —
  write the concern into PROGRESS.md under "Flagged:" instead.
- Never delete or weaken an existing test. Never leave a TODO/FIXME or skipped test.
  Never use --force pushes, never run migrate --yes on warning-status changes.
- All user-facing strings go through t(lang, key, params); every key must exist in
  ALL THREE catalogs en/fa/ru (the parity gate must stay green).
- Timestamps stored as unix SECONDS integers (never Date.now() milliseconds).
- Screens are pure functions returning { blocks, replyMarkup, meta } (spec §7 R1);
  every new screen must be registered in the screen catalog with fixtures.

RESUME PROTOCOL (this run may be a restart after an interruption, possibly by a
different AI model):
1. Read PROGRESS.md and git log --oneline -25. Check whether this task (or parts of
   it) is already done.
2. Run the task's ENTRY CHECK: verify each file the task owns. Keep whatever is
   correct and complete; fix what is broken or spec-violating; create only what is
   missing. Never redo working code from scratch.
3. If the task is fully present and all its gates pass, do not rewrite anything —
   just re-verify, and report "already complete".
4. If you find work from this task half-finished, continue it from the file
   inventory; do not restart the task over.

COMPLETION PROTOCOL (before you may claim the task is done):
1. Run every gate listed in the task. All must pass. Include the output summary in
   your reply. If a gate needs the staging platform, run it there.
2. Re-run the regression gates named by the task (earlier suites must still pass).
3. Append to PROGRESS.md: task id, status "done" (or "blocked" + why), date, files
   created/changed, deviations from the spec, anything flagged for other tasks.
4. Commit everything with message `task X.Y: <title>`. One commit for this task.
5. Reply with: what was built, gate results, files touched, deviations, and the
   exact state for the next session.

IF BLOCKED: write the blocker, what you tried, and the smallest safe workaround into
PROGRESS.md under "Blocked: task X.Y", commit, and stop. Never guess around a
platform law, never fabricate a passing gate, never leave a red gate unreported.
```

---

## 2. The tasks

Every task block below is a standalone prompt. "Prereqs" are task numbers that must be done first. "Spec refs" / "Feature refs" / "Tests" point into the three documents — the AI must read them, not rely on this summary.

---

## Phase 0 — Bootstrap & guardrails

### Task 0.1 — Project scaffold, AGENTS.md, staging bot login

**Prereqs:** none. **Spec refs:** §2 (stack), §3 (project layout), §2.3 (BotFather checklist).

```
Task 0.1 — Project scaffold, AGENTS.md, staging bot login

Goal: a working tgcloud project for the STAGING bot (production comes in Phase 11),
with the exact folder skeleton of spec §3 and an AGENTS.md that keeps every future
AI session honest.

Steps:
1. npm create @tgcloud/bot@latest giveaway-bot (project root = repo root).
2. Verify the CLI works: npx tgcloud status. Log in with the STAGING bot's CLI
   token (BotFather → your bot → Serverless). Never use the production token here.
3. Create the folder skeleton EXACTLY per spec §3: tgcloud/{handlers, endpoints,
   tasks, lib/{i18n, render, giveaways, wallet, users, channels, fsm, security, text,
   time, domains/games}, schema.js}, miniapp/, scripts/, tests/unit/ (subdirs per QA
   doc §3). handlers/, endpoints/, tasks/ stay FLAT (platform law); only lib/ may
   nest. Delete any sample handler/endpoint files the scaffold created that we don't
   use, so the deployed state mirrors our layout from the first push.
4. Create tgcloud.jsonc with: $schema line, "static": { "source": "dist", "spa":
   true, "immutable": ["/assets/*"] }, "schedules": {} (empty for now; Phase 3 fills
   it). Remember: push mirrors the folder, so this file is the only source of both.
5. Write AGENTS.md at the repo root capturing: the runtime laws summary (spec §4
   table, condensed), "every db call awaited", "unix SECONDS timestamps",
   "relative imports WITH .js extension", "all strings through t()", "no npm at
   runtime", "screens are pure functions", "idempotency contract §15.2", the
   scope-fence rule, the PROGRESS.md protocol, and "npx tgcloud run is the debug
   loop; push only at phase ends unless the task says otherwise".
6. Write .gitignore: .tgcloud/, node_modules/, miniapp/dist/, .env*.
7. Set up package.json scripts exactly per QA doc §2.2: test-unit, i18n-parity,
   import-lint, migrate-dryrun, deploy (build-then-push for miniapp later; for now
   a placeholder that fails with a note "miniapp not built until Phase 8").
8. git init (if not already), commit.

Entry check: npx tgcloud status succeeds; folder matches spec §3 names exactly.
Gates: npx tgcloud status shows the cloud empty & in sync after a first push of an
empty-but-skeleton project (push the skeleton with NO handlers; confirm 0 modules
flagged); git log has the commit.
Out of scope: schema.js contents (task 1.1), any handler code, CI (task 0.3).
```

### Task 0.2 — Test toolchain: tgr driver, seed, drive-bot, loadgen scaffolds

**Prereqs:** 0.1. **Spec refs:** QA §2.2, §2.3 (test data rules).

```
Task 0.2 — Test toolchain scaffolds

Goal: the five QA scripts exist as working harnesses (they will gain cases as
phases land; this task creates the harness, not the test cases).

Steps:
1. scripts/test-unit.mjs — runs `node --test tests/unit/`; exits non-zero on any
   failure; prints coverage summary via --experimental-test-coverage.
2. scripts/tgr.mjs — the L2/L3 driver per QA §2.2: wraps `npx tgcloud run <module>
   '<json5 payload>'`, captures stdout/JSON, applies declarative assertions
   (assert blocks in the test definition), maintains tests/results/<run-id>.json
   ledger with pass/fail + elapsed; supports --bail and --record. Test definitions
   live in tests/l2/definitions.mjs keyed by test ID (H-01 … K-12, E-01…); this
   task ships the runner + 2 DEMO definitions (one trivially true, one asserting
   a marker file) so the harness itself is proven, and the demo defs are marked
   `demo: true` so CI skips them once real cases land.
3. scripts/seed.mjs — staging population generator per QA §2.3/§8.1: synthetic
   Telegram ids from 9_000_000_000+seed. In THIS task create only the id-range
   logic and a `--self-check` mode that validates parameters without touching
   the DB. Do **not** create `tgcloud/tasks/seed.js` yet — schema.js belongs to
   task 1.1, and the seeding task is finished in task 10.1.
4. scripts/drive-bot.mjs — L3 driver per QA §2.2: declares journeys as step lists
   (send X → expect screen Y contains block Z), drives them via the staging bot's
   dev-only /q harness route (that route is created in task 2.1 with the message
   handler), and asserts on responses. This task creates the script with journey
   registration + assertion engine; journeys are added per-phase.
5. scripts/loadgen.mjs — L4 driver per QA §2.2: runs concurrent `tgcloud run`
   payloads (concurrency knob); scenarios are added in Phase 10.
6. scripts/i18n-parity.mjs + scripts/import-lint.mjs + scripts/migrate-dryrun.mjs
   — create now as gates that PASS trivially on the empty tree (they gain rules
   as code lands: parity becomes active in task 1.4 when catalogs exist; import
   rules activate in task 1.2 with the first lib/ files). Their structure must
   match QA §2.2 exactly so later tasks only extend them.

Entry check: all six scripts run green on the empty project.
Gates: npm test-unit green (0 tests, exit 0 — configure the runner to treat an
empty suite as green with a warning); tgr.mjs demo run green; git commit.
Out of scope: any real test case, any platform logic.
```

### Task 0.3 — config.js + constants, tgcloud.jsonc final review

**Prereqs:** 0.1. **Spec refs:** §3 (lib/config.js), §8.11, §16.

```
Task 0.3 — config.js + constants

Goal: every cross-cutting constant lives in one place, per spec §3's lib/config.js
and §16 ("tgiosicons IDs are config constants").

Steps:
1. Create tgcloud/lib/config.js exporting named constants:
   - LIMITS: MAX_REQUIRED_CHANNELS=10, WINNERS_MIN=1, WINNERS_MAX=1000,
     JOIN_BTN_TEXT_MAX=40, CAPTCHA_MAX_ATTEMPTS=5, CAPTCHA_COOLDOWN_SEC=600,
     DAILY_TOKEN_WINDOW_SEC=86400, FALLBACK_DRAW_DAYS=90, POST_TEXT_MAX=4096,
     DRAW_PAGE_SIZE=5000, VERIFY_WINNERS_BATCH=25, BROADCAST_BATCH=25,
     BROADCAST_PAUSE_MS≈1000, PARTICIPANT_COUNT_DEBOUNCE_SEC=60,
     SUBS_MEMO_TTL_SEC=300, FSM_TTL_HOURS=24, DRAFT_SPILL_BYTES≈50*1024,
     MY_GIVEAWAYS_PAGE_SIZE=5, ACTIVE_PAGE_SIZE=20, SWEEP_MAX_SCAN=500.
   - KEYS: every kv/cache key pattern from spec §5.4 as template functions
     (fsmKey, draftKey, floodCmdKey, floodCbKey, lockDrawKey, lockJoinKey,
     lockBroadcastKey, subsKey, cntPostKey, langKey, sentKey, tzKey,
     dailyKey, devKey, reftKey, tokbalKey, qKey, errKey, broadcastStateKey) —
     with a static test asserting none exceeds 128 chars at max ids and that
     values carry the right TTLs from §5.4.
   - STYLES: button style maps (green→success, blue→primary, red→danger,
     default→omitted) shared by render and bot screens.
   - URLS: NEWS_CHANNEL_URL, SUPPORT_GROUP_URL (placeholders until you give the
     real links — mark clearly in config comments; F-14 asserts against config,
     not literals).
   - EMOJI: tgiosicons custom-emoji ids as named constants with the degrade
     flag logic centralized (spec §16, L13) — id values come from the pack
     t.me/addemoji/tgiosicons and MUST be verified in task 11.1; store them in
     one object so a pack change is a one-file edit (spec §16).
   - PHASE: STAGE = 'staging' (constant; staging vs prod is which folder you
     push, spec §19 — never env at runtime).
2. Unit tests: tests/unit/config.test.mjs — key lengths, TTL table matches §5.4,
   style map completeness, every constant documented.

Entry check: config.js imports cleanly in a pure-Node context (no sdk imports —
config must be import-safe for unit tests, QA T-BOUND).
Gates: npm test-unit green; import-lint green; commit.
Out of scope: i18n catalogs, any render code.
```

---

## Phase 1 — Foundations (pure lib/, no Telegram surface yet)

### Task 1.1 — schema.js (all tables) + first migrate on staging

**Prereqs:** 0.1, 0.3. **Spec refs:** §5 (domain model; §5.2 full listing is CANONICAL).

```
Task 1.1 — schema.js: the full canonical schema

Goal: tgcloud/schema.js matches spec §5.2's listing EXACTLY (table names, column
names/types/modes, defaults, indexes, uniques — every named index and constraint).
The listing is the contract; the QA doc's R2 gate (migrate --dry-run zero pending)
depends on it.

Steps:
1. Write tgcloud/schema.js exactly per spec §5.2: users, channels, userChannels,
   giveaways (including `resultsInChannel` / `results_in_channel`), giveawayChannels, participants, winners, tokenLedger, referrals,
   admins, adminAudit, drafts. Every index/unique from the listing must be present
   (idx_users_tg, idx_users_ref_by, uq_channels_tgid, uq_user_channel, idx_uc_user,
   idx_gw_owner, idx_gw_status, idx_gw_pub, uq_gw_channel, uq_participant,
   idx_part_gw, uq_winner, idx_win_gw, idx_tl_user, uq_referral, idx_ref_referrer,
   idx_admins_tg, idx_audit_admin, uq_draft_user).
   Laws: NO .references() anywhere (L5 — the DSL throws if you try, so don't);
   timestamps are unix-seconds INTEGER with mode: 'timestamp' where the spec shows
   it; boolean columns as the spec declares them.
2. Sanity checks as a unit-style script (local, no sdk import): parse the file and
   assert the table set + column names match a hardcoded inventory list taken
   from spec §5.2 (this becomes a permanent regression test preventing accidental
   schema drift; it may import the file only if import-safe — otherwise do a
   regex/AST inventory on the source text).
3. Deploy to staging: npx tgcloud push (schema deploys, DB NOT touched), then
   npx tgcloud migrate — review the classification (everything should be 'safe' —
   new tables), confirm each. Then npx tgcloud migrate --dry-run MUST report zero
   pending changes (QA gate R2/M-01).
4. Record the applied migration in PROGRESS.md.

Entry check: schema.js exists and diffs clean against spec §5.2's listing (do a
careful manual column-by-column comparison — column names in snake_case via the
DSL string arg, e.g. integer('tg_id')).
Gates: migrate --dry-run zero pending on staging (M-01); inventory test green;
commit.
Out of scope: any lib/ domain functions using these tables (later tasks), the
seeding task (10.1).
```

### Task 1.2 — lib/text (parse.js, truncate.js) + lib/time (tz.js)

**Prereqs:** 0.3. **Spec refs:** §8.2 (wizard input parsing), §6.3 (timezone capture), QA §3 row 1–2.

```
Task 1.2 — parsers and timezone math (pure)

Goal: every free-text input the wizard accepts is parsed by pure, unit-tested
functions; timezone capture from the "14:30" answer works per spec §6.3/§8.2.

Files to create:
- tgcloud/lib/text/parse.js exporting:
  * parseDateTimePhrase(text, lang, tzOffsetMin, nowUnix) → { unix, errorKey }
    understanding per-language (fa/en/ru) grammars for: `30.09 18:00`,
    `tomorrow 18:00`, `in 3 days` (feature §4.1 A step 7b). Rejections localized
    via error KEYS (never strings): invalid date (32.13), invalid time (99:99),
    negative offsets (in -1 days), past dates, overflow.
  * parseWinnerCount(text) → { value, errorKey } — 1..1000 integers only; rejects
    0, 1001, 2.5, -3, non-numeric (QA §3 parse suite cases).
  * parseJoinButtonText(text) → { value, errorKey } — ≤ 40 chars (LIMITS), trimmed,
    emoji-length aware (no mid-emoji cut ever — QA §10 mixed-language).
  * startParamEncode/Decode — base64url codec for /start payloads (ref_<code>,
    gw_<id>, addchannel, addgroup) with ≤64-char budget check.
  * parseChannelRef(text) → { kind: 'username'|'link'|'tg_id'|'forward_payload',
    value, errorKey } for @username, t.me/… links (incl. +invite-hash forms),
    numeric -100… ids (spec §8.2 step 1).
- tgcloud/lib/text/truncate.js — emoji-aware truncation with safe cut points
  (QA §10: never mid-emoji, bidi-safe).
- tgcloud/lib/time/tz.js exporting: tzOffsetFromClockAnswer(answerHHMM, nowUtc) →
  minutes offset (spec §6.3: **user local minus UTC**, with midnight wrap into
  [-12h, +14h]; UTC 11:00 + user 14:30 → +210); localToUnix(localSpec, tzOffsetMin);
  unixToLocalFormat(unix, tzOffsetMin, lang) using Intl (FA Persian calendar,
  RU 24h, EN locale default — spec §13).

Unit tests (QA §3, rows 1–2 are the case lists — implement EVERY case):
- tests/unit/text/parse.test.mjs — all listed accept/reject cases in all 3
  languages, boundary values, the exact examples from the feature file.
- tests/unit/time/tz.test.mjs — sign check UTC 11:00 + user 14:30 → +210;
  positive/negative/half-hour offsets (India +5:30, Iran +3:30); midnight wrap;
  mocked clock, round-trips, DST-note behavior (stored offset used
  as-is — documented, spec §20 D-note).

Entry check: files exist; import-safe (no sdk imports).
Gates: npm test-unit green (parse + tz suites at 100%); import-lint green.
Out of scope: FSM integration (1.5), render (1.3).
```

### Task 1.3 — lib/render (table, buttons, details, banner, markup) + screen-catalog framework

**Prereqs:** 0.3, 1.2. **Spec refs:** §7 (all of it), QA §3 render rows.

```
Task 1.3 — Rich-message rendering engine + screen catalog

Goal: spec §7's rendering engine — every bot screen is a PURE function returning
{ blocks, replyMarkup, meta } (law R1), built from five builder modules; plus the
screen-catalog framework QA §3's catalog battery depends on.

Files to create:
- tgcloud/lib/render/table.js — RichBlockTable builder: is_striped (alternating
  shading), is_bordered, is_compact, header via is_header, key-value row helper,
  empty-value → "—" (QA table suite cases).
- tgcloud/lib/render/buttons.js — inside-box rows builder (RichBlockButtons,
  RichMessageButton with style success/primary/danger/omitted, ≤3/row, align
  center) AND outside-box builder (InlineKeyboardMarkup rows with style +
  icon_custom_emoji_id); callback_data from the §6.2 grammar
  (<area>:<action>[:<id>[:<arg>]]) with a pack() helper ENFORCING ≤64 bytes.
- tgcloud/lib/render/details.js — RichBlockDetails builder (summary + blocks +
  is_open) for `Off (N)` and `All settings` collapsibles.
- tgcloud/lib/render/banner.js — RichBlockPhoto banner (startbanner.jpg) + section
  headings builder.
- tgcloud/lib/render/markup.js — inline text: RichTextBold/Italic,
  RichTextCustomEmoji (tgiosicons from config, degrade path when Premium off —
  law R4), links, RichTextDateTime (locale-aware dates — NO string math).
- tgcloud/lib/render/screens/ directory + catalog.js: a registry mapping screen
  ids → screen functions; a fixture-inventory test hooks here (QA §3: a screen
  not in the catalog can't ship). This task ships the registry + 0 screens.
- tgcloud/lib/telegram/send.js — the single send layer (law L18/R2): send(),
  edit() wrappers catching expected BotApiError codes (429 → surfaced to caller
  with retry_after, 400 "message is not modified" → swallow, 403 → blocked flag
  handling hook, 400 "message to edit not found" → fresh-render signal) and
  rethrowing the rest. Handlers/tasks never call api.send* directly.

Unit tests (QA §3 render rows — every listed case):
- tests/unit/render/table.test.mjs, buttons.test.mjs (incl. the ≤64-byte
  property test over ALL generated callback_data across fixtures; the Premium
  on/off emoji injection cases; no hardcoded strings — all labels via t()),
  details.test.mjs.
- tests/unit/screens/catalog-framework.test.mjs — registry loads; fixture
  inventory test scaffolding (asserts every render* export in lib/render/screens/
  is registered).

Entry check: builders exist and are pure (no sdk imports except types — if the
sdk exposes types, prefer keeping even send.js thin and unit-test the decision
logic by dependency-injecting the api object).
Gates: npm test-unit green; import-lint green.
Out of scope: any actual screen (Phase 2+ builds them into the catalog).
```

### Task 1.4 — lib/i18n: catalogs (en/fa/ru) + t() + parity gate activation

**Prereqs:** 0.2, 0.3. **Spec refs:** §13, QA §10.

```
Task 1.4 — i18n catalogs + t() loader

Goal: the three catalogs and the t() loader per spec §13; the Mini App later
consumes the SAME keys via a generated messages.json (build-time export script
created here).

Files:
- tgcloud/lib/i18n/en.js, fa.js, ru.js — flat dot-namespaced key→string maps
  with {n} interpolation. Seed them NOW with every key the screens of Phases
  2–8 will need, derived by walking the feature file screen-by-screen: menu.*,
  hub.*, wiz.step1..7 (titles, prompts, errors), wiz.tz.*, review.* (table
  labels), launch.*, manage.*, edit.*, conditions.* (incl. one-device line),
  mygiveaways.*, profile.*, stars.*, stats.*, referrals.*, commands.*, news.*,
  support.*, lang.*, adm.* (overview, broadcast, giveaways, users, admins,
  audit — spec §11.2), errors.* (generic, flood, not-your-giveaway, slow-down),
  draw.* (results copy, fewer-participants note, redrawn note), tokens.*.
  Copy text is localized properly in all three (Farsi and Russian written
  natively, not machine-literal). The multilingual language-selector header
  (feature §4.7) is a key too.
- tgcloud/lib/i18n/t.js — t(lang, key, params): lookup with {n} interpolation,
  Intl.PluralRules for count strings (FA/EN/RU rules), missing-key → throw in
  tests / return key in production path (but the parity gate must make this
  unreachable); date formatting via lib/time/tz.js.
- scripts/export-messages.mjs — merges the three catalogs into
  miniapp/src/messages.json (build-time sync; CI parity check ensures the export
  is committed and in sync — add this to package.json scripts and CI in 0.3
  style).
- Activate scripts/i18n-parity.mjs fully: every key in one must be in all three,
  placeholder {n} counts must match, and a rendered-screen scan for raw ${}/{n}
  leftovers (QA §2.2 definition).

Unit tests: tests/unit/i18n/*.test.mjs — t() interpolation, plural rules per
language (QA §3 i18n row: "N participants" forms), parity harness cases, FA
Persian-calendar date format, RTL marker only for fa.

Entry check: catalogs import-safe; no key missing in any language.
Gates: npm test-unit green; npm run i18n-parity GREEN (now a real gate).
Out of scope: Mini App consumption (Phase 8), language switching handler (2.5).
```

### Task 1.5 — lib/fsm/wizard.js (kv-backed FSM)

**Prereqs:** 0.3, 1.2. **Spec refs:** §6.3, QA §3 fsm row.

```
Task 1.5 — Wizard FSM

Goal: the declarative, kv-backed finite-state machine per spec §6.3: steps as
{ render(user,data), onText(data,text), onCallback(data,arg) }, one active
wizard per user (kv fsm:<tgId>, 24h TTL), back-navigation with data intact,
new-wizard-replaces-old (with draft-exists confirm), draft payload spilling to
the drafts table when > ~50KB (L8 — the spill path is a pure function decision:
kvBudget(data) → 'kv' | 'spill').

Files:
- tgcloud/lib/fsm/wizard.js — pure REDUCER core (stateIn, event) → { stateOut,
  actions[] } with NO sdk imports (so it's unit-testable); plus a thin kv-backed
  store adapter (getState/saveState/deleteState using config KEYS) kept in a
  separate file fsmStore.js so the reducer stays pure.
- The step registry pattern: steps register by name; the reducer enforces
  transitions; onText/onCallback parse failures re-render with errorKey and DO
  NOT advance (spec §6.3).

Unit tests: tests/unit/fsm/wizard.test.mjs — ALL QA §3 fsm row cases: every step
transition for wizard steps 1–7 + timezone sub-dialog + filters editor; Back pops
with data intact; invalid text keeps step; new wizard replaces old; 24h expiry
predicate; spill decision boundary at ~50KB.

Entry check: reducer imports cleanly; store adapter marked for Phase 2 wiring.
Gates: npm test-unit green; import-lint green.
Out of scope: the actual wizard steps' render/onText content (Phase 3), handler
wiring (Phase 2).
```

### Task 1.6 — lib/security: guards.js + draw.js (RNG core)

**Prereqs:** 0.3, 1.1. **Spec refs:** §4 (L9, L13), §9.2, QA §3 draw row.

```
Task 1.6 — Security guards + provably-fair RNG

Goal: the two security-critical pure modules.

Files:
- tgcloud/lib/security/draw.js — the commit-then-reveal RNG per spec §9.2:
  * secureSeed() — 128-bit from crypto.getRandomValues
  * commitHash(seed, giveawayId, n) — sha256 (pure-JS implementation in lib/ —
    no npm, L7)
  * fisherYatesSample(ids[], k, seed) — PARTIAL shuffle touching only the first
    k slots (permutation property: remaining n−k keep original order — QA
    asserts this), rand31 with mod-bias rejection sampling and a bounded
    rejection cap, min(n,k) edge (all win, ranked by shuffle order).
  * replay(seed, ids, k) — deterministic re-computation for the audit path.
- tgcloud/lib/security/guards.js — pure decision helpers used by handlers/
  endpoints later: floodCheck(counters, limit) decisions, adminGate(role,
  action) → allow/deny per the spec §11.2 role matrix, ownershipCheck, and the
  idempotency key derivations. kv/cache calls live in a thin adapter file (like
  task 1.5) so the decision logic is unit-testable.

Unit tests (QA §3 draw row — the RNG battery is the product's crown jewel, be
rigorous):
- tests/unit/security/draw.test.mjs — EVERY listed case: 1M-draw bias battery
  over n=100, k=10, every participant frequency within ±1.5% of k/n
  (chi-square p > 0.001) [the 1M version may be split: 100k per commit run with
  the full 1M in a --nightly flag — but it MUST exist and pass before Phase 6];
  replay determinism (same seed + same ordered ids → identical winners, 3×);
  commitHash fixture stability; partial-shuffle permutation property; bounded
  rejection cap; min(n,k) edge.
- tests/unit/security/guards.test.mjs — role matrix table test (super/operator/
  support/non-admin × every admin action), flood thresholds, ownership denials.

Entry check: sha256 verified against known test vectors (e.g. empty string,
"abc") — include the vectors as fixtures.
Gates: npm test-unit green (draw suite at 100%); import-lint green.
Out of scope: tasks/drawGiveaway.js wiring (Phase 6).
```

### Task 1.7 — lib/users + lib/channels (domain logic, pure parts)

**Prereqs:** 0.3, 1.1. **Spec refs:** §6.1 (register), §8.2 step 1 (resolve), §8.10.

```
Task 1.7 — users & channels domain modules

Goal: user upsert + language + timezone helpers; channel resolution logic and
admin-rights checking decisions.

Files:
- tgcloud/lib/users/register.js — upsert spec: onConflictDoUpdate on tgId, set
  lastSeen, started=true on /start, refresh isPremium from from.is_premium,
  referral attribution rules (referred_by set once — uq_referral is the guard).
- tgcloud/lib/users/language.js — read priority: cache lang:<tgId> → users.lang
  → from.language_code fallback map (fa/en/ru, else en); write: users.lang +
  cache refresh (invalidates the fast path on switch).
- tgcloud/lib/users/timezone.js — get/set users.tzOffsetMin + kv mirror
  (config KEYS).
- tgcloud/lib/channels/resolve.js — the parseChannelRef (task 1.2) → telegram
  chat resolution DECISIONS: which API calls to make per input kind
  (getChat/getChatMember), what to store (channels + user_channels upsert
  shape), and the L10 rule: bot must be administrator with can_post_messages
  (channel) or can_send_messages (group) — otherwise the wizard re-asks
  (errorKey). The api calls themselves are injected (adapter pattern) so the
  logic is unit-testable; the adapter file wraps sdk api for Phase 2.
- tgcloud/lib/channels/adminCheck.js — pure: given a getChatMember(bot) result →
  { ok: boolean, reason } per L10 rights per chat type.
- tgcloud/lib/channels/membership.js — membership status decision (member/
  administrator/creator = met; left/kicked = unmet; bot-not-admin = unverifiable
  → re-ask) + memo key builder (subs: TTL 300s).

Unit tests: register upsert shape tests (SQL shapes via injected mock builder),
language priority chain, tz round-trip, resolve decision table (all input kinds ×
admin/not-admin × chat types), membership status table.

Entry check: adapters isolate sdk imports; decisions pure.
Gates: npm test-unit green.
Out of scope: handlers wiring (Phase 2), entry.js filters (5.1).
```

### Task 1.8 — lib/wallet: tokens.js + ledger.js + stars.js stubs

**Prereqs:** 0.3, 1.1. **Spec refs:** §8.8, §8.9, §18, QA §3 wallet row.

```
Task 1.8 — wallet: token ledger + Phase-2 Stars hooks

Goal: the token economy per feature file §4.1 TOKENS: append-only ledger,
per-friend grant math (+1; 5th friend +2 more → total 3; 10th +5 more → total 6),
daily-token rolling window, denormalized kv balance counters; Stars read-only
API + NOT_IMPLEMENTED stubs (Phase-2 isolation, spec §18).

Files:
- tgcloud/lib/wallet/ledger.js — append-only tokenLedger writer (insert-only;
  NO update/delete code paths — import-lint will enforce this in task 9.1),
  balance computation SUM(amount) per user, reconciliation predicate (drift
  detection for the nightly health sweep).
- tgcloud/lib/wallet/tokens.js — grantJoinToken, grantDailyToken (local
  calendar-day claim key daily:<gid>:<uid>:<YYYY-MM-DD> per D12, TTL 48h),
  grantReferralBonus(count) → amount per the
  math table (QA §3 wallet row is the binding case list: counts 1–4 → +1; 5th →
  +3; 10th → +6), spendToken stubs if ever needed (Phase 1: no spending).
- tgcloud/lib/wallet/stars.js — getBalance, addAuditEntry working; spend() and
  deposit() throw NOT_IMPLEMENTED (spec §18.2 — the interface is reserved, the
  money path is not built).

Unit tests: tests/unit/wallet/ledger.test.mjs — EVERY QA wallet row case
(the 1/3/6 math table EXACTLY — the "10th friend grants 1+5=6, not cumulative
misread" case is asserted explicitly), rolling-window daily predicate,
append-only shape checks, stars stub throws.

Entry check: ledger insert-only; stars interface matches §18.2 exactly.
Gates: npm test-unit green; import-lint green.
Out of scope: endpoints claiming tokens (Phase 5/8), reconciliation task (7.x).
```

### Task 1.9 — lib/giveaways: validate.js + entry.js (pure decision cores)

**Prereqs:** 0.3, 1.1, 1.6. **Spec refs:** §8.2, §8.10, QA §3 validate + entry rows.

```
Task 1.9 — giveaway validation + entry-filter decisions

Goal: the two pure decision cores of the giveaway domain.

Files:
- tgcloud/lib/giveaways/validate.js — EVERY creation/edit validation:
  ≤10 required channels; winnerCount 1..1000; joinBtnText ≤40 + non-empty;
  joinBtnStyle ∈ {green,blue,red,default}; endCondition invariants (by_count ⇒
  targetCount > 0 AND fallbackAt = createdAt + 90d (FALLBACK_DRAW_DAYS);
  by_time ⇒ endAt > scheduledAt/publish time); edit rules (no friendsOnly toggle
  while running; scheduledAt editable only while scheduled; endAt while
  running; version bump required on every edit — optimistic lock shape).
- tgcloud/lib/giveaways/entry.js — checkConditions(giveaway, user, checks) →
  ordered array of { key, met, detail } — one entry per requirement: each
  required channel (subscription), captcha (task-state-driven), premium,
  accountLevel (detail string like "Account level at least 2: yours is 0"),
  channelBoosts, countries (heuristic: undeterminable + non-empty allowlist →
  NOT met, with explaining detail), one-device (INFORMATIONAL row, spec §8.10
  + D13: key='one_device', met ALWAYS true, detail explains "one Telegram
  account = one entry" — it is a structural guarantee via uq_participant, NOT
  a live check; do NOT inject a device-check adapter for it), friendsOnly.
  The SAME array feeds the bot conditions screen AND the Mini App checklist
  (single source of truth — law in §8.10) — so it returns UI-neutral data
  only. The per-condition live-check functions are injected (adapter) so this
  file stays pure.

Unit tests: tests/unit/giveaways/validate.test.mjs and
tests/unit/entry/checkConditions.test.mjs — EVERY case in QA §3's two rows,
including boundary values, the detail-string formats, the countries-heuristic
blocked case, and the one-device informational row (met=true in EVERY fixture
combo — assert it can never be false).

Entry check: entry.js output order matches the feature file's conditions list
order (subscriptions, captcha, premium, level, boosts, countries, one-device).
Gates: npm test-unit green.
Out of scope: create.js/draw.js/edit.js/cancel.js flows (Phases 3/4/6), the
endpoints (Phase 5).
```

### Task 1.10 — Phase-1 gate run + pre-flight wiring of send.js/api adapters

**Prereqs:** 1.1–1.9. **Spec refs:** QA §3 L1 exit criteria.

```
Task 1.10 — Phase 1 gate: full L1 suite green + staging smoke

Goal: prove the foundation before any Telegram surface is built.

Steps:
1. Run the ENTIRE unit suite: npm test-unit — 100% pass; coverage ≥ 90% lines on
   lib/ pure modules (--experimental-test-coverage); zero skipped tests; the RNG
   battery fully green (use the --nightly flag only to EXTEND iterations, never
   to skip).
2. Run npm run i18n-parity and npm run import-lint — both green.
3. Fixture-inventory test: the screen-catalog registry loads with 0 screens
   (expected) — the inventory check must assert 0 so Phase 2's additions update
   the expected count via the catalog, not the test.
4. Staging smoke: npx tgcloud push (deploys schema + lib; still no handlers so
   the bot ignores updates); npx tgcloud status clean; migrate --dry-run still
   zero pending.
5. Record gate results in PROGRESS.md; commit.

Gates: all of the above green; PROGRESS.md updated; commit landed.
Out of scope: everything else. This is a pure verification task — the ONLY code
it may write is a failing-test → fix cycle inside Phase-1 modules if a gap is
found (log any fix in PROGRESS.md).
```

---

## Phase 2 — Core bot surfaces (menu, hub, profile, referrals, commands, language)

### Task 2.1 — handlers/message.js: pipeline, /start router, Main Menu screen

**Prereqs:** 1.10. **Spec refs:** §6.1 (inbound pipeline), §6.2, §7.2, feature §3; QA H-01, F-01.

```
Task 2.1 — Message handler pipeline + Main Menu

Goal: the inbound pipeline (spec §6.1) wired for real: flood guard → register →
language → route → error handling; the /start payload router; the Main Menu
screen exactly per feature file §3.

Files:
- tgcloud/handlers/message.js — the ONLY message entry point:
  1. guards.flood (flood:cmd: 60s) via the adapter; trip → localized slow-down,
     return.
  2. users.register(from) upsert (started=true only on /start).
  3. language resolution (cache fast path).
  4. Route: /start (with payload sub-router: ref_<code>, gw_<id>, addchannel,
     addgroup, plain), /menu, /giveaways, /profile, /language, /help, /admin
     (admin-gated, Phase 7 adds the console), free-text → FSM wizard dispatch
     (if a wizard is active for this user; else menu). Unknown → localized
     fallback message.
  5. Every path ends in an answer for the user; every error → generic localized
     message (never raw error text — spec §15.1 last row).
  Also create the dev-only `/q <script>` harness route (QA §2.2): active ONLY
     when config.PHASE.STAGE === 'staging' (constant compile-time check, not
     runtime env), executing scripted journey steps from drive-bot.mjs and
     returning screen-spec JSON for assertion. This route NEVER exists in the
     production push (assert in task 11.1: source scan shows the guard).
- tgcloud/lib/render/screens/mainMenu.js — the 7-row menu EXACTLY per feature
  §3: banner photo block (banner.js, startbanner.jpg — the file goes in the
  bot's accessible assets; if the platform requires a file_id, note it in
  PROGRESS.md and use config EMOJI/BANNER placeholder logic to swap in Phase 11
  where the real banner is uploaded), row1 Create a game (full width,
  highlighted, Phase-2 placeholder → answers "Coming soon"), row2 Giveaways,
  row3 Active giveaways (web_app button → /browse Mini App URL from config),
  row4 Profile | Referrals, row5 Commands, row6 News (URL) | Support (URL),
  row7 Language. Excluded buttons asserted absent: Subscription, Top chats.
  Register in the screen catalog.
- tgcloud/lib/render/screens/comingSoon.js — the Phase-2 "Create a game"
  response screen (feature §5.1: reserved button + notice).

Unit tests: screen-catalog entry for mainMenu (all 7 rows, button types,
inside/outside separation, i18n — render fixtures user × lang). FSM-free.
L2 test (add to tests/l2/definitions.mjs and run via tgr): H-01 — /start fresh
user payload → user upserted (started=1), Main Menu screen-spec returned with
banner + 7 rows exactly (assert the outside keyboard array shapes; web_app
button present with the right URL; excluded buttons absent).

Entry check: handler exists; pipeline order matches §6.1 exactly.
Gates: H-01 green on staging; npm test-unit green (menu catalog cases); PROGRESS
+ commit.
Out of scope: wizard steps (Phase 3), giveaways hub (2.2), admin console (7.2).
```

### Task 2.2 — Giveaways hub screen + callback_query router

**Prereqs:** 2.1. **Spec refs:** §6.2, §8.1, feature §4.1; QA §6 hub row.

```
Task 2.2 — Callback router + Giveaways hub

Goal: the callback_query router (the single dispatch for ALL button taps) and
the Channel-giveaways hub screen.

Files:
- tgcloud/handlers/callback_query.js — parse callback_data per grammar §6.2;
  route by area (menu, gw, wiz, lang, adm, nav) to area routers in lib/; EVERY
  path answers the callback (answerCallbackQuery in the handler, even on early
  return — hard rule, Bot API + spec §6.2); flood guard flood:cb: 10s / 20 taps
  (QA H-07);
  auth checks per route (ownership for gw actions). Unknown/malformed → safe
  no-op answer (SEC-04 fuzz targets this).
- tgcloud/lib/render/screens/giveawaysHub.js — per feature §4.1: description +
  blockquote (lifecycle explanation), inside-box Create giveaway (green) +
  My giveaways (blue), outside-box Menu (red); NO "My APIs" (asserted absent).
  Note: "Create giveaway" starts the wizard — that button lands with Phase 3's
  entry step; for THIS task it routes to a "wizard starting" screen that the
  FSM registers as step 1 (stub render from Phase 1's FSM; the real step-1
  content is task 3.1).
- tgcloud/lib/callbacks/ — the per-area router modules (menu.js, lang.js,
  nav.js, gw.js, wiz.js, adm.js) with auth decision calls into guards.js.

Unit tests: callback-grammar roundtrip cases (QA §3), hub screen catalog entry.
L2 tests: H-04-lite (tap hub → hub screen re-rendered), plus the SEC-04 fuzz
smoke (20 crafted malformed payloads → safe no-ops, no state change) — the full
100-payload fuzz is task 9.1.

Entry check: every button generated by every existing screen routes to a
registered handler or intentional no-op.
Gates: hub screen matches feature §4.1 (assert inside/outside split); grammar
tests green; commit.
Out of scope: the wizard steps' real content, gw owner actions (Phase 4).
```

### Task 2.3 — Profile, Stars, Stats, Referrals, Commands screens

**Prereqs:** 2.2. **Spec refs:** §8.9, §8.11, feature §4.3/4.4/4.5; QA F-12, F-11 screens.

```
Task 2.3 — Profile / Stars / Stats / Referrals / Commands screens

Goal: the five static-ish screens exactly per the feature file layouts.

Files (each registers in the catalog + unit fixtures):
- lib/render/screens/profile.js — breadcrumb "Main menu › Profile", PROFILE
  title, summary blockquote "Stars: <balance>" (users.starsBalance, 0 in Phase
  1), info blockquote (Stars: balance/withdrawals/what to spend on; Stats:
  giveaways and wins — extensible copy), outside rows: Stars | Stats, then Menu.
- lib/render/screens/stars.js — balance, withdrawals (informational Phase-1
  copy), history placeholder (Phase-2 hook); outside Menu.
- lib/render/screens/stats.js — giveaways count, wins count, participants
  across own giveaways (via $count queries injected as data — screens stay
  pure); outside Menu.
- lib/render/screens/referrals.js — localized placeholder copy (partners earn a
  share — TBD rates, feature §4.4), personal link t.me/<bot>?start=ref_<code>
  (referralCode from users), invited count; outside Menu (+ optional Share Link).
- lib/render/screens/commands.js — the command list (/start, /menu, /giveaways,
  /profile, /language, /help) with localized descriptions; outside Menu.
- The /profile, /help routes and menu callback wiring in the routers from 2.2.
- users.referralCode generation on register (base64url(6), unique retry loop)
  — wire into register.js's adapter path.

L2 test: F-12-lite — /profile payload → screen shows breadcrumb + Stars: 0 +
info blockquotes + the 2 outside rows (assert via screen-spec). F-14-lite —
/help lists 6 commands.

Entry check: layouts match feature §4.3–4.5 row-by-row (inside/outside button
placement per screen table).
Gates: catalog battery green for all 5 new screens × 3 languages; H-tests
green; commit.
Out of scope: referral token math (already 1.8), daily token (5.x), Mini App
(8.x).
```

### Task 2.4 — Language selector + /language + setLanguage groundwork

**Prereqs:** 2.2. **Spec refs:** §8.12, §13, feature §4.7; QA F-13, E-09.

```
Task 2.4 — Language selector (bot side)

Goal: the selector screen + the immediate in-place re-render behavior.

Files:
- lib/render/screens/languageSelector.js — multilingual header + explanation
  (readable by ANY user immediately, feature §4.7); outside rows: 🇷🇺 Русский |
  🇬🇧 English, 🇮🇷 فارسی (full width), Main menu (full width); active gets ✅;
  on switch: users.lang + cache refresh + editMessageText re-render IN PLACE —
  including the Main menu button label (feature §4.7 asserts this copy updates).
- lib/callbacks/lang.js — the switch handler: cache lang: invalidate, users.lang
  update, in-place re-render of the selector.
- Wire /language command + menu row 7.
- The Mini App mirrors via endpoints/setLanguage.js — created in Phase 8 (task
  8.3); this task only guarantees the bot side + the users table write path it
  shares.

L2 tests: F-13-lite — switch to ru payload → users.lang=ru + re-rendered screen
in ru (assert on returned screen-spec lang); switch fa → fa strings + the
selector's RTL content strings present.

Entry check: every screen in the catalog has fixtures for all 3 languages (no
English leakage when lang=fa/ru — catalog battery asserts).
Gates: F-13-lite green; i18n parity green; commit.
Out of scope: RTL Mini App (8.4), endpoint setLanguage (8.3).
```

### Task 2.5 — my_chat_member + chat_member + channel_post handlers

**Prereqs:** 2.1. **Spec refs:** §6.4; QA H-08, H-09.

```
Task 2.5 — Chat-membership handlers

Goal: the three update handlers that make channels reliable.

Files:
- tgcloud/handlers/my_chat_member.js — bot promoted/kicked: upsert channels
  (isBotAdmin), refresh user_channels for the acting admin (role from
  getChatMember); this feeds "previously connected" lists (spec §6.4).
- tgcloud/handlers/chat_member.js — join/leave in required channels →
  cache.delete(subs:<uid>:<chatId>) ONLY (never tracking via this event).
- tgcloud/handlers/channel_post.js — detect our published giveaway post being
  deleted (match publishedMessageId) → flag for the manage card / owner DM
  (edge behavior: mark in kv, surface in the daily health sweep — minimal here,
  full behavior verified in 9.x).
- After creating handlers: npx tgcloud webhook sync (allowed_updates rebuild —
  deploying new handlers can leave the webhook stale; status flags it).

L2 tests: H-08 (promote payload → isBotAdmin=1 + user_channels row), H-09
(join/leave payload → subs memo key deleted — assert via a follow-up run of a
verification task reading the memo state).

Entry check: webhook in sync after push (npx tgcloud webhook).
Gates: H-08/H-09 green; commit.
Out of scope: wizard's use of these (Phase 3 consumes them).
```

### Task 2.6 — Phase 2 gate: F-01/F-11/F-12/F-13/F-14 bot-side + regression

**Prereqs:** 2.1–2.5. **Spec refs:** QA §5.1 (relevant flows), §16 rows.

```
Task 2.6 — Phase 2 gate

Steps:
1. drive-bot.mjs: add journeys F-01 (menu walk — every entry opens the right
   screen; Create a game = coming soon; News/Support URLs resolve to config),
   F-12-lite (profile screens), F-13 (language full journey — switch RU →
   whole menu in ru incl. Main menu label; FA strings), F-14 (commands + help).
   Each journey asserts on the /q harness screen-specs + DB state.
2. Run all L2 definitions recorded so far (H-01..H-09) via tgr --record — all
   green; ledger updated.
3. Full unit suite + parity + import-lint green (no regression from Phase 2
   wiring).
4. Screenshots (manual, staging bot, from your tester account): menu, hub,
   profile, referrals, commands, language — keep for the R3 launch checklist.
5. PROGRESS.md + commit.

Gates: the four flows green on staging; zero regressions; PROGRESS updated.
Out of scope: anything else — verification task only (fix loop allowed inside
Phase-2 modules, logged).
```

---

## Phase 3 — Create Giveaway wizard (steps 1–7, draft, launch, publish)

### Task 3.1 — Wizard step 1 (channel/chat) + deep-links addchannel/addgroup

**Prereqs:** 2.6. **Spec refs:** §8.2 step 1; feature §4.1 A.1.

```
Task 3.1 — Wizard step 1: channel or chat

Goal: the first wizard step exactly per feature §4.1 A.1.

Files:
- lib/fsm/steps/wizStep1.js — render: description + inside-box buttons for the
  user's previously-connected channels/chats (user_channels via idx_uc_user,
  label like "Details MemeZone") + Cancel (red); outside-box: + Add the bot to a
  channel (deep link with addchannel payload), + Add the bot to a chat
  (addgroup); onText: forward a post / @username / link / -100 id →
  channels/resolve.js flow: getChat → getChatMember(bot) → adminCheck per L10 →
  store channels + user_channels → advance; on failure re-render with errorKey
  (not-admin, unresolvable, etc.). Bot-not-admin → treat as unverifiable and
  re-ask (L10).
- The /start addchannel|addgroup re-entry path in the message handler: on
  return, if a wizard is active at step 1, re-render the step with the refreshed
  channel list (my_chat_member from 2.5 updates isBotAdmin — this is what makes
  the flow feel instant).
- Register the step in the FSM registry + the screen catalog (fixture: user
  with 0/1/3 connected channels × languages).

Unit tests: step-1 reducer transitions (select existing, resolve success,
resolve fail, cancel), resolve-decision table (all input kinds), catalog entry.
L2: H-10-style payload — message with forwarded channel post at step 1 →
channels + user_channels rows created; wizard state advanced (kv fsm: read back).

Entry check: Cancel cancels cleanly (FSM state deleted, hub screen restored).
Gates: unit + L2 green; commit.
Out of scope: step 2+ (next tasks).
```

### Task 3.2 — Wizard step 2 (subscriptions ≤10)

**Prereqs:** 3.1. **Spec refs:** §8.2 step 2; feature §4.1 A.2.

```
Task 3.2 — Wizard step 2: required subscriptions

Goal: step 2 per feature file: pre-populated with step 1's channel; add up to
10 via the same resolve path; inside-box Remove «name» (red, per channel), Next
(green), No required channels (default); outside ← Back (pops with data).
NOTE — the feature file's sentence "If the creator is admin in added channels,
the post can also publish there" is DEFERRED by decision D11 (spec §20):
Phase 1 publishes to the single run channel ONLY. Do NOT build any
cross-posting UI, schema, or publish logic in this task — required subs are
entry filters, nothing more.

Files:
- lib/fsm/steps/wizStep2.js — render from FSM data.subs[]; onCallback remove/
  next/skip; onText resolve+append (validate.js: ≤10, duplicates rejected via
  uq against the in-draft list + channels table). Back → step 1 with data
  intact (FSM reducer property already unit-tested in 1.5; wire the real
  render).
- Catalog fixtures: 0/1/5/10 subs, and 11-attempt rejection.

Unit tests: transitions incl. remove-one, reach-limit errorKey, back-pop,
pre-population from step 1 data.
L2: wizard driver payloads for add/remove/next via the /q harness.

Entry check: "No required channels" advances with subs = [step1 channel only or
empty per feature intent — step-1 channel is where it RUNS; required subs are
ADDITIONAL; make the data model reflect run-channel vs required-subs distinctly
(catalog + draft JSON shape documented in PROGRESS.md)].
Gates: unit + L2 green; validate suite extended (≤10 case) still green; commit.
Out of scope: step 3.
```

### Task 3.3 — Wizard step 3 (post intake) + drafts spill

**Prereqs:** 3.2. **Spec refs:** §8.2 step 3; feature §4.1 A.3; QA H-10, L8.

```
Task 3.3 — Wizard step 3: the giveaway post

Goal: the user sends the ready post (text and/or photo/video/GIF with caption);
store { text, entities (VERBATIM), media { file_id, file_unique_id, type } };
outside ← Back. Big payloads spill to the drafts table (L8; the FSM reducer's
spill decision from 1.5 now wired to the real drafts table).

Files:
- lib/fsm/steps/wizStep3.js — onText/onMedia intake: media caps per L11
  (50MB upload / 20MB getFile — validate at intake via file.size when present;
  post text ≤4096); entities preserved raw (no re-parsing — SEC-07 depends on
  verbatim round-trip); caption for media; Back pops.
- FSM store wiring: spill path writes drafts row (uq_draft_user), kv keeps the
  pointer (draft:<tgId>) + small state.

Unit tests: intake shapes (text-only, photo+caption, video, GIF), caps
rejection errorKeys, verbatim-entities deep-equal fixtures, spill decision at
the ~50KB boundary.
L2: H-10 EXACT — photo+caption payload → drafts row created with post_media
{file_id, file_unique_id, type} + text + entities preserved verbatim (deep-equal
assertion on read-back).

Entry check: a text-only post and a media post both advance to step 4.
Gates: H-10 green; unit suite green; commit.
Out of scope: steps 4+ (next tasks); any spill logic beyond the drafts table path.
```

### Task 3.4 — Wizard steps 4–5 (winners, start time + timezone sub-dialog)

**Prereqs:** 3.3. **Spec refs:** §8.2 steps 4–5; feature §4.1 A.4–A.5.

```
Task 3.4 — Winners + start time (+ timezone capture)

Goal: step 4 (winners) and step 5 (start) with the timezone sub-dialog.

Files:
- lib/fsm/steps/wizStep4.js — inside-box rows [1,3,5,10],[20,30,50]; typed
  number via parseWinnerCount (1..1000, rejects 0/1001/2.5/-3/abc); outside ← Back.
- lib/fsm/steps/wizStep5.js — inside-box Right away (green) | Schedule (blue);
  outside ← Back. Schedule without a saved tzOffsetMin → timezone sub-dialog
  FIRST: "What time is it for you right now? Send it like this: 14:30";
  onText → tzOffsetFromClockAnswer (1.2) → users.tzOffsetMin + kv tz: mirror →
  never asked again; then a local date/time prompt parsed via
  parseDateTimePhrase with the user's offset → scheduledAt in UTC seconds.
- Catalog fixtures for all four screens × languages.

Unit tests: step transitions, preset callbacks, tz-dialog trigger rule (no tz →
dialog; tz saved → straight to time prompt), parse failures keep the step.
L2: /q harness journeys: winners=10 tap; schedule → tz dialog → "14:30" →
tomorrow 18:00 → scheduledAt within expected bounds (clock-mocked via journey
fixture date).

Entry check: /start flows that need scheduling record UTC seconds (never
milliseconds) — assert on the stored value shape.
Gates: unit + L2 green; commit.
Out of scope: step 6 (next task); any publishing.
```

### Task 3.5 — Wizard step 6 (join button text + colour)

**Prereqs:** 3.4. **Spec refs:** §8.2 step 6; feature §4.1 A.6.

```
Task 3.5 — Join button text & colour

Goal: 6a text (presets Join | Claim, Gimme | Get it, Claim the gift | Take
part + Custom text full-width; ≤40 chars) and 6b colour (Green/Blue/Red/Default
inside-box) per feature file; the under-post button is a deep link to the BOT
(start=gw_<id>), never the web app (feature §4.1 C).

Files:
- lib/fsm/steps/wizStep6a.js, wizStep6b.js — renders per feature; onCallback
  presets; custom text via parseJoinButtonText.
- lib/render/postButton.js — builds the under-post Join button (URL button,
  t.me/<bot>?start=gw_<id>) with the chosen style — shared by publishGiveaway
  and the See-the-post preview.

Unit tests: preset callbacks, custom-text ≤40 rule, colour enum map to styles
(green→success, blue→primary, red→danger, default→omitted), the deep-link
format. Catalog entries.
L2: /q journey: pick "Claim" + green → draft data updated; preview screen
shows the styled button.

Gates: unit + L2 green; commit.
Out of scope: step 7; publish/preview beyond the shared postButton builder.
```

### Task 3.6 — Wizard step 7 (results) + draft review screen + toggles

**Prereqs:** 3.5. **Spec refs:** §8.2 step 7 + draft review; feature §4.1 A.7 + Draft Review section.

```
Task 3.6 — Results step + draft review screen

Goal: step 7 (by time / by count + presets + date phrases + fallback rule) and
the full Draft Review screen with its four tables, collapsibles, toggles, and
the filters editor.

Files:
- lib/fsm/steps/wizStep7.js — inside-box By time (blue) | By participant count
  (blue); 7a presets 100/500/1000/5000 or typed (targetCount; fallbackAt =
  created + 90d — validate.js enforces); 7b presets In 1/3/7 days + free text
  (tz prompt if needed — reuse 3.4's sub-dialog); 7c Results in channel:
  Separate post (default) | Reply to post | Edit original post
  (`resultsInChannel`); outside ← Back.
- lib/render/screens/draftReview.js — "Giveaway #<id> · draft" with:
  POST table (Channel, Post length summary, Media type, Button text+colour),
  RESULTS table (Winners, Start time, Results trigger, Results in channel),
  ENTRY FILTERS table + collapsible Off (N) (active: Subscription, Captcha
  on/off; optional off-filters: Premium only, Profile filters, Account level,
  Channel boosts, Countries — NO NFT, NO Gift link, NO Results video — asserted
  absent in fixtures), TOKENS table (Per friend +1/+2/+5 rows, Daily token,
  Friends only).
  Inside-box: See the post (live preview), Launch giveaway (green), Post and
  button | Entry filters, Time | Results, Daily token: on/off (green/red),
  Friends only: on/off. Outside: Delete draft (red) | Menu.
- lib/fsm/steps/filtersEditor.js — the entry-filters editor sub-flow (defaults
  per feature; each optional filter toggles; Off (N) count live).
- lib/render/screens/seePostPreview.js — renders the stored post exactly as it
  will appear (blocks from stored text/entities/media) + the styled under-post
  button (3.5) — used by review AND "See the post".
- Draft persistence: on completing step 7, create the giveaways row (status
  draft) + giveawayChannels rows, link drafts.giveawayId; Delete draft button →
  cascade delete children in the right order (M-05's delete-order case) + FSM
  cleanup.
- Toggle callbacks: Daily token / Friends only flip draft fields and re-render
  in place.

Unit tests: step-7 transitions (all presets, typed, tz path, fallback rule),
review screen catalog entry (all four tables, absence of forbidden fields,
toggle states × languages), filters editor transitions, delete-order unit test.
L2: H-04 — tap gw:launch:<id> on a draft → confirmation prompt screen (exact
copy pattern: "Launch giveaway #<id> now? The post goes out in «Channel» right
away / at <scheduled time>." — localized) and giveaway STILL draft after the
prompt (the confirm is task 3.7).

Gates: H-04 green; catalog battery extended and green; commit.
Out of scope: the launch confirmation and publish (3.7).
```

### Task 3.7 — Launch flow: confirm, publishGiveaway task, posted notification

**Prereqs:** 3.6, 2.5. **Spec refs:** §8.2 Launch + publishGiveaway; QA H-05, K-01, K-02, K-12.

```
Task 3.7 — Launch + publishGiveaway + participant-count updater

Goal: the launch confirmation (Yes, launch green | No), the publish task, and
the live counter task — all idempotent per L2.

Files:
- lib/callbacks/gw.js (launch part) — on Yes: guarded transitions
  (draft→running when immediate via publish task; draft→scheduled when future),
  enqueue publishGiveaway (immediate) / rely on sweep (scheduled — NEVER
  enqueue a >24h task, L1), enqueue updateParticipantCount; on No → back to
  review.
- tgcloud/tasks/publishGiveaway.js — idempotent publish: kv.add(sent:publish:
  <id>) claim FIRST (L2); sendRichMessage to the channel (stored post blocks +
  under-post Join deep-link button styled); save publishedMessageId +
  publishedAt; guarded UPDATE status→running; owner DM "Giveaway #<id> is
  posted in «Channel»." with outside Open post (URL to the channel post). All
  sends via send.js wrappers (429 → same-cursor re-enqueue per §15.1; 403
  bot-not-admin → owner DM "re-add to continue" path per §15.1 row 5 — set the
  kv flag the daily sweep reads).
- tgcloud/tasks/updateParticipantCount.js — debounce design: 60s window (kv
  cnt:post:<gid>), reads participantsCount, edits the channel post button text
  in place (append live count per feature file "live-updates participant
  count"); self-schedules via sweep or re-enqueue within the 24h horizon —
  never a timer (L1).
- Manage card skeleton (lib/render/screens/manageCard.js) — the GIVEAWAY #<id>
  card: summary table (Status, Channel, Participants <count> · tokens: <total>,
  Winners, Results trigger), collapsible All settings, inside-box Edit | Link
  trackers, Draw the results now, Cancel giveaway (red) — buttons route: Edit →
  Phase 4 task; Draw/Cancel → Phase 4; Link trackers → Phase 4; for now they
  render with a "Phase 4" no-op answer, recorded as a flagged item in
  PROGRESS.md (never as a code comment or skipped test) and their unit tests
  assert the button presence only.

Unit tests: publish payload shapes (blocks from stored entities verbatim),
button deep-link format, idempotency claim key derivation, debounce predicate.
L2: H-05 (confirm → status running + publish enqueued + notification shape),
K-01 (post content equals stored post — entities preserved; publishedMessageId
saved; owner DM once), K-02 (re-run publish → NO duplicate channel post),
K-12 (debounce: 50 joins in a burst → ≤1 button edit per 60s window; final count
correct).

Entry check: scheduled launches do NOT enqueue publish tasks (sweep will pick
them — verify via npx tgcloud tasks that no far-future task exists).
Gates: H-05, K-01, K-02, K-12 green on staging; commit.
Out of scope: draw / cancel / link-tracker actions on the manage card (4.2-4.4 wire them).
```

### Task 3.8 — Schedules: sweepDueGiveaways + sweepStaleWizards + orphanSweep + schedules block

**Prereqs:** 3.7. **Spec refs:** §9.4, §6.3 (draft expiry), §5.2 (orphan sweep), QA K-09, K-10, K-11, M-07.

```
Task 3.8 — The cron sweeps (schedules block goes live)

Goal: the three thin scanner tasks and the tgcloud.jsonc schedules that run
them — the entire "later than 24h" machinery (L1/L4).

Files:
- tgcloud/tasks/sweepDueGiveaways.js — 4 indexed scans ONLY (§9.4):
  scheduled & scheduledAt<=now → enqueue publishGiveaway; running & endAt<=now →
  enqueue drawGiveaway (Phase 6 registers the task file — until then the
  enqueue target must exist, so create a placeholder drawGiveaway task that
  no-ops and is replaced in 6.1 — flag it); running & fallbackAt<=now → enqueue
  drawGiveaway; verifying & drawRetryAt <= now-600 → enqueue drawGiveaway (the
  crash-retry scan — spec §9.1 grace clause; WITHOUT it a crashed draw freezes
  in verifying forever). Enqueue q:<task> counters (spec §17). NEVER heavy work
  in the sweep (L4: elapsed < 5s budget).
- tgcloud/tasks/sweepStaleWizards.js — expire FSM states older than 24h +
  linked drafts rows (cascade order per M-05).
- tgcloud/tasks/orphanSweep.js — LEFT JOIN … WHERE parent IS NULL scans per
  §5.2; report rows to kv for the admin overview; delete orphans in the right
  child-first order.
- tgcloud.jsonc — schedules: sweep-due every minute ("* * * * *"),
  sweep-wizards hourly ("0 * * * *"), orphan-sweep nightly ("0 3 * * *" —
  alongside the health sweep slot), + the 03:00 health sweep reserved for task
  7.4. Remember: the block is the FULL set on each push.
- Push + verify: npx tgcloud tasks shows all schedules with next-run times.

Unit tests: sweep predicate tables (due/not-due boundaries, the 4 scan types —
incl. the verifying/drawRetryAt grace boundary at exactly now-600), expiry
predicates.
L2: K-09 (four fixtures — scheduled-due, running-endAt-due, fallback-due,
stuck-verifying with stale drawRetryAt → exactly 4 enqueues via q: counters;
sweep elapsed <5s), K-09b (boundary: verifying claim older than the 600s
grace → enqueued; fresh claim → NOT enqueued), K-10 (25h-old FSM
dropped; fresh untouched), K-11 (planted orphans → removed + kv report rows).

Entry check: schedules deployed and visible in npx tgcloud tasks; webhook in
sync.
Gates: K-09/K-09b/K-10/K-11 green; M-07-lite (schedules deployed with the push);
commit.
Out of scope: the real draw (6.1 replaces the placeholder no-op task).
```

---

## Phase 4 — Owner management (My Giveaways, manage card, edit, cancel)

### Task 4.1 — My Giveaways list (pagination + status indicators)

**Prereqs:** 3.8. **Spec refs:** §8.3, feature §4.1 B; QA F-05 list part, R3.

```
Task 4.1 — My Giveaways list

Goal: the owner's list screen per feature §4.1 B: header "My giveaways",
inside-box full-width buttons per giveaway `<status indicator> #<id> ·
<Channel> · <N> participants` (🟢 running, 🕓 scheduled, 📝 draft, 🏁 finished,
⛔ cancelled), paginated 5/page via nav:page:<n> (R3), outside ← Back. Tap →
Active Giveaway View (manage card, 3.7) or Draft screen (3.6) by status.

Files:
- lib/render/screens/myGiveaways.js + listMyGiveaways data query (ownerId +
  status index — idx_gw_owner; page math pure).
- lib/callbacks/nav.js — page turn handler (edit in place, R2).
- Wiring in lib/callbacks/gw.js (open-by-id with status dispatch).

Unit tests: catalog entry (indicators per status, 5/page math, empty state ×
languages), page-boundary math.
L2: /q journey — user with 7 giveaways across statuses → page 1 shows 5 with
correct indicators; nav:page:2 shows 2; tap → correct screen per status.

Gates: unit + L2 green; commit.
Out of scope: manage-card actions (4.2).
```

### Task 4.2 — Manage card completion: Edit view, Link trackers, All settings

**Prereqs:** 4.1. **Spec refs:** §8.4, §8.5, feature §4.1 Active view + Edit view; QA F-05, F-06.

```
Task 4.2 — Manage card + Edit view + Link trackers

Goal: complete the manage card's actions (draft skeleton was 3.7):
- All settings collapsible expands the four tables + Participants · tokens line
  inline (feature §4.1 B).
- Edit → the Edit view screen: blockquote copy EXACT per feature file ("The
  text, picture and button change right in the channel. New conditions apply
  to people who join after the edit, and to the winners check."), the four
  tables (incl. live Participants count), inside-box: Post and button | Entry
  filters, Time | Results, Daily token: on/off (green/red); NO Friends-only
  toggle once running (asserted absent); outside ← Back.
- Edit sub-flows via lib/giveaways/edit.js: optimistic-lock flow (read version,
  validate, UPDATE ... WHERE id AND version; rowsAffected=0 → re-read +
  re-render); Post and button → re-post in place via editMessageText to the
  channel (text/picture/button change RIGHT in the channel per feature file);
  Time → scheduledAt (only while scheduled) or endAt (while running); Results →
  endCondition/endAt/targetCount and resultsInChannel (validate.js rules from 1.9); Daily token
  toggle. Entry filters → the filters editor (reuse 3.6's, applied to a running
  giveaway with the version guard).
- Link trackers → referral-stats screen for this giveaway: participants
  arriving via referral links, counts per source (participants joined
  referrals on referredBy — data shape from §8.4).

Unit tests: edit.js optimistic-lock unit cases (version bump, conflict, double-
tap absorption), edit-rule validation (no friendsOnly while running; scheduledAt
only while scheduled), catalog entries for the Edit view + Link trackers
screens.
L2/L3: F-06 core — edit button text/colour on a running giveaway → channel post
updates IN PLACE (assert via read-back of editMessageText payload); blockquote
copy match; H-06 — NON-OWNER tap gw:cancel/gw:edit on someone else's giveaway →
"not your giveaway" screen, giveaway unchanged, no audit row.

Entry check: every Edit sub-flow validates via validate.js before the guarded
UPDATE (spec §8.5 order: read → validate → guarded write → re-render).
Gates: unit + H-06 + F-06-core green; commit.
Out of scope: the cancel flow (4.3) and kick recovery (4.4).
```

### Task 4.3 — Cancel giveaway flow

**Prereqs:** 4.2. **Spec refs:** §8.7, feature §4.1 Active view; QA §7.1 cancel row, F-10.

```
Task 4.3 — Cancel giveaway

Goal: owner cancel with confirm; idempotent via status-guarded UPDATE (WHERE
status IN ('scheduled','running')) — double-tap safe (§7.1 row).

Files:
- lib/giveaways/cancel.js — the guarded flip + channel post edit (append
  "cancelled" notice — editMessageText on publishedMessageId; 400
  message-deleted → skip gracefully) + enqueue notify-participants batch
  (paced via the Phase 7 broadcast worker — for NOW a direct paced batch task
  tgcloud/tasks/notifyParticipants.js that self-chains 25/run; Phase 7
  migrates it onto the shared worker — flag in PROGRESS.md).
- lib/callbacks/gw.js cancel route + confirm screen (inside Yes (green) | No).

Unit tests: cancel predicate (already-cancelled → no-op, second tap → no-op),
post-edit fallback shapes, notify payload shape.
L2: §7.1 cancel row — fire the cancel callback twice concurrently → exactly one
cancel notice, one post edit; F-10 core — status cancelled, post edited with
notice, participants notified (paced), card shows cancelled.

Gates: §7.1 cancel + edit rows green; unit green; commit.
Out of scope: the kick-recovery ladder (4.4); admin force-cancel (7.2).
```

### Task 4.4 — Bot-kicked-from-channel resilience (owner DM ladder)

**Prereqs:** 4.3. **Spec refs:** §15.1 row 5, §8.7; QA F-17.

```
Task 4.4 — Kicked-from-channel recovery ladder

Goal: when the bot loses admin mid-run (publish/edit/cancel fails with 403
bot-not-admin): owner DM "re-add to continue", kv flag with daily retry via the
sweep, max 7 days unattended → auto-cancel with notice (spec §15.1).

Files:
- lib/giveaways/kickRecovery.js — flag set/read (kv), retry predicate (daily,
  7-day ladder), auto-cancel decision.
- Wire into: publishGiveaway + edit + cancel failure paths (3.7/4.2/4.3) and
  sweepDueGiveaways (daily retry scan — stays thin: only enqueues a recovery
  task per flagged giveaway).
- tgcloud/tasks/kickRecovery.js — the per-giveaway recovery attempt (DM owner
  or auto-cancel at day 7 — idempotent via kv claims).

Unit tests: ladder predicate table (day 1..7, owner-fixed paths, timeout).
L2/L3: F-17 — kick the bot from the channel mid-run on staging (real kick via
the staging channel), verify owner DM + re-add → publish/edit resumes; plant
fallbackAt to force day-7 → auto-cancel with notice.

Gates: F-17 green; commit.
Out of scope: the admin console (7.2).
```

### Task 4.5 — Phase 4 gate: F-05/F-06/F-10/F-17 + §7.1 rows + regression

**Prereqs:** 4.1–4.4. **Spec refs:** QA §5.1, §7.1.

```
Task 4.5 — Phase 4 gate

Steps:
1. Full drive-bot journeys: F-05 (list → manage card → All settings inline →
   Link trackers), F-06 (full edit journey incl. in-place channel update), F-10
   (full cancel journey), F-17 (kick/re-add ladder).
2. §7.1 edit + cancel rows re-run (double-fire idempotency) — green.
3. Regression: unit suite + parity + import-lint + all recorded L2 (H-*, K-01/
   02/09/10/11/12) green.
4. Screenshots: my giveaways, manage card (collapsed + All settings open),
   edit view, link trackers, cancel confirm — for the R3 set.
5. PROGRESS.md + commit.

Gates: all four flows + idempotency rows green; no regressions.
Out of scope: participant-side flows (Phase 5).
```

---

## Phase 5 — Participant entry (bot conditions screen + join endpoints)

### Task 5.1 — Entry flow: conditions screen + Check again

**Prereqs:** 4.5. **Spec refs:** §8.6, feature §4.1 C; QA H-02, F-04 bot part.

```
Task 5.1 — Participant conditions screen

Goal: /start gw_<id> → the conditions screen per feature §4.1 C: title
`🎟 Giveaway #<id> in «<Channel>»`, blockquote ("Meet the conditions below and
tap «Join». The bot checks everything and gives you a token."), conditions
list from checkConditions (1.9) with ❌/✅ + details ("Account level at least 2:
yours is 0"), `One device, one entry` ALWAYS present as an INFORMATIONAL line
(always ✅ — structural guarantee, spec §8.10/D13; never a live check);
outside-box buttons: one `Subscribe to «<Channel>»` per unmet channel (URL),
`Join` (highlighted, web_app button whose URL is the Join Mini App with query
`?gw=<id>` — the ONLY entry to the web flow; do **not** rely on start_param for
web_app launches), `Check again` (re-verify + edit in
place), `Open post`.

Files:
- lib/render/screens/conditions.js (catalog fixtures: every filter combo ×
  met/unmet × languages).
- lib/giveaways/entryService.js — orchestrates checkConditions with the LIVE
  adapters: subscriptions via getChatMember + subs: memo (300s, L9-L10),
  premium from users.isPremium, boosts via getUserChatBoosts, captcha from
  task state (kv), countries heuristic. NOTE: there is NO device adapter —
  the one-device line comes from entry.js as a static informational row
  (§8.10/D13).
- /start gw_<id> route in the message handler + the nav callback for Check
  again (editMessageText re-render; memo INVALIDATED on Check again so the
  user's fresh subscription is seen — spec §8.6).

Unit tests: entryService decision table (adapters mocked), catalog battery
(conditions order per feature file, one-device line ALWAYS, details formats).
L2: H-02 EXACT — running giveaway fixture with 2 required channels + captcha →
screen with title pattern, blockquote, ❌/✅ lines, one Subscribe button per
unmet channel, Join w/ web_app, Check again, Open post.

Entry check: the Join under-post deep-link (3.5) and this screen agree on the
giveaway id format (start=gw_<id>).
Gates: H-02 green; catalog green; commit.
Out of scope: the endpoints (5.2) and any Mini App UI (Phase 8).
```

### Task 5.2 — Endpoints: getGiveaway, verifyTask, joinGiveaway (core)

**Prereqs:** 5.1. **Spec refs:** §12.2, §12.3; QA E-01..E-07.

```
Task 5.2 — The join endpoints

Goal: the Mini App backend endpoints (the Mini App itself is Phase 8; these are
testable now via tgcloud run with crafted initData):

Files:
- tgcloud/endpoints/getGiveaway.js — details + conditions + task-checklist
  state; owner info sanitized (no owner tgId leaks — E-01).
- tgcloud/endpoints/verifyTask.js — per-task verify: captcha (arithmetic/
  custom-emoji challenge per D10, server-verified, ≤5 attempts then 10-min
  cooldown — kv attempt counter), subscriptions (getChatMember + memo refresh
  on demand), boosts. Idempotent done re-runs.
- tgcloud/endpoints/joinGiveaway.js — THE idempotency-critical endpoint
  (spec §12.3): checks status='running', all conditions met (SERVER re-verifies
  — client checks are UX only), friendsOnly rule, then: participant insert
  (uq_participant absorbs the race, onConflictDoNothing → ALREADY_JOINED —
  this unique constraint IS the one-device-one-entry guarantee, §8.10/D13),
  participantsCount kv.incr + denorm counter, first token ledger append +
  balance incr, ADVISORY fingerprint record (kv.add dev:<uid>:<fp> with
  fp=sha256(initData.platform+tgw_version), stored for admin review ONLY —
  must NEVER block the join), lock:join claim released,
  updateParticipantCount debounce trigger, and if endCondition=by_count and
  target reached → enqueue drawGiveaway (trigger path 2 of §9.1).
- tgcloud/endpoints/getMyStatus.js — token balance, invite link, daily-claim
  state (for the after-join panel).
- tgcloud/endpoints/claimDailyToken.js — kv.add
  daily:<gid>:<uid>:<YYYY-MM-DD-local> claim (user-local calendar day per D12:
  date computed from users.tzOffsetMin; TTL 48h) → +1 ledger append;
  idempotent per day.
- ALL endpoints: throw EndpointError(code) for user-facing failures
  (NOT_ELIGIBLE w/ failing condition key + reason, ALREADY_JOINED,
  GIVEAWAY_ENDED, CAPTCHA_LOCKED) — codes per §12.3; authorization enforced
  (L14: verification ≠ permission); every db call awaited; no input.user
  identity reads (identity from ctx.initData only — SEC-02).

Unit tests: none of these are pure — their decision cores (entryService,
tokens, ledger) were unit-tested in Phase 1; here add L2 cases.
L2 (tgr, initData via --ctx per the Serverless guide): E-01 (getGiveaway happy
+ sanitized), E-02 (joinGiveaway happy + run-twice → ALREADY_JOINED, no double
row/counter/token), E-03 (mid-draw status=verifying → GIVEAWAY_ENDED), E-04
(unmet condition → NOT_ELIGIBLE with key+reason), E-05 (captcha wrong ×5 →
CAPTCHA_LOCKED + cooldown persisted), E-06 (subscription verify → memo appears,
task done; re-run idempotent), E-07 (daily token: first +1, repeat no-op —
same local-date key; next local day +1 — new date in the key per D12).

Entry check: every endpoint's error taxonomy uses §12.3 codes only; nothing
leaks internals (W-06 depends on this).
Gates: E-01..E-07 ALL green on staging; commit.
Out of scope: listActiveGiveaways / setLanguage endpoints (8.3); any frontend.
```

### Task 5.3 — After-join: tokens panel, invite link, daily token; referral attribution end-to-end

**Prereqs:** 5.2. **Spec refs:** §8.8, §12.2 step 4; QA H-03, F-11.

```
Task 5.3 — Tokens + referrals wiring (user-facing paths)

Goal: connect the Phase-1 token/ledger math to real user journeys.

Files:
- /start ref_<code> attribution in the message handler: kv.add reft:<tgId>
  (once-ever) → referrals insert (uq_referral) → users.referredBy → per-friend
  bonus via wallet/tokens.js (1/3/6 math) → paced DM to referrer (deduped).
- getMyStatus + claimDailyToken finalization (5.2 created them; here wire the
  after-join panel data the Mini App needs: balance, personal invite link with
  ref_<code>, daily-claim state).
- Daily-token claim also fires when the user visits the bot after joining
  (message-handler hook: user has participations → local calendar-day check
  per D12).

Unit tests: attribution once-ever predicate (already in guards — wire),
bonus-math integration fixtures.
L2: H-03 EXACT — /start ref_<code> → referrals row created once; second
identical run → NO new row, NO extra token (kv reft: claim), tokenLedger has
exactly the per-friend entry for the referrer. F-11-lite — B starts via A's
link → A count +1 + token per rules; Friends-only giveaway: C (no referrer)
blocked with localized message, B allowed.

Entry check: referral codes are the ones generated at register (2.3), the link
format matches the referrals screen.
Gates: H-03 + F-11-lite green; commit.
Out of scope: the Mini App after-join panel UI (8.2 consumes getMyStatus).
```

### Task 5.4 — Phase 5 gate: F-04 bot-side + §7.1 join row + regression

**Prereqs:** 5.1–5.3. **Spec refs:** QA F-04, §7.1.

```
Task 5.4 — Phase 5 gate

Steps:
1. drive-bot F-04 (bot side): from a channel post Join → conditions screen
   (❌) → Subscribe buttons → Check again flips ✅ → Join opens the Mini App
   (assert the web_app payload — the in-app journey completes in Phase 8).
2. §7.1 join row: joinGiveaway ×2 concurrent → 1 participant row, count +1, 1
   first-token ledger row (tgr parallel invocations).
3. Regression: unit + parity + import-lint + L2 ledger (H-*, E-*, K-01/02/09/
   10/11/12) green.
4. PROGRESS.md + commit.

Gates: F-04 bot-side + §7.1 join green; no regressions.
Out of scope: the in-Mini-App journey leg (Phase 8 completes F-04).
```

---

## Phase 6 — Draw system (fairness, verification, results)

### Task 6.1 — tasks/drawGiveaway.js (the draw)

**Prereqs:** 5.4. **Spec refs:** §9.1–§9.3; QA K-03, K-04, K-05, §7.2.

```
Task 6.1 — The draw task

Goal: replace 3.8's placeholder with the real draw — the most
correctness-critical task in the product.

Files:
- tgcloud/tasks/drawGiveaway.js — EXACTLY the §9.2 algorithm (steps in this
  order — the order IS the correctness):
  1. cache.add lock:draw:<gid> (ttl 300s) — false → silent return.
  2. STEP 0 crash cleanup (§9.1): DELETE FROM winners WHERE giveawayId=<gid>
     AND verified=0 — deletes nothing on a first run; on a retry it removes
     the crashed attempt's partial rows. MUST run BEFORE the claim UPDATE.
  3. Retry-capable guarded claim UPDATE (§9.1 — copy the WHERE clause from the
     spec VERBATIM): SET status='verifying', drawRetryAt=<now> WHERE id=<gid>
     AND (status IN ('running','scheduled') OR (status='verifying' AND
     COALESCE(drawRetryAt,0) < now-600)) — rowsAffected=0 → silent return.
     The second OR-branch is the recovery door: a crashed draw left the
     giveaway in verifying, and ONLY this branch lets the retry back in.
     A plain WHERE status IN ('running','scheduled') here would freeze every
     crashed giveaway in verifying forever — do not "simplify" it.
  4. n = $count(participants); k = min(n, winnerCount).
  5. seed = secureSeed(); commitHash = sha256(seed ‖ giveawayId ‖ n); store
     drawState { phase:'committed', seed, commitHash, n, startedAt } BEFORE the
     reveal (the write barrier — §9.3: joins after the claim are rejected).
  6. Page participant ids via idx_part_gw (id ASC, cursor, DRAW_PAGE_SIZE 5000).
  7. fisherYatesSample(ids, k, seed) — partial shuffle (1.6).
  8. Insert winners rows (rank 1..k) — phase 'revealed'; full drawState stored
     (seed + commitHash + ids-hash).
  9. Enqueue verifyWinners.
- Trigger paths wired: sweep (3.8 — now targets the real task, including the
  verifying/drawRetryAt crash-retry scan), target-count (5.2), manual Draw-now
  (6.3), fallback (sweep).

Unit tests: the pure parts are 1.6's battery; add integration-shape tests for
the task's step ORDER (claims before effects) as a decision-table test with
injected adapters.

L2: K-03 (10k seeded participants, k=10 → 10 winners, ranks 1..10, drawState
committed→revealed; replay check via a verification run re-computing winners
from the published seed → identical set AND order), K-04 (double-trigger:
enqueue twice, run both → exactly one winner set; second run silent), K-05
(n=3, k=1000 → 3 winners; "fewer participants than winners" note flag set for
the results screen), K-04b CRASH-RETRY (plant status='verifying' + unverified
winners rows + stale drawRetryAt → run task → step 0 deletes the unverified
rows, grace clause re-claims, fresh winner set, exactly one results enqueue;
run twice more → still one set — the §7.2 freeze assertion depends on this).

Entry check: NO Math.random anywhere in the draw path (grep gate; import-lint
extends in 9.1); the claim UPDATE's WHERE clause matches spec §9.1 verbatim
(the OR-branch with the drawRetryAt grace MUST be present — grep for
"drawRetryAt" in the task file).
Gates: K-03/K-04/K-04b/K-05 green; §7.2 order-stability case green (page-cursor seam
test); commit.
Out of scope: the verification chain (6.2) and results publishing (6.3).
```

### Task 6.2 — tasks/verifyWinners.js (re-check + redraw + finalize)

**Prereqs:** 6.1. **Spec refs:** §9.5, §8.10; QA K-06.

```
Task 6.2 — Winner verification chain

Goal: post-draw eligibility re-check per §9.5: re-run checkConditions for every
provisional winner against CURRENT filters (feature file: conditions apply "to
the winners check"); batched 25/task-run via self-enqueue with cursor (L3);
disqualified → removedReason + same-seed continuation redraw for the shortfall
(reproducible — noted in the results message); done → status='finished' via
guarded UPDATE (WHERE status='verifying') + enqueue results publishing +
winner DMs (paced). Finalization idempotent per §9.5: uq_winner absorbs
re-inserts; sent:results:<gid> claim prevents double publish; a retry after
finished → the §9.1 claim UPDATE matches nothing → silent return.

Files:
- tgcloud/tasks/verifyWinners.js — batch 25, cursor, same-seed continuation via
  security/draw.js replay API; q: counters per §17.
- lib/giveaways/redraw.js — the shortfall continuation decision (pure).

Unit tests: redraw continuation math (draw k, remove m, next m from the
continuation — replay-deterministic), batch/cursor predicate.
L2: K-06 EXACT — 1000 winners → completes in 40 self-chained runs (batch 25);
2 planted ineligibilities (kicked mid-giveaway) → removed with reasons +
exactly 2 replacements (same-seed continuation); results message notes
"redrawn for 2 removed".

Gates: K-06 green; commit.
Out of scope: results message content (6.3).
```

### Task 6.3 — Results publication + winner/owner DMs

**Prereqs:** 6.2. **Spec refs:** §9.7, §8.7 finish; QA F-07/F-08 assertions, §7.2 replay/audit.

```
Task 6.3 — Results publishing

Goal: the results rich message per §9.7, published according to
`resultsInChannel` (`separate_post` new channel post / `reply_to_post` reply
to the giveaway post / `edit_original` editMessageText rich_message on the
original post). Content: winners table
(rank + mention links — tg://user?id= for privacy-preserving mentions;
@username where public), the draw fingerprint (commitHash + revealed seed —
MANDATORY presence), participant count, collapsed All settings block, the
"fewer participants than winners" and "redrawn for N" notes when applicable;
owner DM with the full results table; winner DMs paced 25/run via the
self-chaining batch worker (notifyParticipants from 4.3 reused for winners).

Files:
- lib/render/screens/resultsPost.js + resultsOwnerCard.js (catalog entries).
- tgcloud/tasks/publishResults.js — idempotent (sent:results:<gid> claim),
  paced winner DMs with per-user sent: claims, 403 → blocked=1 pruning, 429 →
  retry_after re-enqueue (§15.1).
- Draw-now wiring in lib/callbacks/gw.js → confirm screen → enqueue
  drawGiveaway { manual: true }.

Unit tests: results screen catalog (fingerprint presence, notes, table
truncation at 1000 winners via "+N more" per R3), mention-link choice logic
(username public vs tg://user link).
L2/L3: F-07/F-08 core — by_count target reached → auto-draw within seconds →
results post with winners + fingerprint; winner receives DM; owner gets results
card. Assert the published message EXPOSES fingerprint + seed (§7.2 audit row).

Entry check: results screens carry NO forbidden fields (Gift link / Results
video / NFT — same catalog absence rule).
Gates: F-07/F-08 core green; commit.
Out of scope: load-scale mega-draw behavior (10.3 scenario S-03).
```

### Task 6.4 — Phase 6 gate: §7.2 battery + F-03/F-07/F-08/F-09 + regression

**Prereqs:** 6.1–6.3. **Spec refs:** QA §7.2, §5.1.

```
Task 6.4 — Phase 6 gate (draw fairness battery)

Steps:
1. §7.2 battery, every case: bias (20 seeds × n=1000, k=50, chi-square p >
   0.01 per-participant via the seeded batch suite), replay/audit (100 random
   (seed, ids) fixtures recompute identical), order stability (page-cursor
   seams), concurrent-join-during-draw (status flip rejects late joins;
   lock:join released), crash-mid-draw (staging kill knob → after the 10-min
   grace the sweep's verifying-scan re-enqueues; retry's step 0 + grace-clause
   claim complete it; no duplicate winners, consistent results), freeze
   assertion (planted stale verifying fixture → next sweep tick enqueues it —
   K-04b/K-09b are the machine checks).
2. Golden flows: F-03 (scheduled +3h → sweep publishes within 1 min), F-07
   (full by_count), F-08 (full by_time), F-09 (3-month fallback: plant
   fallbackAt due → sweep draws despite target unmet).
3. Regression: unit + parity + import-lint + full L2 ledger green.
4. PROGRESS.md + commit.

Gates: §7.2 ALL green; F-03/07/08/09 green; no regressions. Any §7.2 failure
blocks Phase 7 — do not proceed.
Out of scope: everything else — verification task only (fix loop allowed inside Phase-6 modules, logged).
```

---

## Phase 7 — Broadcast + admin control plane

### Task 7.1 — broadcastChunk worker (self-chaining, paced, self-healing)

**Prereqs:** 6.4. **Spec refs:** §10.1, §10.3; QA K-07, K-08, §7.3.

```
Task 7.1 — The broadcast worker

Goal: the canonical self-re-enqueueing worker per spec §10.1 — EXACTLY its
pseudocode: read job kv; if cancelled/done return; **only cursor==0** does
kv.add lock:broadcast:<jobId> (ttl 6h) — continuation chunks refresh the lock
with kv.set and MUST NOT add it again; batch = next 25 users
started=1 AND blocked=0, id > cursor; per user: sent: claim then send via
send.js → 429 → re-enqueue SELF with SAME cursor + delay retry_after+1, return;
403 → blocked=1, continue; other → audit-log payload, continue; batch empty →
job done in kv {sent, failed, done:true} and delete lock; else self-enqueue
with cursor=lastId + PAUSE (~1s → 25/s ≈ under the free 30 msg/s cap with
headroom, L10b). Per-user sent: claims make re-runs safe.

Files:
- tgcloud/tasks/broadcastChunk.js (+ config BROADCAST_* constants already in
  0.3).
- Migrate notifyParticipants + publishResults winner-DM batching onto this
  worker shape (they already self-chain; unify the claim/dedupe/cursor logic
  into lib/broadcast/workerCore.js so every paced send shares one hardened
  path — flagged in 4.3).
- adminBroadcast task entry (job creation from the admin console — the console
  UI is 7.2).

Unit tests: workerCore decision table (429/403/other per-user handling, cursor
advance, done-flip, claim ownership), pacing math (25/s target vs cap).
L2: K-07 (100 synthetic users → all sent exactly once — sent-claims census;
cursor advanced; job kv {sent:100, failed:0, done:true}; planted 403s →
blocked=1 and excluded next scan), K-08 (planted retry_after → self-re-enqueue
same cursor + delay; NO user receives two messages — claims census over the
full population).

Entry check: the worker NEVER sends more than 25 per run and never enqueues
more than a handful of follow-ups (L3).
Gates: K-07/K-08 green; §7.3 job-control cases green (cancel mid-run stops
chaining ≤1 batch latency; resume from cursor, no re-sends); commit.
Out of scope: the admin UI (7.2).
```

### Task 7.2 — Admin console (6 screens, roles, audit)

**Prereqs:** 7.1. **Spec refs:** §11; QA §7.4, F-15, F-16.

```
Task 7.2 — Admin control plane

Goal: the /admin console with its six screens (spec §11.2) — Overview
(counters: MAU estimate, active giveaways, participants today, q: queue
depth), Broadcast (compose → preview → confirm → job; running jobs list +
cancel), Giveaways (search id/owner/channel; force-draw; force-cancel;
read-only card), Users (lookup by tg id; block/unblock; tokens/wins/
participations), Admins (super only: add/remove operator+support), Audit log
(last 50).

Files:
- tgcloud/lib/admin.js — admin roster (admins table), audit writer
  (append-only, single entry point, never throws into the caller — §11.4),
  action router with role gates (guards.js matrix from 1.6).
- lib/callbacks/adm.js + six admin screens registered in the catalog
  (admOverview, admBroadcast, admGiveaways, admUsers, admAdmins, admAudit).
- tgcloud/tasks/adminBroadcast.js — job creation path into the 7.1 worker.
- /admin route + /setcommands private-chat scope (spec §2.3: admin-only
  commands in the chat scope).
- Bootstrap: the one-time super-admin insert via npx tgcloud run (id from the
  real owner account) — document the command in PROGRESS.md.

Laws wired: every adm:* callback checks admins.tgId === from.id AND role
permission (§11.3); force-draw/force-cancel are guarded UPDATEs (no
double-apply); broadcast cancel sets the job flag the worker sees.

Unit tests: role matrix table (super/operator/support × every action — this
IS §7.4's matrix), audit writer shape (append-only), admin screen catalog
entries ×3 languages.
L2/L3: §7.4 rows — matrix allow/deny exactness; forged adm:broadcast:start
from a non-admin (crafted from.id via tgcloud run) → denied + audit attempt
row; audit completeness (every allowed action leaves exactly one row);
import-lint extension: no db.update/db.delete on adminAudit anywhere
(task 9.1 enforces, add the rule now).
F-15/F-16 journeys — compose → preview → send to 200 synthetic users →
progress counter → cancel mid-run → resume from cursor works → audit rows;
non-admin /admin → "not available" + audit attempt row.

Gates: §7.4 battery green; F-15/F-16 green; commit.
Out of scope: the health sweep (7.3).
```

### Task 7.3 — Health sweep (03:00 UTC): reconciliation + stuck detection

**Prereqs:** 7.2. **Spec refs:** §17 (daily health sweep), §9.6; QA §12.2.

```
Task 7.3 — Daily health sweep

Goal: the 03:00 UTC cron: token ledger vs kv balance reconciliation (drift >
0 → admin DM + audit row), stuck-verifying detection (>2h), orphan report
(already 3.8 — merged here), drafts expiry report, kicked-channel ladder
report (4.4).

Files:
- tgcloud/tasks/healthSweep.js — reads only + admin DM enqueues (thin, L4);
  reconciliation predicate from lib/wallet/ledger.js (1.8).
- Schedule slot (3.8 reserved it; wire the task + input).

Unit tests: reconciliation drift predicate, stuck-threshold predicate.
L2: plant drift + stuck-verifying fixtures → sweep → admin DM enqueued +
audit rows (K-11-adjacent assertions via verification run).

Gates: planted-condition cases green; commit.
Out of scope: new broadcast features.
```

### Task 7.4 — Phase 7 gate: §7.3 saturation + full regression

**Prereqs:** 7.1–7.3. **Spec refs:** QA §7.3, S-05 lite.

```
Task 7.4 — Phase 7 gate (broadcast saturation)

Steps:
1. §7.3 saturation battery: 10,000-user broadcast on staging → completes ≤10
   min at ~25 msg/s pacing; zero unhandled 429s at pacing; sent-claims census
   proves no user receives >1 copy. Injected 429 storm (5% forced retry_after)
   → worker honors, finishes, no dupes. Blocked pruning (5% planted 403s) →
   excluded; unblock via /start resets the flag.
2. Mini-saturation S-05-lite: 100k-user seeded broadcast is Phase 10's S-05;
   here prove the pacing model with 10k and record the extrapolation in
   PROGRESS.md.
3. Regression: unit + parity + import-lint + L2 ledger + golden flows recorded
   so far — all green.
4. PROGRESS.md + commit.

Gates: §7.3 all green; no regressions.
Out of scope: Mini App features (Phase 8).
```

---

## Phase 8 — Mini Apps (the two web pages)

### Task 8.1 — Vite + React scaffold, telegram-web-app integration, routing, theme

**Prereqs:** 7.4. **Spec refs:** §2.2, §12.1, §12.4; QA §9.1.

```
Task 8.1 — Mini App scaffold

Goal: the single Vite build with the two routes (/ Join, /browse Active),
Telegram.WebApp integration, theme binding, the shared component inventory —
and the hosting gates green BEFORE any feature UI.

Files:
- miniapp/ — Vite + React 18 + TypeScript project:
  * telegram-web-app.js loaded per the Mini Apps docs; Telegram.WebApp.ready()
    + expand(); themeParams → CSS custom properties (light/dark follows
    Telegram); viewport meta; haptic feedback on actions.
  * Serverless.call('endpoint', input, cb) wrapper with error normalization
    (EndpointError codes → localized toasts).
  * Router: '/' reads giveawayId from URL query `gw` (fallback: start_param
    `gw_<id>` only for direct-link launches); '/browse' the Active list.
    Lazy-load the two route chunks (§12.4).
  * i18n wiring: import the exported messages.json (1.4's export script) —
    same keys as the bot; lang from Serverless getMyStatus/user state; FA →
    document.dir='rtl' + logical CSS properties everywhere (§12.4 RTL rules).
  * Shared components (per spec §12.1–12.2): ConditionList (renders the SAME
    checkConditions array shape), TaskChecklist (row + Verify action), JoinBar,
    TokenPanel (balance, invite link, daily claim), GiveawayCard,
    InlineDetail (the Active page's inline detail+back), EdgeState screens
    (already-joined / finished / not-eligible with reason).
  * Design: hand-rolled CSS, CSS custom properties, no UI framework (bundle
    budget §12.4: ≤150 KB gzipped — assert in CI).
- tgcloud.jsonc — static block already set in 0.1; verify spa + immutable
  patterns; NO X-Frame-Options headers (iframe); nothing under /api/ in the
  build output (CI file check).
- package.json deploy script = build-then-push (M-08 trap: push never builds).
- First push: npx tgcloud run deploy path → the URL https://app<app_id>.
  tgcloud.ai/ serves; hard reload of /browse survives (spa:true); content-
  hashed assets under immutable.

Gates (QA §9.1): hosting checks green (served build, spa reload, immutable
assets, no frame headers, no /api/ files); bundle gate green with the scaffold
+ shared components only. W-07 theme/viewport basics can be smoke-checked now.
Commit.
Out of scope: page features (8.2/8.3) and endpoint changes.
```

### Task 8.2 — Join Giveaway Page (full flow)

**Prereqs:** 8.1, 5.2. **Spec refs:** §12.2, feature §4.2.1; QA W-01..W-04, E-01..E-07 (UI side).

```
Task 8.2 — Join Giveaway Page

Goal: the participant task/entry page per feature §4.2.1, wired to the Phase-5
endpoints:

1. On open: URL query `gw=<id>` (fallback start_param) → Serverless.call('getGiveaway') → details
   (channel, post summary, winners, results trigger/date, live participant
   count) + the conditions checklist (SAME array as the bot screen — ❌/✅ per
   requirement INCLUDING One device, one entry).
2. Task checklist — ONLY owner-configured tasks, live status pending/done/
   failed; each Verify → verifyTask round-trip updates ONE row (§12.4: no
   page re-render).
3. Join unlocks ONLY when all met → joinGiveaway → first token + participant
   status shown.
4. After-join panel: token balance, personal friend-invite link, daily-token
   claim button when enabled (claim once per day).
5. Edge states (all localized): already joined (status + invite link),
   finished/cancelled (banner + post link), not eligible (which requirement
   failed + why), bot-not-admin (apologize + owner-fix copy).

Playwright suite (per QA §9.2, mocked initData injection): W-01 (details
render; checklist matches endpoint data; One-device line present), W-02
(gating: Join disabled until every required task done; each Verify round-trips
and updates one row), W-03 (join + after-join panel: balance, ref link, daily
claim once), W-04 (all four edge states render per feature §4.2.1 list).

Gates: W-01..W-04 green (Playwright against the served staging Mini App);
bundle gate still green; commit.
Out of scope: the /browse route (8.3).
```

### Task 8.3 — Active Giveaways Page + remaining endpoints

**Prereqs:** 8.2. **Spec refs:** §12.1, feature §4.2.2; QA W-05, E-08, D2/D3 defaults.

```
Task 8.3 — Active Giveaways Page

Goal: the browse page per feature §4.2.2: cards for every ACTIVE giveaway in
the bot (not only the user's); tap → INLINE detail (same detail + checklist +
join as the Join page — NEVER another web app; URL path unchanged; back
returns to the list with scroll position). Defaults D2/D3: ending-soonest
sort, 20/page infinite scroll, scheduled giveaways listed with a badge.

Files:
- tgcloud/endpoints/listActiveGiveaways.js — running + scheduled (D3), sorted
  by endAt ASC (D2), 20/page cursor; E-08 assertions: only those statuses,
  that order, page size.
- tgcloud/endpoints/setLanguage.js — mirrors the bot's language switch
  (users.lang + cache invalidate; both surfaces stay in sync — E-09).
- miniapp Browse route: GiveawayCard list → InlineDetail (reuses the Join
  page's ConditionList/TaskChecklist/JoinBar/TokenPanel components).
- Menu button: setChatMenuButton web_app → /browse (spec §2.3 step 2) — run
  the one-time setup via npx tgcloud run (lib/botSetup.js) and record it.

Playwright: W-05 (cards list D2 order + D3 badges; tap → inline detail with
path unchanged; back restores list + scroll position). L2: E-08, E-09 (fa
strings flip; bot-side cache invalidated — F-13's both-directions promise).

Gates: W-05 + E-08 + E-09 green; bundle gate green; commit.
Out of scope: the hardening pass (8.4).
```

### Task 8.4 — Mini App i18n/RTL + theme + resilience pass

**Prereqs:** 8.3. **Spec refs:** §12.4, §13; QA W-06..W-09, §10 RTL.

```
Task 8.4 — Mini App hardening (RTL, errors, refresh)

Goal: the remaining W-* suite:

- W-06: every EndpointError code maps to a friendly localized toast
  (NOT_ELIGIBLE / ALREADY_JOINED / GIVEAWAY_ENDED / CAPTCHA_LOCKED); platform
  UNAUTHORIZED (bad initData) → graceful re-open prompt, never a stack trace.
- W-07: light/dark themeParams re-bind; 360/768/1280px viewports: no
  horizontal scroll INcluding RTL; iOS safe-area respected.
- W-08: language sync both directions (setLanguage endpoint flips both
  surfaces); FA → document.dir='rtl', mirrored flex via logical properties, no
  clipped counters, mirrored nav icons; RU/EN ltr.
- W-09: hard reload mid-detail keeps state (spa + `gw` query / start_param fallback re-read).

Also run the FA/EN/RU render battery for the Mini App strings (parity gate
covers keys; here assert the RENDERED pages in 3 languages — screenshots for
the R3 checklist).

Gates: W-06..W-09 green; §10 RTL specifics green; bundle gate green; commit.
Out of scope: new features — hardening only.
```

---

## Phase 9 — Hardening (security, lint laws, i18n depth, deploy safety)

### Task 9.1 — Security suite + import-lint full activation

**Prereqs:** 8.4. **Spec refs:** §16; QA §11 SEC-01..SEC-09, §7.4.

```
Task 9.1 — Security hardening & lint laws

Goal: the full security pass. Every SEC-* case green, and the import-lint
covers ALL structural laws (it becomes the enforcement engine for spec
invariants that are greppable):

Linter rules to activate (scripts/import-lint.mjs — AST/grep based):
1. Domain isolation (QA §2.2): lib/giveaways/** never imports
   lib/domains/games/**; lib/domains/games/** imports only the allowlist
   (i18n, render, fsm, telegram, security, time, text, config).
2. NO parse_mode anywhere in tgcloud/ (SEC-07 — rich blocks only).
3. NO db.update/db.delete calls on adminAudit or tokenLedger (append-only —
   §9.6, SEC-09).
4. NO .references()/foreignKey( in schema files (L5).
5. NO setTimeout/setInterval/scheduleWork in tgcloud/ (L1).
6. NO Date.now() direct timestamp STORES (audit: flag Date.now() occurrences;
   require unixSeconds() helpers from lib/time — the draw/publish paths must
   use second-precision).
7. NO identity reads from input.* in endpoints/ (SEC-02 — ctx.initData only).
8. NO Math.random in tgcloud/ (draw paths use security/draw.js).
9. Every catch in tgcloud/ either rethrows or bumps an err:/q: counter
   (QA §12.1 — no silent swallowing).
10. The /q dev harness is guarded by the STAGE constant (source scan).

Security test execution (staging):
- SEC-01: repo scan for token patterns; .tgcloud/ git-ignored (CI asserts
  git check-ignore); no secrets in run output.
- SEC-02: tampered initData → platform rejects before our code (W-06 case);
  endpoints never read input.user (lint).
- SEC-03/§7.4: full admin matrix re-run (7.2 recorded; re-verify).
- SEC-04: the full 100-payload callback fuzz (crafted areas, foreign ids,
  oversized args, non-owner gw actions) — all safe-denied/no-op, no state
  change, no unhandled throw.
- SEC-05: wizard free-text fuzz (10k random strings through the parsers —
  no crash, localized rejections) + number boundaries (0, 1, 1000, 1001,
  2^31, negative, float) + button text 41 chars rejected + oversize media
  rejected early.
- SEC-06: flood guards (H-07 re-run) + captcha lockout + device fingerprint
  duplicate-join rejection (two synthetic users, same fp → rejected).
- SEC-07: entities round-trip verbatim (H-10 read-back) + parse_mode lint.
- SEC-08: schema review (no phone/email/location columns) + user purge path:
  admin delete removes user + participants + referral edges; orphanSweep
  verifies no strays.
- SEC-09: audit append-only (lint + §7.4 completeness).

Gates: SEC-01..SEC-09 ALL green; import-lint green with all 10 rule families;
commit.
Out of scope: fixing discovered bugs — each becomes a fix task per Appendix B.
```

### Task 9.2 — i18n depth pass: full render battery + human-sign-off prep

**Prereqs:** 9.1. **Spec refs:** §13; QA §10.

```
Task 9.2 — i18n depth pass

Goal: the full §10 battery:

1. Parity gate re-run (all keys ×3; placeholder counts match).
2. Render battery: EVERY screen-catalog fixture rendered in all 3 languages —
   no key leakage (raw gw.create.title visible = failure), no English fallback
   for fa/ru, Intl date formats correct (FA Persian calendar; RU 24h; EN
   locale-default).
3. RTL specifics: FA strings content-asserted; Mini App W-07/W-08 re-run;
   emoji-aware truncation suite (no mid-emoji cuts, bidi-safe at truncation
   points — 1.2's truncate.js unit suite extended with mixed-script cases).
4. Mixed-language robustness: user lang fa but channel title Latin — truncate
   tests cover the bidi boundary.
5. Human pass PREP: generate the sign-off checklist (F-01..F-18 subset: menu,
   wizard, conditions, results — with the multilingual language-selector
   header requirement) for a native Farsi + native Russian speaker; schedule
   them; record who/when in PROGRESS.md. (The sign-off itself is a launch
   checklist item — R1. If no native speakers are available, mark it as an
   open risk in PROGRESS.md and proceed with machine translation flagged for
   review.)

Gates: §10 battery green; parity green; sign-off scheduled (or risk noted);
commit.
Out of scope: copywriting beyond the catalogs; executing the human sign-off itself.
```

### Task 9.3 — Deploy/migration safety: M-01..M-08 rehearsals

**Prereqs:** 9.2. **Spec refs:** §19; QA §13.

```
Task 9.3 — Deploy & migration drills

Goal: rehearse every deploy behavior ON STAGING so production day has no
surprises:

1. M-01: fresh-clone deploy on a THROWAWAY staging bot (a third bot): push +
   migrate → all tables; dry-run zero pending after (R2 gate proof).
2. M-02: additive migration rehearsal — branch: add a column + index →
   migrate classifies safe, one step; rehearse the runbook ORDER (tolerant
   code → migrate → dependent code).
3. M-03: destructive guard — .deprecated() column → warning status,
   individual confirm; --yes NEVER used on warnings (process gate).
4. M-04: type change → manual status + guidance; document the hand-migration
   shape.
5. M-05: orphan behavior — delete a giveaway row directly → orphanSweep finds
   children; app-level cascade delete order asserted (unit, already 3.6/3.8 —
   re-run).
6. M-06: rollback rehearsal — revert a commit → pull → push; data untouched;
   staging journey re-passes.
7. M-07: schedules deploy — add/modify/remove a schedule via full push;
   partial push leaves schedules untouched (documented rule verified);
   {} clears all (re-deploy the real schedules right after!).
8. M-08: Mini App deploy trap — front-end edit without rebuild → stale dist
   deployed (proving the trap); the deploy script (build-then-push) is the only
   sanctioned path; static-diff asserted.

Gates: all eight drills pass with results recorded in PROGRESS.md; commit.
Out of scope: the production deploy (11.1).
```

### Task 9.4 — Phase 9 gate: chaos drills D-01..D-07 + counters verification

**Prereqs:** 9.3. **Spec refs:** QA §12.

```
Task 9.4 — Chaos drills + observability verification

Goal: the quarterly drill set, executed once now on staging:

1. D-01 task killed mid-broadcast: plant claim TTL expiry → resume-from-
   cursor, zero dupes (claims census).
2. D-02 draw crash before publish: staging kill knob → §7.2 crash case: clean
   retry, consistent results.
3. D-03 bot kicked from channel: real kick → F-17 ladder (4.4 re-verified).
4. D-04 webhook out of sync: deploy a handler via partial push → status flags;
   webhook sync restores; --drop-pending behavior documented (decision: never
   in prod unless incident demands).
5. D-05 teammate overwrote deploy: second machine pushes → rejected
   (optimistic concurrency); fetch → pull → re-push flow rehearsed.
6. D-06 schema drift: edit schema.js without migrate → status shows pending;
   dry-run classifies; NO accidental data change on push (L15 verified live).
7. D-07 kv storage full: fill staging kv → LIMIT_EXCEEDED paths: draft spill
   works; writes fail gracefully; deletes still work.
8. Counters verification (§12.1): q: counters move on enqueue/complete; err:
   counters bump in every catch (the lint rule proves presence; drills prove
   movement).
9. Health sweep verification (§12.2): planted drift/stuck/orphans → admin DM
   arrives (7.3 re-verified end-to-end).

Gates: D-01..D-07 all recovered as designed; PROGRESS.md records each; commit.
Out of scope: fixes beyond drill scope; production chaos drills (post-incident only).
```

---

## Phase 10 — System test completion (full QA matrix)

### Task 10.1 — Seed population + full L2 matrix completion

**Prereqs:** 9.4. **Spec refs:** QA §2.3, §8.1, §4 (all rows).

```
Task 10.1 — Seeding + complete L2 matrix

Goal: the full synthetic population and EVERY L2 test at 100%.

Steps:
1. Finish scripts/seed.mjs + tgcloud/tasks/seed.js (0.2 created the harness):
   100,000 synthetic users (ids 9e9+, langs fa45/en35/ru20, 10% premium, 15%
   referral graph) via chunked batched inserts; the 1,152-row giveaway matrix
   (status × endCondition × captcha × dailyToken × friendsOnly × winnerCount
   × required-channels per QA §2.3); 3 stress giveaways with 5,000–100,000
   pre-drawn participants; t<runid> naming + tasks/testCleanup for
   determinism.
2. Complete the L2 ledger: every H-01..H-10, E-01..E-10, K-01..K-12 row from QA
   §4 defined in tests/l2/definitions.mjs and GREEN (earlier phases built them
   incrementally; this task closes gaps — including E-10 authorization matrix:
   non-owner calling owner-scoped actions → FORBIDDEN).
3. tgr --record full run: ledger all-green; elapsed times recorded.

Gates: seeding counts verified (DB read-back); L2 matrix 100% green; commit.
Out of scope: L3 flows (10.2) and load scenarios (10.3).
```

### Task 10.2 — Golden flows F-01..F-18 complete (EN + FA/RU minimums)

**Prereqs:** 10.1. **Spec refs:** QA §5.1, §5.2.

```
Task 10.2 — All 18 golden flows

Goal: F-01..F-18 all green via drive-bot.mjs on staging, with the language
minimums (FA/RU for F-01, F-06, F-10, F-13 per QA §5.1) and the device-matrix
sweep started (§5.2: Desktop/Android/iOS/Web-K at least once — record which
clients render the full rich layout vs fallback).

Steps:
1. Complete any flow still stubbed (they were built across phases 2–8; this
   task closes gaps and runs the FULL set end-to-end, including the Mini App
   legs of F-04/F-13 and F-15's full broadcast journey).
2. Language variants: F-01, F-06, F-10, F-13 in FA and RU (in addition to EN).
3. Device matrix: run the flows on Desktop (Win/macOS), Android, iOS, Web K/Z;
   record fallback behaviors (TG-13 placeholder/update-prompt on older
   clients is EXPECTED — record, don't "fix").
4. Screenshot set for the R3 checklist: menu, hub, wizard steps, review,
   manage card, conditions, results, both Mini App pages — per client family.

Gates: F-01..F-18 green (EN + the 4 FA/RU variants); device matrix recorded;
commit.
Out of scope: load scenarios (10.3) and the Mini App final suite (10.4).
```

### Task 10.3 — Critical batteries + load scenarios S-01..S-08

**Prereqs:** 10.2. **Spec refs:** QA §7, §8.

```
Task 10.3 — Batteries + load

Goal: the four critical batteries re-run at full size, then all eight load
scenarios with their pass thresholds:

1. §7.1 idempotency battery — every row double-fired concurrently, exactly-
   once side effects asserted.
2. §7.2 draw fairness battery — full (bias 20×n=1000×k=50; replay 100 fixtures;
   seams; concurrent join; crash mid-draw).
3. §7.3 broadcast saturation — 10k (done in 7.4; re-verify) with the
   injected-429 and blocked-pruning cases.
4. §7.4 admin authorization battery — full matrix.
5. S-01 menu baseline (sustained 20 upd/s, 30 min; p95 < 500 ms invocation
   elapsed; no false flood-locks).
6. S-02 join storm (200 concurrent over 10 s; 1,000 over 60 s; counts exact;
   debounce ≤1 edit/60 s; no self-429).
7. S-03 mega-draw (100k participants, k=1000: paging 20×5k; verify chain 40
   runs <15 min; stable per-run elapsed; results + 1000 winner DMs exactly
   once).
8. S-04 midnight pile-up (50 endAt in one minute: sweep enqueues all, no
   starvation, wall time <10 min).
9. S-05 full broadcast (100k users at pacing: ~60–70 min, zero cap violations,
   census matches).
10. S-06 sweep efficiency (1,440 simulated day-runs: each <5 s, indexed
    scans only).
11. S-07 subscription-check storm (500 users × 10 channels: memo census holds;
    RATE_LIMITED handled gracefully).
12. S-08 Mini App concurrence (500 concurrent endpoint sessions: joins
    exactly-once; p95 < 700 ms; the 70 KB draft-spill negative test).

Create `scripts/capacity-model.mjs` (plain JS) that prints the §14.1 table from
the stated assumptions, so the capacity numbers stay reproducible.

Each scenario's results ledger entry (date, seed, counts, elapsed, errors)
recorded; honesty rules per QA §8.3 (tgcloud run elapsed is the evidence;
Telegram-side latencies stated as unmeasurable, never fabricated).

Gates: all batteries + S-01..S-08 thresholds met; ledgers recorded; commit.
IF a threshold fails: fix, re-run THAT scenario, record the fix + both results.
Out of scope: the Mini App final suite (10.4).
```

### Task 10.4 — Mini App final: W-01..W-09 + hosting + bundle + cross-client

**Prereqs:** 10.3. **Spec refs:** QA §9.

```
Task 10.4 — Mini App final suite

Goal: the complete Mini App pass on the staging deployment:

1. §9.1 static/hosting checks re-run (served build, spa reload, immutable
   assets, no frame-blocking headers, no /api/ files).
2. W-01..W-09 full Playwright suite green (built across 8.2–8.4; close gaps).
3. Bundle gate: ≤150 KB gzipped (record the actual number).
4. Cross-client (§9.3): both Mini App pages on Desktop/Android/iOS/Web K; record
   screenshots; older clients that can't render Mini Apps at all are out of
   scope (platform update prompt handles them).

Gates: W suite + hosting + bundle + cross-client all green; commit.
Out of scope: the release-gate audit (10.5).
```

### Task 10.5 — Release-gate audit: R1 + R2 against the real repo

**Prereqs:** 10.4. **Spec refs:** QA §15.

```
Task 10.5 — R1/R2 audit

Goal: walk the R1 and R2 checklists item by item against the REAL repo and
staging state — no self-deception, verify each box with evidence:

R1: L1 100% (+ RNG replay + catalog coverage), L2 ledger all-green, L3 F-01..
F-18 (+ language minimums), batteries §7.1–7.4, S-01..S-08, W-01..W-09 +
bundle + hosting, i18n parity + native sign-off (or recorded risk), SEC-01..
09, all lint families, no TODO/FIXME/console.log-debug in the diff (grep gate).
R2: tgcloud status clean vs staging; migrate --dry-run zero pending; schedules
diffed intentionally; webhook in sync (allowed_updates == deployed handlers);
rollback plan written for the current diff.

Produce: RELEASE-GATE.md with every checklist item, its evidence (command +
result), and date. Any red item → open a fix task (Appendix B), do not
proceed to Phase 11 until all green.

Gates: RELEASE-GATE.md all green; commit.
Out of scope: fixing red items beyond writing them up — they become fix tasks per Appendix B.
```

### Task 10.6 — Pre-production freeze: final regression + tag

**Prereqs:** 10.5. **Spec refs:** QA §14 regression policy.

```
Task 10.6 — Freeze

Steps:
1. Full re-run: unit + parity + import-lint + L2 + L3 + batteries + W — one
   clean sweep, all green, recorded.
2. Tag the release (git tag v1.0.0-rc1).
3. PROGRESS.md final Phase-10 entry: every suite's last-green date.

Gates: the sweep is green in one uninterrupted run; tag exists; commit.
Out of scope: production (Phase 11).
```

---

## Phase 11 — Production launch

### Task 11.1 — Production bot setup + old-bot cleanup execution

**Prereqs:** 10.6, and the OLD BOT CLEANUP GUIDE fully executed for the production bot (the separate guide file).

```
Task 11.1 — Production bot setup

Goal: prepare the production bot (the SAME bot whose old codebase was cleaned
per the cleanup guide — name and users preserved):

1. Fresh project folder for production (never push staging code with the
   staging constant): clone the tagged release; set config STAGE='production'
   + real NEWS/SUPPORT URLs; upload the real startbanner (file_id noted in
   config); verify the tgiosicons emoji ids render from the owner's Premium
   account (L13 — send a test rich message with custom emoji).
2. Log in with the PRODUCTION CLI token (BotFather → Serverless).
3. BotFather (production bot): commands localized ×3 (setMyCommands with
   language_code scopes), menu button → /browse Mini App URL, Mini App URLs
   from the push output (both / and /browse).
4. Push + migrate (read every classification; all should be safe — new
   tables). migrate --dry-run → zero pending.
5. Bootstrap the super-admin (npx tgcloud run of the admin bootstrap module);
   verify /admin opens for the owner only.
6. Source-scan assertion: the /q harness does NOT exist in the production
   push (the STAGE guard), no secrets in the repo, .tgcloud/ ignored.
7. Deploy the monitor task (§12.4) + first daily report to the support group.

Gates: prod push + migrate clean; webhook in sync; commands + menu button +
Mini App URLs live; super-admin works; monitor report arrives; commit (the
production folder/config change, if tracked).
Out of scope: staging-side changes.
```

### Task 11.2 — Production smoke (R3 operational readiness)

**Prereqs:** 11.1. **Spec refs:** QA §15 R3.

```
Task 11.2 — Production smoke

Walk R3 on production: admin roster seeded (super + on-call operator), news/
support links live in config, monitor deployed + first report received,
runbook linked, chaos-drill knowledge current for the on-call.

Then the R4 launch-day shadow pass begins: first 100 real users — watch err:
counters, 429 trend, join success rate; first real giveaway end — verify the
results post + winner DM + fingerprint presence (manual check against the
staging-verified behavior); 48 h of clean monitors → declare launch stable.

Gates: R3 all green; R4 started (record start time in PROGRESS.md).
Out of scope: new features.
```

### Task 11.3 — Post-launch review + regression policy activation

**Prereqs:** 11.2 (after the 48 h window).

```
Task 11.3 — Post-launch review

Steps:
1. Re-run the §12.4 monitor review at 48 h; P0/P1 count must be zero.
2. Write the launch report in PROGRESS.md: monitor trends, first-giveaway
   evidence, user feedback, any P2/P3 backlog items.
3. Activate the regression policy (QA §14): every future P0/P1 fix requires a
   failing REG-* test committed before the fix.
4. Declare Phase 1 shipped.

Gates: 48 h clean; launch report written; commit.
```

---

## Appendix A — Requirement coverage map (feature file → tasks)

| Feature file requirement | Built in | Proven by |
| --- | --- | --- |
| §2 tgiosicons custom emoji everywhere | 0.3, 1.3, all screens | catalog battery + R3 Premium check (11.1) |
| §2 inside/outside button distinction (all screen tables) | 1.3, per-screen tasks | screen catalog separation asserts + F-01/02/05 |
| §3 Main Menu 7 rows + exclusions | 2.1 | H-01 + F-01 |
| §4.1 hub (Create/My + Menu red, no My APIs) | 2.2 | catalog + F-02 |
| §4.1 A wizard steps 1–7 (all presets/limits) | 3.1–3.6 | parse/validate units + F-02 |
| §4.1 A step 5 tz dialog ("14:30") | 3.4 | tz units + F-02 |
| §4.1 A step 7a 3-month fallback | 1.9, 3.6, 3.8, 6.1 | K-09 + F-09 |
| §4.1 Draft review 4 tables + Off(N) + TOKENS + toggles | 3.6 | catalog (absent-field asserts) + F-02 |
| §4.1 Launch confirm + posted notification | 3.7 | H-04/H-05 + K-01 |
| §4.1 Active card + All settings + Edit/Link trackers/Draw/Cancel/Open post | 3.7, 4.2, 6.3 | F-05, F-10 |
| §4.1 Edit view (blockquote copy, in-place channel edit, no Friends toggle) | 4.2 | F-06 + validate units |
| §4.1 B My Giveaways list + pagination | 4.1 | F-05 + catalog |
| §4.1 C conditions screen (title/blockquote/❌✅/details/one-device/subscribe buttons/Join w/ web app icon/Check again/Open post) | 5.1 | H-02 + F-04 |
| §4.2.1 Join page (details/checklist/gating/join/after-join/edges) | 8.2 | W-01..W-04 + E-* |
| §4.2.2 Active page (cards/inline detail/no second app/back) | 8.3 | W-05 + E-08 |
| §4.3 Profile (Stars/Stats scoping) | 2.3 | F-12 + catalog |
| §4.4 Referrals (link, count, referred_by day one) | 2.3, 5.3 | H-03 + F-11 |
| §4.5 Commands screen + /help | 2.3 | F-14 |
| §4.6 News/Support links | 2.1, 2.3 | F-01/F-14 + R3 links check |
| §4.7 Language FA/EN/RU + ✅ + in-place re-render + RTL both pages | 2.4, 8.4 | F-13 + W-08 + §10 battery |
| §5.1 Phase-2 reservation (button + Stars hooks + isolated module) | 2.1, 1.8, 9.1 | F-01 coming-soon + import-lint + wallet stub unit |
| Spec L1–L18 | all tasks | QA §16 matrix (10.5 audit) |
| Spec §9 fair draw | 1.6, 6.1–6.3 | §7.2 battery + K-03..K-06 |
| Spec §10 broadcast | 7.1 | §7.3 + K-07/08 + S-05 |
| Spec §11 admin plane | 7.2 | §7.4 + F-15/16 |
| Spec §12–13 Mini Apps + i18n | 8.1–8.4 | W suite + §10 |
| Spec §14 capacity | 10.3 | S-01..S-08 |
| Spec §15 idempotency | all side-effect tasks | §7.1 battery |
| Spec §16 security | 9.1 | SEC-01..09 |
| Spec §17 observability | 7.3, 9.4 | §12 verification |
| Spec §18 Phase-2 isolation | 1.8, 9.1 | import-lint + stubs |
| Spec §19 deploy | 9.3, 11.1 | M-01..08 + R2 |
| QA §15 release gates | 10.5–11.3 | R1–R4 |

## Appendix B — Change control & fix tasks

```
Appendix B — when reality disagrees with the plan

1. A task discovers a BUG in another task's module:
   - Do NOT fix it inside the current task (scope fence).
   - Append to PROGRESS.md: "Flagged: <file> <issue> <suspected cause>".
   - Open a fix task: run the OWNING task's prompt with this preface: "BUGFIX
     MODE: the scope is limited to <files>; reproduce with a failing test
     first (REG-* id), then fix; re-run the owner phase's gates."
2. A task discovers a SPEC GAP (the three files were wrong/incomplete):
   - Write a DECISION entry in PROGRESS.md: what the spec said, what reality
     requires, the chosen behavior, and which spec section it affects.
   - The three spec files stay untouched (they are the historical contract);
     the decision log is the living amendment record.
   - If the gap changes a test's expected behavior, the decision entry MUST
     name the test id and the new expectation.
3. A platform limit contradicts an assumption (e.g. a kv/cache limit differs):
   - Same as (2), plus check QA §16's matrix: the affected law's tests must be
     updated in the same commit (the matrix maintenance rule).
4. Re-running after model switch / interruption: always start with the Master
   Preamble message + the task number. Never hand an AI a partial file dump
   and "continue" — the protocol is designed so the FILES are the state.
5. Emergency production issue (post-launch): P0 definition per QA §14 —
   freeze deploys, hotfix via the runbook (§17), the failing REG-* test is
   mandatory before closure.
```

## Appendix C — Quick reference: the platform laws that most often catch AI models

```
Appendix C — the laws AI assistants most often violate (drill these)

- setTimeout DOES NOT EXIST at runtime. "Do X in 5 minutes" = tasks.enqueue
  with delay. "Do X next month" = DB row + cron sweep. (L1)
- A task will NOT auto-retry. Every send inside a task needs a sent: kv claim
  or the user gets 0 or 2 messages. (L2)
- You cannot enqueue 500 tasks from one run. Chain: batch → enqueue next batch
  with cursor. (L3)
- A cron schedule is THIN: scan + enqueue per-item tasks; never do the work
  inside the schedule tick. (L4)
- .references() will not deploy. No foreign keys — ever. (L5)
- Every db call is await-ed; raw SQL rows return 0/1 booleans. (L6)
- No npm packages, no fs, no setTimeout, no network except sdk/fetch. Pure-JS
  helpers only. (L7)
- kv values ≤64 KB — wizard drafts spill to the drafts table. (L8)
- kv/cache reads may be stale: counters via incr, claims via add/CAS — never
  read-modify-write. (L9)
- getChatMember needs the bot to be admin — the wizard enforces it at intake;
  un-verifiable ⇒ re-ask, never guess. (L10)
- ~30 msg/s broadcast cap (free): pace at 25/s, honor retry_after from 429s.
  (L10b)
- Inside-box buttons/tables/details exist ONLY via sendRichMessage rich blocks;
  reply_markup is the outside-box row. Never mix them up; never parse_mode.
  (L12)
- Custom emoji need the owner's Premium — always write the degrade path. (L13)
- ctx.initData.user is verified — but authorization (owner/admin/eligibility)
  is still YOUR code. Verification ≠ permission. (L14)
- push NEVER migrates the DB — schema.js ships with code, migrate is a
  separate human-confirmed step. (L15)
- The deployed bot mirrors the local folder exactly — deleted files must be
  deleted locally too; stray modules are flagged. (L16)
- Never send to users who never started the bot (started=1 filter). (L17)
- api.* throws BotApiError with .code/.parameters — catch 429/403/400
  per §15.1, rethrow the rest; users never see raw errors. (L18)
```

## Appendix D — Task → spec anchor map (READ THIS before every task)

Every task's behavior is defined in specific numbered sections of the three spec files. A weak AI model that reads only the task block WILL miss details. Before executing task X.Y, read the task's row here, then open each listed section **in the file, at the heading, line by line**. When the table says a clause is "verbatim", copy it from the spec, never from memory.

Legend: **F** = spec/01-features.md, **S** = spec/02-technical-spec (1).md, **Q** = spec/03-testing-qa.md.

| Task | What you must read first (in this order) | Verbatim-critical content |
| --- | --- | --- |
| 0.1 | S §1–§3 (architecture, stack, layout); plan §0.1 | none |
| 0.2 | Q §2 (environments & tooling); S §19 | the `tgr` driver contract in Q §2 |
| 0.3 | S §2.3 (BotFather checklist), §19; F §2 (icons/standards) | tgiosicons emoji IDs go in config.js as constants |
| 1.1 | S §5.1, **§5.2 full listing**, §5.3; Q §13 (M-01) | **§5.2 schema listing is copied EXACTLY** — every table, column name, index, unique. Includes `drawRetryAt` and `resultsInChannel` on giveaways. No `.references()` anywhere (L5). |
| 1.2 | S §8.2 (wizard input formats), §6.3 (timezone capture); F §4.1 A (date formats) | date phrase formats `30.09 18:00`, `tomorrow 18:00`, `in 3 days` per F; tz offset = user local minus UTC, midnight-wrapped (S §6.3); UTC 11:00 + user 14:30 → +210 |
| 1.3 | S §7 (all of it: R1–R4 laws, two button systems, render modules); F §2, §3 | inside-box = RichBlockButtons/RichMessageButton; outside-box = InlineKeyboardMarkup reply_markup; styles green=success, blue=primary, red=danger |
| 1.4 | S §13 (i18n); Q §10 (i18n testing) | flat dot-namespaced keys; `t(lang,key,params)`; `Intl.PluralRules`; key parity across en/fa/ru is a build gate |
| 1.5 | S §6.3 (FSM laws) | state in kv `fsm:<tgId>`; declarative steps; back-navigation pops with data intact; no step advances on invalid input |
| 1.6 | S §9.2 (algorithm), §9.3 | commit-then-reveal order: commitHash stored BEFORE reveal; rand31 rejection sampling; Fisher-Yates partial shuffle touches only first k slots |
| 1.7 | S §5 (users/channels model), §6.4 (my_chat_member) | users.register upsert semantics; channels upsert keyed by uq_channels_tgid |
| 1.8 | S §8.8 (token rules), §18 (stars stub); Q §3 wallet row | referral math: amount = 1 + (count≥5 ? 2 : 0) + (count≥10 ? 5 : 0) — 5th friend +3, 10th +6, NOT cumulative; ledger is append-only |
| 1.9 | S §8.2 (validation rules), **§8.10 (filter table)**, §20 D6/D13; Q §3 entry row | one-device row is INFORMATIONAL (met always true, D13); countries heuristic: undeterminable + non-empty allowlist → NOT met; ≤10 channels; winnerCount 1..1000; joinBtnText ≤40 |
| 1.10 | Q §3 (L1 exit criteria); S §19 | coverage ≥90% lines on lib/; zero skipped tests |
| 2.1 | S §6.1 (pipeline), §7.2 (Main Menu); F §3 (7-row layout table) | Main Menu rows exactly per F §3 table; `Create a game` = disabled button or "coming soon" answer (S §7.2) |
| 2.2 | S §8.1 (hub), §6.2 (callback grammar); F §4.1 | callback_data grammar `<area>:<action>[:<id>[:<arg>]]`, 1–64 bytes; answerCallbackQuery ALWAYS; flood H-07 is 20 taps / 10 s |
| 2.3 | S §8.9 (profile/stars/stats), §8.8; F §4.3, §4.4 | Stars screen is informational in Phase 1; stats from $count queries |
| 2.4 | S §8.12 (language); F §4.7 | switch = users.lang update + cache invalidate + immediate in-place re-render including "Main menu" label |
| 2.5 | S §6.4 (both chat_member handlers) | my_chat_member refreshes isBotAdmin + user_channels; chat_member only invalidates the subs: memo |
| 2.6 | Q §6 (H-01, H-03, F-11..F-14 definitions) | each H/F ID's exact pass condition |
| 3.1 | S §8.2 step 1, §6.4; F §4.1 A.1 | resolve accepts forward/@username/t.me link/-100 id; bot must be admin (can_post_messages / can_send_messages) |
| 3.2 | S §8.2 step 2 + D11 note; F §4.1 A.2 | **cross-posting sentence in F is DEFERRED (D11) — do NOT build it**; ≤10 required subs; run-channel vs required-subs distinction |
| 3.3 | S §8.2 step 3; Q H-10; L8/L11 | entities preserved VERBATIM (no re-parsing); media caps 50MB/20MB; big drafts spill to drafts table |
| 3.4 | S §8.2 steps 4–5, §6.3; F §4.1 A.4–A.5 | winner presets [1,3,5,10],[20,30,50] or typed 1–1000; timezone sub-dialog before scheduling if tz unknown |
| 3.5 | S §8.2 step 6; F §4.1 A.6 | join button ≤40 chars; presets Join/Claim/Gimme/Get it/Claim the gift/Take part + Custom; deep-link `https://t.me/<bot>?start=gw_<id>` NOT the web app |
| 3.6 | S §8.2 step 7 + draft review; F §4.1 A.7c + Draft Review | by_count ⇒ fallbackAt = createdAt + 90d; Results in channel default Separate post; four tables POST/RESULTS/ENTRY FILTERS/TOKENS; collapsible Off (N); no Friends-only toggle once running |
| 3.7 | S §8.2 Launch + publishGiveaway task; Q K-01/K-02 | scheduled ⇒ publish task NOT enqueued (24h horizon, sweep picks it up); `sent:publish:<id>` idempotency claim |
| 3.8 | S §9.4 (sweep scans — now FOUR), §6.3, §5.2 orphan note; Q K-09/K-09b/K-10/K-11 | **the 4th scan `verifying & drawRetryAt <= now-600` is the crash-retry door (S §9.1) — omitting it freezes crashed draws forever**; sweeps are thin (L4) |
| 4.1 | S §8.3; F §4.1 (My giveaways); Q F-02, /q journey | 5/page pagination; status indicators 🟢🕓📝🏁⛔ |
| 4.2 | S §8.4, §8.5; F §4.1 Active + Edit view; Q F-05, F-06, H-06 | Edit blockquote copy EXACT per F; optimistic-lock flow: read version → validate → UPDATE WHERE id AND version → rowsAffected=0 re-read + re-render |
| 4.3 | S §8.7 (cancel); Q §7.1 cancel row, F-10 | guarded flip WHERE status IN ('scheduled','running'); channel post edit appends "cancelled"; 400 message-deleted → skip gracefully |
| 4.4 | S §15.1 (403 bot-not-admin row), §17 runbook | owner DM ladder; daily retry via sweep; max 7 days then auto-cancel with notice |
| 4.5 | Q F-05/F-06/F-10/F-17 + §7.1 edit+cancel rows | each ID's exact pass condition |
| 5.1 | S §8.6; F §4.1 C; Q H-02, F-04 | one-device line ALWAYS present and ALWAYS ✅ (informational, D13); Join = web_app button whose URL carries `?gw=<id>` (the ONLY web entry); Check again invalidates the memo then re-renders in place |
| 5.2 | S §12.2, §12.3; Q E-01..E-07 | EndpointError codes NOT_ELIGIBLE/ALREADY_JOINED/GIVEAWAY_ENDED/CAPTCHA_LOCKED; server re-verifies ALL conditions (client checks are UX only); captcha ≤5 attempts then 10-min cooldown; daily claim key `daily:<gid>:<uid>:<YYYY-MM-DD-local>` (D12) |
| 5.3 | S §8.8 (referrals + daily); Q H-03, F-11 | attribution once-ever via `reft:` kv claim + uq_referral; bonus math per 1.8; Friends-only blocks non-referred with localized message |
| 5.4 | Q F-04 + §7.1 join row | double-concurrent join = exactly one row |
| 6.1 | **S §9.1 (the three-step claim protocol + WHERE clause), §9.2 (12-step algorithm), §9.3; Q §7.2, K-03/K-04/K-04b/K-05** | **the guarded claim UPDATE's WHERE clause is copied VERBATIM from S §9.1 — including the OR (status='verifying' AND COALESCE(drawRetryAt,0) < now-600) branch; step 0 (DELETE unverified winners) runs BEFORE the claim** |
| 6.2 | S §9.5 (verification + idempotent finalization); Q K-06 | batch 25/run self-chained; same-seed continuation redraw; finished flip guarded WHERE status='verifying' |
| 6.3 | S §9.7 (results publication); Q F-07/F-08, §7.2 replay | publish per `resultsInChannel`; fingerprint (commitHash + seed) MANDATORY in the results message; winner DMs paced 25/run |
| 6.4 | Q §7.2 all cases incl. crash + freeze assertion; F-03/F-07/F-08/F-09 | planted stale verifying fixture MUST be re-enqueued by the sweep |
| 7.1 | S §10.1 (worker pseudocode), §10.3; Q §7.3, K-07/K-08 | batch 25, self-enqueue with cursor, PAUSE ~1s; 429 → same cursor + delay retry_after+1; 403 → blocked=1 and continue; lock:broadcast is a **start-only** claim — continuation chunks refresh it and must not `add` again |
| 7.2 | S §11 (all: roles, screens, invariants, audit); Q §7.4 | role matrix super/operator/support; every adm:* callback checks admins.tgId === from.id AND role; audit rows append-only |
| 7.3 | S §17 (health sweep) | reconciliation drift > 0 → admin audit alert; stuck-verifying > 2h despite §9.4 retries → admin DM |
| 7.4 | Q §7.3 saturation + regression list | zero 429s at pacing ≤25/s; no user >1 copy |
| 8.1 | S §2.2, §12.1, §12.4 (bundle budget); Q §9 | Join route reads `?gw=<id>`; bundle ≤150KB gz; spa:true; themeParams re-bind |
| 8.2 | S §12.2 (join flow steps 1–5); F §4.2.1; Q W-01..W-04 | open with `?gw=<id>`; edge states list (already joined / finished / not eligible w/ reason / bot-not-admin); join unlocks only when all met — but the SERVER re-verifies |
| 8.3 | S §12.1 (browse route), §20 D2/D3; F §4.2.2; Q W-05, E-08/E-09 | inline detail NEVER opens another web app; D2 ending-soonest sort; D3 20/page + scheduled badge |
| 8.4 | S §12.4, §13; Q W-06..W-09, §10 RTL | document.dir='rtl' for fa; logical CSS properties; no clipped counters |
| 9.1 | S §16 (security), §18 (import-lint rules); Q §11 SEC-01..09 | admin audit has no update/delete path (lint-enforced); callback_data never trusted as authorization |
| 9.2 | Q §10 (render battery) | all catalog fixtures × 3 languages; no key leakage |
| 9.3 | S §19 (deploy); Q §13 M-01..M-08 | two-step push/migrate; never migrate --yes on warnings |
| 9.4 | Q §12 (chaos drills D-01..D-07) | each drill's exact injection and expected outcome |
| 10.1 | Q §8.1 (population matrix), §2.3 | 100k synthetic users; lang split fa45/en35/ru20 |
| 10.2 | Q §6 (F-01..F-18 golden flows) | EN all + FA/RU minimums per Q |
| 10.3 | Q §8.2 (S-01..S-08 thresholds) | per-scenario pass thresholds exactly as written |
| 10.4 | Q §9 (W-01..W-09) | cross-client checks |
| 10.5 | Q §15 (R1, R2) | the release-gate audit list |
| 10.6 | Q §15 (R3 operational readiness) | freeze criteria |
| 11.1 | old-bot-cleanup-guide.md (ALL of it, in order); S §2.3 | NEVER /deletebot; export before drops; "static": false removes the site; {} clears schedules |
| 11.2 | Q §15 (R3), §5 (L3 flows on staging first) | prod smoke list |
| 11.3 | Q §14 (regression policy), §12.4 | 48h clean; REG-* policy activation |

**How to use this table (for the executing AI):** find your task's row → open each referenced section at its heading → read to the next heading → then re-read your task block, which will now make complete sense. If a referenced section does not exist or contradicts your task block, STOP and write the discrepancy into PROGRESS.md under "Flagged:" (Appendix B procedure) — do not improvise.

**How to use it (for the human):** when the AI reports the task done, ask it to name the spec sections from this row that defined its behavior. A correct run can answer instantly; a hallucinated run cannot.

---

*End of the implementation plan. Companion file: OLD-BOT-CLEANUP-GUIDE.md (the production bot reset procedure).*
