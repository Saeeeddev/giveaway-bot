# AGENTS.md

Orientation for every AI coding assistant (and human) working in this repo.
**Do not read the specs or the old full plan in full on every session.** Read
this file, the `PROGRESS.md` ledger, the current session in
`spec/implementation-plan.md`, and **only** the spec headings that session
lists. Optional archive: `spec/implementation-plan-full.md` (micro-tasks —
skip unless blocked).

Platform SDK details (db, api, kv/cache, tasks, endpoints) live in
[docs/tgcloud-sdk.md](docs/tgcloud-sdk.md). This file states the project rules
that are binding on top of the SDK.

## What this project is

A high-scale Telegram Giveaway Bot with **one** Telegram Mini App (Join +
Active pages in Phase 1; games later in the same app), running 100% on
Telegram Serverless (`tgcloud`): JavaScript ES modules in V8 isolates,
platform SQLite via `sdk/db`, Bot API via `sdk/api`, background work via
`sdk/tasks` + cron schedules, Mini App backend via `endpoints/`.
Phase 1 = giveaways, profile, referrals, commands, 3 languages (en/fa/ru).
Phase 2 (Game Arena) is reserved and isolated — see spec §18.

## Layout (spec 02 §3)

- `tgcloud/schema.js` — all tables as named exports (canonical listing §5.2).
- `tgcloud/handlers/` — ONE FILE PER Bot API update type, **flat** (no subdirs).
- `tgcloud/endpoints/` — Mini App backend functions, **flat**.
- `tgcloud/tasks/` — background tasks, **flat**.
- `tgcloud/lib/` — shared code; the ONLY place subdirectories are allowed
  (`i18n/`, `render/`, `giveaways/`, `wallet/`, `users/`, `channels/`, `fsm/`,
  `security/`, `text/`, `time/`, `domains/games/`).
- `miniapp/` — React 18 + TypeScript + Vite front-end (one app: `pages/join`,
  `pages/browse`, reserved `pages/arena`; only `dist/` is hosted as static).
- `scripts/` — local dev/CI tooling (never deployed).
- `tests/unit/` — `node:test` L1 suites (pure `lib/` functions, no SDK imports).
- `tgcloud.jsonc` — `static` + `schedules` config; full schedules block on push.
- `spec/`, `docs/` — read-only contract and platform reference (not deployed).

The deployed bot mirrors `tgcloud/` exactly (L16): no dead files, no stray
`.js`, deleted files must be deleted locally too.

## Runtime laws (spec 02 §4, condensed — binding)

| # | Law |
| --- | --- |
| L1 | No `setTimeout`/timers. Deferred work = `tasks.enqueue(..., { at/delay })`; task horizon is **24 h** — anything later lives in DB and is picked up by a cron sweep task. |
| L2 | A task runs **at most once**, no auto-retry. Every send inside a task is idempotent via a `kv` claim key (`sent:<job>:<id>`); retries are explicit self-enqueues. |
| L3 | One run can only enqueue a handful of tasks. Fan-out = task chaining (batch → enqueue next with cursor). |
| L4 | Cron schedules are thin scanners (< a few seconds): discover due work, enqueue per-item tasks; never do heavy work in a schedule. |
| L5 | **No foreign keys** (`.references()` won't deploy). Integrity is app-enforced + nightly orphan sweep. |
| L6 | Every DB call is **async and awaited**; raw SQL returns 0/1 booleans; use the table-bound builder. |
| L7 | No npm packages, no filesystem, no network except `sdk/fetch` at runtime. Pure-JS helpers only. |
| L8 | kv/cache: ≤64 KB per value, ≤128-char keys, TTL ≤ 30 days; `null` means missing; no `NaN/Infinity/Map/Set`. Big wizard drafts spill to the `drafts` table. |
| L9 | kv/cache reads may be stale: counters via `kv.incr`, claims via `kv.add`/`compareAndSwap` — **never read-modify-write**. |
| L10 | `getChatMember` is only trustworthy when the bot is admin. Bot-not-admin = unverifiable → re-ask. |
| L10b | Flood caps: ~1 msg/s per chat, ~20 msg/min groups, ~30 msg/s free broadcast cap; honor `retry_after` from 429s. |
| L11 | `file_id`s are persistent; getFile cap 20 MB, upload cap 50 MB (10 MB photos). Store `file_id` + `file_unique_id`; validate size at intake. |
| L12 | Rich messages (`sendRichMessage` / `editMessageText({ rich_message })`) are the ONLY way to get inside-box buttons and native tables. Never use `parse_mode`. |
| L13 | Custom emoji on buttons requires the bot owner's Premium; `lib/render/buttons.js` etc. must degrade gracefully to plain text. |
| L14 | Mini App `ctx.initData.user` is platform-verified; still enforce authorization (owner/admin/eligibility) — verification ≠ permission. |
| L15 | `tgcloud push` never migrates the DB; schema changes apply only via `npx tgcloud migrate` (separate, human-confirmed; never `--yes` on warnings). |
| L16 | Deployed state mirrors the folder exactly (deletions included); stray `.js` under `tgcloud/` is flagged. |
| L17 | Bots cannot start conversations; broadcast lists filter `started = 1` and `blocked = 0`. |
| L18 | `api.*` results are unwrapped; failures throw `BotApiError` with `.code`, `.description`, `.parameters`. Catch expected 429/403/400 in the send layer; rethrow the rest. |

## Coding conventions

- **ES modules only**; project imports by **relative path with the `.js`
  extension** (`import { t } from '../i18n/t.js'`). SDK imports by name (`sdk`,
  `sdk/db`). No imports from outside `tgcloud/` at runtime.
- **Every DB call is `await`ed.** `async/await` everywhere.
- **Timestamps are unix SECONDS integers** — never `Date.now()` milliseconds in
  stored values/scheduling. Use `sql\`(unixepoch())\`` defaults per spec §5.2.
- **All user-facing strings go through `t(lang, key, params)`**; every key must
  exist in all three catalogs (`en`, `fa`, `ru`) — the parity gate must stay
  green. No hardcoded user strings.
- **No npm packages / filesystem / network-except-`sdk/fetch` at runtime.**
- **Screens are pure functions** returning `{ blocks, replyMarkup, meta }`
  (spec §7 R1): a screen knows nothing about Telegram and is testable without
  the platform. Every new screen is registered in the screen catalog with
  fixtures.
- **Inside-box vs outside-box buttons** are distinct: inside-box =
  `RichBlockButtons` inside the rich message; outside-box = `reply_markup`
  `InlineKeyboardMarkup` below the bubble. Never mix them.
- **Idempotency contract (spec §15.2):** every side-effectful operation is
  guarded by exactly one of: unique DB constraint, guarded status `UPDATE`,
  kv/cache claim key, or kv atomic counter (`incr`). No read-then-write for
  anything that must apply once.
- **No secrets in the repo.** Tokens live in `.tgcloud/` (git-ignored) or
  `TGCLOUD_TOKEN` in CI. Never commit bot/CLI tokens; never log them.
- No TODO/FIXME, no skipped tests, no silently swallowed errors (rethrow or
  bump an `err:`/`q:` counter).
- Relative dates/locales use `Intl`; emoji-aware truncation only.

## Workflow (spec/implementation-plan.md)

- **Sessions, not micro-tasks:** execute `S1`…`S11` from
  `spec/implementation-plan.md`. Ship = **S1–S8**. S9–S11 are later.
- **Cheap reads:** never open Features / technical spec / QA / the full plan
  cover-to-cover for a session. Open only the headings listed under *Read*.
- **Prompt:** `Do session S<N> from spec/implementation-plan.md.` plus the
  token rules in that file.
- **Debug loop:** `npx tgcloud run <module> '<json5 payload>'` executes local
  code against the real platform without deploying. Use it to iterate.
- **Push** at the end of sessions that add handlers/tasks/endpoints (S2+).
  `npx tgcloud push` deploys code/config/schedules (never data); `migrate` is a
  separate human-confirmed step. `npm run deploy` is the sanctioned
  build-then-push path once the Mini App exists (S8).
- **Scope fence:** implement ONLY the modules/behaviors the current session
  lists. Do not refactor, rename, reorganize, or "improve" anything else —
  record any concern in `PROGRESS.md` under `Flagged:` instead.
- **Never delete or weaken an existing test.** Never use `--force` pushes;
  never run `migrate --yes` on warning-status changes.
- **Staging vs production:** all development targets the staging bot/folder.
  Never use the production token. Staging vs prod is which folder you push
  (`config.PHASE.STAGE` constant, not env at runtime).

## PROGRESS.md protocol

- Every task appends one row to the ledger table in `PROGRESS.md`: task id,
  status (`done` or `blocked` + why), date, files created/changed, deviations
  from spec, and anything flagged for other tasks. Never edit or delete past
  entries.
- Spec gaps / deviations are recorded as `DECISION:` entries (what spec said,
  what reality requires, chosen behavior, affected section/test id).
- Bugs found in another task's module: do NOT fix here; add
  `Flagged: <file> <issue> <suspected cause>` and open a fix task.
- After gates pass, land ONE commit: `session S<N>: <title>` (or `task X.Y`
  if using the archived micro-plan).
- If blocked (e.g. missing credentials/platform access), record
  `Blocked: session S<N>` with what was tried and the smallest safe workaround,
  commit, and stop. Never fabricate a passing gate.

## Platform SDK quick pointer

See [docs/tgcloud-sdk.md](docs/tgcloud-sdk.md) for `db`, `api`, `kv`/`cache`,
`tasks`, `EndpointError`, `BotApiError`, `ctx.initData`, and CLI commands
(`status`, `push`, `migrate`, `run`, `pull`, `webhook`, `tasks`, `add`).
