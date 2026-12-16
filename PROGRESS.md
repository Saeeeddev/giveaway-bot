# Progress ledger
Every task must append its status here. Never edit or delete past entries.

| Task | Status | Date | Notes |
| --- | --- | --- | --- |
| 0.1 | blocked (scaffold complete; staging login/push gate pending CLI token) | 2026-12-17 | Scaffold from `npm create @tgcloud/bot@latest . -- --no-git` + spec §3 layout; see details below. |
| 0.1 (re-verify) | done — already complete; all entry checks and gates re-verified green | 2026-12-17 | Second session (resume protocol step 3): full re-verification, no code changes needed; fresh gate evidence in the section at the bottom. |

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
