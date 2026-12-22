# Giveaway Bot — Short implementation plan

> **End result is unchanged:** Phase 1 bot + **one Mini App** (Join + Active
> pages; games later in the same app) as defined in `spec/01-features.md`,
> obeying laws L1–L18 in `spec/02-technical-spec (1).md`, proven by the test
> IDs in `spec/03-testing-qa.md`.
> **This file is the plan agents execute.** The old 50+ micro-task prompts live
> in `spec/implementation-plan-full.md` (reference only — do not read unless a
> session is blocked).
> **Hierarchy:** Features (WHAT) → technical spec (HOW) → QA (DONE) → this plan
> (ORDER). Specs win on conflict.

---

## Token rules (binding — this is how you stay cheap)

Do **not** read Features, the technical spec, QA, or the full plan in full on
every session. That is what burned tokens before.

**Each session, read only:**

1. `AGENTS.md` (laws L1–L18 already summarized there)
2. `PROGRESS.md` (ledger table + the latest session section)
3. **This session’s block** in this file
4. **Only the spec sections named** under *Read* (jump to the heading, stop at
   the next heading)
5. Files this session owns (create or edit)

**Never read:** `spec/implementation-plan-full.md`, `docs/tgcloud-sdk.md` (unless
the SDK call is unknown), `BMOrandom.md`, or prior PROGRESS session essays.

**Human prompt for a session** (paste this, nothing else):

```
Do session S<N> from spec/implementation-plan.md.
Read AGENTS.md, PROGRESS.md (ledger only), this session block, and only the
spec sections it lists. Do not read the full specs or implementation-plan-full.md.
Scope fence: only this session's files. Keep existing tests. Commit
`session S<N>: <title>` and append PROGRESS.md.
```

One session = one agent run = one commit.

---

## What “done” means

**Ship (working staging bot):** sessions **S1–S8**. After S8 a user can create
a giveaway, join from the channel post + Mini App, and see a fair draw with
results. That is the product in Features §3–§4.

**Later (same bot, not a different bot):** **S9** hardening, **S10** 100k/load
QA, **S11** production. Skip these until the staging bot works. They do not
change features; they prove scale and cut over prod.

Tomorrow = aim for **S1–S8** on staging. S9–S11 are extra days.

---

## Already done (do not redo)

- 0.1–1.6: scaffold, tests harness, `config.js`, `schema.js` (including
  `resultsInChannel`), parse/tz/truncate, render+send, i18n, FSM, `draw.js` +
  guards.
- **S1–S7:** domain, bot surfaces, wizard/publish, owner mgmt, join endpoints +
  conditions screen, draw/results, broadcast + admin. See `PROGRESS.md`.

S1–S7 already open Join and Browse on **one origin**
(`miniAppJoinUrl` / `miniAppBrowseUrl`). Do not invent a second Mini App.
Leftover wording/layout for that rule is in **S8** (do not rewind S1–S7).

---

## Shared rules (do not restate per session)

- Screens: pure `{ blocks, replyMarkup, meta }`; register in the catalog.
- Strings: `t(lang, key, params)` in all of en/fa/ru; parity must stay green.
- Side effects: unique constraint, guarded `UPDATE`, or `kv.add` / `incr`.
- **One Mini App:** Join `https://app<id>.tgcloud.ai/?gw=<id>` and Active
  `…/browse` are pages of the same origin (not `start_param` on `web_app`
  buttons). Phase 2 games = more routes (`/arena`), never a second Mini App.
- Broadcast lock: `kv.add` **only** at cursor 0; later chunks `kv.set`.
- Timezone: user local minus UTC; UTC 11:00 + `14:30` → `+210`.
- Channel post `Join` is a bot deep-link `?start=gw_<id>`, not a Mini App.
- Cross-posting required channels is **deferred** (D11).
- One-device line is informational (`met: true` always, D13).
- Daily token: user-local calendar day (D12).
- No `setTimeout`; no `parse_mode`; no FKs; unix seconds; `answerCallbackQuery`
  on every callback path.

---

## S1 — Remaining pure domain

**Read:** S §5.1 users/channels, §6.4, §8.8, §8.10, §18.2, §20 D6/D12/D13;
Q §3 wallet + validate + entry rows.

**Build:**
- `lib/users/{register,language,timezone}.js` — upsert on `tgId`, lang
  cache→db→`language_code`, tz + `tz:` kv.
- `lib/channels/{resolve,adminCheck,membership}.js` — L10; adapters injected.
- `lib/wallet/{ledger,tokens,stars}.js` — append-only ledger; referral
  `+1` / 5th `+3` / 10th `+6`; daily claim key; Stars `spend`/`deposit`
  throw `NOT_IMPLEMENTED`.
- `lib/giveaways/{validate,entry}.js` — limits, `resultsInChannel` enum,
  no Friends-only toggle while running; `checkConditions` array (same for
  bot and Mini App); friends-only = `referredBy` set.

**Gates:** unit tests for those rows; `npm run test-unit`; i18n-parity;
import-lint. **Out:** handlers, screens.

---

## S2 — Core bot surfaces

**Read:** F §3, §4.3–§4.7; S §6.1–§6.2, §7.2, §8.1, §8.9, §8.12.

**Build:**
- `handlers/message.js` — `/start` (incl. `ref_` / `gw_` / addchannel),
  pipeline, Main Menu (F §3 exact; Create a game disabled/coming soon).
- `handlers/callback_query.js` + `lib/callbacks/*` — grammar
  `<area>:<action>[:<id>[:<arg>]]`; always `answerCallbackQuery`; flood
  20/10s (cb) and 20/60s (cmd).
- Screens: hub, profile, stars, stats, referrals, commands, language.
- `handlers/{my_chat_member,chat_member,channel_post}.js`.
- Staging `/q` harness for `drive-bot.mjs` (see 0.2 flag).

**Gates:** H-01, H-03; F-01/F-11/F-12/F-13/F-14 bot-side. **Push** handlers
at session end (`npx tgcloud push`; no migrate unless schema changed).

---

## S3 — Create wizard + publish + sweeps

**Read:** F §4.1 A (all steps including 7c); S §8.2, §6.3, §9.4.

**Build:** FSM steps 1–7 + timezone + filters + draft review + launch.
- Step 1: forward / `@username` / `t.me` / `-100…`; bot must be admin.
- Step 2: ≤10 required subs; **no** cross-post.
- Step 3: post text+entities+media; spill >50KB to `drafts`.
- Steps 4–5: winners 1–1000; schedule; tz sub-dialog.
- Step 6: button text ≤40 + colour; channel Join = `t.me/<bot>?start=gw_<id>`.
- Step 7 + 7c: by time / by count (`fallbackAt` +90d); Results in channel
  default `separate_post`.
- Draft review: four tables; Daily token / Friends only toggles.
- `tasks/publishGiveaway.js` — `sent:publish:<id>`; scheduled = **not**
  enqueued beyond 24h (sweep publishes).
- `tasks/{sweepDueGiveaways,sweepStaleWizards,orphanSweep}.js` +
  `tgcloud.jsonc` `schedules`. Fourth sweep scan: `verifying AND
  drawRetryAt <= now-600` (crash retry). Sweeps are thin (L4).

**Gates:** H-04/05/08/09/10; K-01/02/09/10/12; F-02 core. Catalog fixtures
for every new screen.

---

## S4 — Owner management

**Read:** F §4.1 B + Edit + Link trackers; S §8.3–§8.5, §8.7, §15.1.

**Build:** My Giveaways (5/page); manage card; Link trackers; Edit with
optimistic `version`; no Friends-only toggle once running; in-place channel
post edit; Cancel (guarded status); bot-kicked owner DM ladder.

**Gates:** F-05/06/10/17; H-06.

---

## S5 — Join (bot + endpoints)

**Read:** F §4.1 C; S §8.6, §8.8, §12.2–§12.3.

**Build:**
- Conditions screen; Join `web_app` URL `/?gw=<id>`; Check again invalidates
  `subs:` memo.
- Endpoints: `getGiveaway`, `verifyTask`, `joinGiveaway`, `getMyStatus`,
  `claimDailyToken`. Server re-checks all conditions. Codes:
  `NOT_ELIGIBLE` / `ALREADY_JOINED` / `GIVEAWAY_ENDED` / `CAPTCHA_LOCKED`.
- Captcha ≤5 then 10 min; `uq_participant`; Friends only; referral `reft:`
  once; live post count debounce.

**Gates:** H-02; E-01..E-07; F-04 bot-side; concurrent join = one row.

---

## S6 — Draw + results

**Read:** S §9.1 (WHERE verbatim), §9.2, §9.5, §9.7; Q §7.2.

**Build:** `drawGiveaway` (step 0 delete unverified winners, then claim
including verifying-retry branch, commit-then-reveal, `fisherYatesSample`);
`verifyWinners` (25/run, same-seed redraw); publish per `resultsInChannel`;
fingerprint + seed in results; winner/owner DMs via paced worker shape.
Use existing `lib/security/draw.js`.

**Gates:** K-03..K-06, K-09b, K-11; F-03/07/08/09.

---

## S7 — Broadcast + admin

**Read:** S §10.1 (start-only lock), §11, §17.

**Build:** `broadcastChunk` batch 25, self-chain, 429 same cursor;
`lock:broadcast` add only at cursor 0. Admin 6 screens + roles +
append-only audit. Daily health sweep 03:00 UTC.

**Gates:** K-07/K-08; F-15/F-16. Saturation 10k can wait for S10.

---

## S8 — One Mini App, two pages (ship)

**Read:** F §4.2; S §2.2, §12.1–§12.4, §18 item 6, §20 D2/D3/D15.

**S1–S7 leftovers (do here, do not reopen S1–S7):**
- Comments/docs that still say “two Mini Apps” / “Active Giveaways Mini App
  URL” in `config.js` (`miniAppBrowseUrl` / `miniAppJoinUrl`) and screen
  comments: rename to **pages of one Mini App**.
- Conditions `Join` uses `web_app:` while Main Menu Active uses `webApp:` —
  make both match whatever `lib/render/buttons.js` actually emits (one
  Mini App origin either way).
- BotFather / `lib/botSetup.js`: **one** Mini App; menu button → `/browse`;
  never register a second Mini App.

**Build:**
- Vite React `miniapp/` as **one SPA**:
  - `src/app/` — router, Telegram.WebApp, theme, i18n
  - `src/pages/join/` — Join visual shell (**own CSS**)
  - `src/pages/browse/` — Active visual shell (**own CSS**; inline detail,
    no second Mini App)
  - `src/pages/arena/` — Phase 2 reserved Coming-soon stub (empty game UI)
  - `src/shared/` — condition list, tasks, join, tokens
- Routes: `/` Join from `?gw=<id>` (`start_param` only for `?startapp=`);
  `/browse`; `/arena` stub.
- Endpoints still missing: `listActiveGiveaways`, `setLanguage`.
- RTL/theme; Phase-1 bundle ≤150KB gz (arena chunk lazy, not in budget);
  fix `tgcloud.jsonc` `static.source` vs `miniapp/dist/` (standing 8.1 flag).

If this session is too large, split **S8a** (scaffold + leftover URL/comment
fix + botSetup + arena stub) then **S8b** (Join + Browse pages + remaining
endpoints). Same gates. Do not invent a second Mini App.

**Gates:** W-01..W-09; E-08/E-09; `npm run deploy` path works on staging.

**After S8: staging bot is the product.** Stop here for “tomorrow”.

---

## S9 — Hardening (after ship)

**Read:** S §16, §18, §19; Q §11–§13.

Import-lint full; SEC-01..09; 3-lang render battery; migrate rehearsals
M-01..M-08; chaos D-01..D-07. No new features.

---

## S10 — Full QA (after ship)

**Read:** Q §6–§9, §15.

Seed matrix, F-01..F-18, batteries, S-01..S-08 load, Mini App pages final
(one origin; Join + Browse).
`scripts/capacity-model.mjs` for §14.1. Do **not** invent Telegram latencies.

---

## S11 — Production (last)

**Read:** Q §15; old-bot cleanup guide if present.

New production bot folder; **never** `/deletebot` on the live bot; smoke R3;
48h watch. Staging stays the default until this session.

---

## Operator cheat sheet

| Goal | Run |
| --- | --- |
| Working staging bot | S1 → S8 in order |
| Same bot, proven at scale | then S9 → S10 |
| Replace BMOrandom in prod | then S11 |

If a session is too big for one context window, split **inside** the session
(e.g. S3a steps 1–3, S3b 4–7+publish) but keep the same spec refs and gates.
Do not invent new product scope.
