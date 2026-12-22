# 02 — Technical Specification

> **Project:** High-scale Telegram Giveaway Bot + 1 Mini App (two pages in Phase 1; games later in the same app), Game Arena reserved (Phase 2)
> **Source docs:** `spec/01-features.md` (product), [Bot API reference](https://core.telegram.org/bots/api) (Bot API 10.5, 22 Nov 2026), [Bots platform page](https://core.telegram.org/bots#replace-entire-websites), [Mini Apps guide](https://core.telegram.org/bots/webapps), [TG-13 blog post](https://telegram.org/blog/welcome-messages-buttons-TG-13) (25 Aug 2026; buttons-in-messages announced here — Rich Messages themselves shipped in Bot API 10.1 on 11 Jun 2026, `RichBlockButtons` on 24 Aug 2026), [Telegram Serverless guide](https://core.telegram.org/bots/serverless) (tgcloud runtime), [Bot FAQ](https://core.telegram.org/bots/faq) (rate limits)
> **File locations:** this contract lives at `spec/02-technical-spec (1).md`. Companion files: `spec/01-features.md`, `spec/03-testing-qa.md`, `spec/implementation-plan.md` (agents execute this). Archive: `spec/implementation-plan-full.md`.
> **Status:** v1.0 — engineering-ready
> **Scale target:** 100,000 monthly active users (MAU), ~25,000 DAU on peak days

---

## Table of contents

1. [Architecture decision & why](#1-architecture-decision--why)
2. [Technology stack](#2-technology-stack)
3. [Project layout (tgcloud)](#3-project-layout-tgcloud)
4. [Core platform constraints and the laws we code by](#4-core-platform-constraints-and-the-laws-we-code-by)
5. [Domain model & database schema](#5-domain-model--database-schema)
6. [Update flow, routing & FSM](#6-update-flow-routing--fsm)
7. [UI rendering engine (Rich Messages, tables, buttons)](#7-ui-rendering-engine-rich-messages-tables-buttons)
8. [Feature engineering specs (per feature)](#8-feature-engineering-specs-per-feature)
9. [The draw function (provably fair winner selection)](#9-the-draw-function-provably-fair-winner-selection)
10. [Broadcast function](#10-broadcast-function)
11. [Admin access & control plane](#11-admin-access--control-plane)
12. [Mini App (one Web App, two pages): frontend + endpoints](#12-mini-app-one-web-app-two-pages-frontend--endpoints)
13. [Internationalization (FA/EN/RU + RTL)](#13-internationalization-faenru--rtl)
14. [Scaling & capacity plan for 100k MAU](#14-scaling--capacity-plan-for-100k-mau)
15. [Reliability, errors, retries, idempotency](#15-reliability-errors-retries-idempotency)
16. [Security & privacy](#16-security--privacy)
17. [Observability & ops runbook](#17-observability--ops-runbook)
18. [Phase 2 isolation (Game Arena)](#18-phase-2-isolation-game-arena)
19. [Deployment & CI/CD](#19-deployment--cicd)
20. [Open decisions (TBD carried from features file)](#20-open-decisions-tbd-carried-from-features-file)

---

## 1. Architecture decision & why

**Decision: the bot backend runs 100% on Telegram Serverless (tgcloud).** No VPS, no Docker, no cloud functions provider, no webhook server to harden. The Serverless guide (https://core.telegram.org/bots/serverless) is the governing document for every runtime rule in this spec.

Rationale, tied to the product:

- **We are update-driven.** A giveaway bot's whole workload is reacting to Telegram updates (button taps, `/start`, channel posts, `chat_member` changes) and doing work later (scheduled draws, broadcasts, fallback sweeps). Serverless is built exactly around *handlers → reply* and *tasks → later*; the mental model maps 1:1 to our features.
- **Zero servers to keep alive at 100k MAU.** The platform scales invocations automatically; a viral giveaway that dumps 20 updates/second on us is absorbed by isolated V8 invocations, not by a box we sized wrong.
- **The database travels with the bot.** SQLite-backed store, Drizzle-like DSL, reviewed migrations. Our data (users, giveaways, participants, tokens) is exactly the "per-user state + counters" shape it is designed for.
- **The Mini App is hosted and called in-platform.** One static origin (`https://app<app_id>.tgcloud.ai/`) serves every page (Join, Active, later Games). `Telegram.WebApp.Serverless.call()` reaches our `endpoints/` with the user's `initData` **already verified by the platform before our code runs**. That deletes an entire authentication subsystem (and a class of security bugs) from our scope.
- **Official support for rich bot UI.** The feature file demands "native Telegram tables", colored inside-box buttons and collapsible sections — these are Bot API **Rich Messages** (`sendRichMessage`, `RichBlockTable`, `RichBlockDetails` from Bot API 10.1 / 10.2; `RichBlockButtons` from the 24 Aug 2026 Bot API update announced with TG-13). Telegram Serverless exposes every current *and future* Bot API method through `api.<method>()` with no SDK update required.

**What we deliberately do NOT build:** custom webhook endpoints, user-session JWTs for the web apps, a separate DB server, a queue service, cron servers, file storage. All of these exist inside the platform (`handlers/`, verified `initData`, `db`, `tasks` + schedules, `InputFile`/`getFileContent`).

**One bot, one project.** Phase 2 (Game Arena) is the *same bot and the same database*, but a strictly isolated domain module tree (`lib/domains/games/`) so it can be added with zero refactoring of giveaways/wallet (see §18).

### 1.1 Language & runtime summary

| Layer | Choice | Why |
| --- | --- | --- |
| Bot backend | **JavaScript (ES modules)** on Telegram Serverless (V8 isolate) | The only language the platform runs; fast isolated invocations next to the Bot API |
| Database | Platform-managed SQLite, accessed via `sdk/db` (Drizzle-like DSL) | Ships with the bot; every call is `await`ed; no foreign keys (see §5.2) |
| Bot API access | `sdk/api` — `api.<method>(params)` | All Bot API methods, snake_case params, results unwrapped, errors as `BotApiError` |
| Background work | `sdk/tasks` (`tasks.enqueue`) + schedules (cron in `tgcloud.jsonc`) | Draws, broadcasts, sweeps, reminder-type jobs |
| Fast scratch state | `cache` imported from `sdk` (30-day max TTL, LRU-ish) | Flood control, rate-limit locks, membership-check memo |
| Durable key-value | `kv` imported from `sdk` (persistent, atomic ops) | FSM dialogs, wizard drafts, distributed locks |
| Mini App frontend | **React 18 + Vite** (one build, two Phase-1 routes; games later) | SPA hosted by the platform; `spa: true` serving; zero backend of our own |
| Mini App ↔ backend | `Telegram.WebApp.Serverless.call('endpoint', input, cb)` | Init data verified by platform; no public API surface to protect |
| External HTTP | `sdk/fetch` (streamable, 30 MB cap) | News/notifications integrations if needed |
| Version control & deploy | Git + `npx tgcloud push` / `migrate` (two-step, atomic) | Optimistic concurrency; push never migrates data |

Node.js 18+ is required only on dev machines (CLI); at runtime there are no npm packages, no filesystem, no `setTimeout`.

---

## 2. Technology stack

### 2.1 Backend (tgcloud modules)

- **Language:** JavaScript, ES modules, relative imports **with `.js` extension** (`import { x } from '../lib/util.js'`). No npm packages at runtime.
- **Style:** `async/await` everywhere; every `db` call is awaited; no globals mutation across invocations (V8 isolates may be reused but must not carry state).
- **Lint/format:** ESLint + Prettier on dev machines (not deployed); CI runs `npx tgcloud status` to catch sync drift.
- **Testing:** see `03-testing-qa.md`; unit tests run with `node:test` locally for pure `lib/` logic; integration tests use `npx tgcloud run` against real platform resources.

### 2.2 Frontend (one Mini App, two Phase-1 pages)

- **React 18 + TypeScript + Vite.** One build output (`dist/`), one BotFather Mini App, routes on the platform host:
  - `/` → **Join Giveaway Page**. A `web_app` button opens the HTTPS URL in `WebAppInfo`; Telegram does **not** put `start_param` on that launch path (`start_param` is documented for `?startapp=` direct links and attachment-menu links). The Join button therefore opens `https://app<app_id>.tgcloud.ai/?gw=<id>`. The page reads `giveawayId` from that query string. If the Mini App was instead opened by a direct link, `start_param=gw_<id>` is accepted as a fallback.
  - `/browse` → **Active Giveaways Page** (opened from the Main Menu button and the bot menu button).
  - `/arena` (and later `/game/:id`) → **Phase 2 Game Arena pages**. Phase 1 ships a reserved empty folder plus a Coming-soon stub so Join/Browse CSS never lives in a games tree.
- **Styling:** each page has its own CSS (Join and Browse look different). Shared tokens bind to `Telegram.WebApp.themeParams`. No heavy UI framework — the bundle must stay small (see §12.4 budget). Game pages lazy-load so they do not count against the giveaway 150 KB budget until Phase 2.
- **Telegram SDK:** include `telegram-web-app.js` per the Mini Apps docs; use `Telegram.WebApp.Serverless.call` for every backend call.
- **i18n:** messages mirrored from the backend catalogs (§13), `dir="rtl"` applied when language is `fa`.
- **tgcloud.jsonc static block:** `{ "source": "dist", "spa": true, "immutable": ["/assets/*"] }`. No `X-Frame-Options` headers (Mini Apps render in an iframe). Do not place files under `/api/` (that namespace serves endpoints).

### 2.3 BotFather setup checklist (one-time)

1. Create the bot; turn on **Serverless** (BotFather → bot → Serverless) → receive CLI access token (form `app<id>:<secret>`).
2. Set the bot's **menu button** to open the Mini App Active page (`setChatMenuButton` with `menu_button` of type `web_app` URL `/browse` — call once from `lib/botSetup.js` invoked via `npx tgcloud run`).
3. Set commands (localized, `setMyCommands` with `language_code` scopes): `/start`, `/menu`, `/giveaways`, `/profile`, `/language`, `/help` (+ admin-only `/admin` in the `chat` scope for admins).
4. Owner must have **Telegram Premium** → enables `icon_custom_emoji_id` on buttons and `RichTextCustomEmoji` in rich texts, per the Bot API field docs. Custom emoji come from the `tgiosicons` pack (`t.me/addemoji/tgiosicons`).
5. Configure **one** Mini App in BotFather from the address `npx tgcloud push` prints. Do not register two Mini Apps. Join buttons add `?gw=<id>` to that origin; Active / menu button use `/browse`. Phase 2 will add `/arena` on the same origin.
6. Keep the **bot API token** and **CLI token** out of the repo; the CLI stores credentials in `.tgcloud/` (git-ignored) or `TGCLOUD_TOKEN` in CI.

---

## 3. Project layout (tgcloud)

Per the Serverless guide's anatomy rules — `handlers/`, `endpoints/`, `tasks/` are **flat**, `lib/` may nest:

```
giveaway-bot/
├─ tgcloud/
│  ├─ schema.js                  # all tables (single file, named exports)
│  ├─ handlers/                  # one file per Bot API update type (flat)
│  │  ├─ message.js              # /start, /menu, /giveaways, /profile, /language, /help, /admin, wizard free-text input
│  │  ├─ callback_query.js       # all inside-box + outside-box button taps (router by callback_data)
│  │  ├─ my_chat_member.js       # bot added/removed from channel/group (admin rights changes)
│  │  ├─ chat_member.js          # user join/leave in required channels (membership cache invalidation)
│  │  └─ channel_post.js         # giveaway post published confirmation / post deleted detection
│  ├─ endpoints/                 # Mini App backend (flat)
│  │  ├─ getGiveaway.js          # details + conditions + task checklist state (Join page)
│  │  ├─ joinGiveaway.js         # register participant, grant first token (idempotent)
│  │  ├─ verifyTask.js           # verify one task (subscription/captcha/boost) for a user
│  │  ├─ listActiveGiveaways.js  # cards for Active Giveaways page
│  │  ├─ getMyStatus.js          # token balance, invite link, daily-token claim state
│  │  ├─ claimDailyToken.js      # daily return-visit token (idempotent per user-local calendar day, D12)
│  │  ├─ getProfile.js           # Stars balance + stats
│  │  ├─ getReferrals.js         # referral link + invited count
│  │  └─ setLanguage.js          # language switch from Mini App (mirrors bot state)
│  ├─ tasks/                     # background work (flat)
│  │  ├─ drawGiveaway.js         # THE draw function (§9) — draws, verifies, publishes
│  │  ├─ publishGiveaway.js      # post to channel at scheduled time, flip to running
│  │  ├─ verifyWinners.js        # post-draw eligibility re-check of winner set
│  │  ├─ broadcastChunk.js       # self-re-enqueueing broadcast worker (§10)
│  │  ├─ adminBroadcast.js       # admin-initiated broadcast (chunked, same worker)
│  │  ├─ updateParticipantCount.js # live participant counter on the channel post button
│  │  ├─ sweepDueGiveaways.js    # cron: find time-due / target-reached / fallback-due giveaways
│  │  ├─ sweepStaleWizards.js    # cron: expire drafts and stuck FSM states
│  │  └─ orphanSweep.js          # cron: LEFT JOIN sweep for child rows (no FKs, §5.2)
│  ├─ lib/                       # shared code (nested allowed)
│  │  ├─ i18n/                   # en.js, fa.js, ru.js catalogs + t.js loader
│  │  ├─ render/                 # rich-block builders: table.js, buttons.js, details.js, banner.js
│  │  ├─ giveaways/              # domain layer: create.js, validate.js, entry.js, draw.js, edit.js, cancel.js
│  │  ├─ wallet/                 # tokens.js (grant/spend/audit), stars.js (Phase-2 hooks only)
│  │  │  └─ ledger.js            # double-entry style append-only token ledger
│  │  ├─ users/                  # register.js (upsert), language.js, timezone.js
│  │  ├─ channels/               # resolve.js (@username/link/ID/forward), adminCheck.js, membership.js
│  │  ├─ fsm/                    # wizard.js + steps/ (kv-backed finite-state machine, §6.3)
│  │  ├─ security/               # guards.js (admin gate, flood control, idempotency keys)
│  │  │  └─ draw.js              # RNG seeding + Fisher-Yates (§9)
│  │  ├─ telegram/               # send.js — the only Bot API send/edit wrappers (L18)
│  │  ├─ callbacks/              # per-area callback routers (menu/gw/wiz/lang/adm/nav)
│  │  ├─ broadcast/              # workerCore.js shared paced-send helper (§10)
│  │  ├─ text/                   # parse.js (timezone phrases, number parsing), truncate.js
│  │  ├─ time/                   # tz.js (user timezone from "14:30" answer, DST-safe)
│  │  ├─ domains/games/          # PHASE 2 ONLY — isolated arena module (§18; empty now)
│  │  ├─ admin.js                # admin roster, audit log writer, admin command router
│  │  ├─ botSetup.js             # one-time setChatMenuButton / setMyCommands via tgcloud run
│  │  └─ config.js               # constants: limits, emoji IDs, banner file_id, timeouts
│  └─ schema.js                  # canonical tables (same file as the top of this tree)
├─ miniapp/                      # the front-end project (Vite) — root is ours, only tgcloud/ deploys
│  ├─ src/…                      # one React app: pages/join, pages/browse, pages/arena (P2 reserved), shared/
│  └─ dist/                      # build output, referenced by tgcloud.jsonc "static"
├─ tgcloud.jsonc                 # { "static": {...}, "schedules": {...} }
├─ package.json                  # deploy/build/test scripts only
└─ spec/01-features.md, spec/02-technical-spec (1).md, spec/03-testing-qa.md, spec/implementation-plan.md (+ implementation-plan-full.md archive)
```

Handler coverage is minimal on purpose: the platform wakes the bot **only for update types whose handler exists** (webhook `allowed_updates` is kept in sync by `npx tgcloud webhook sync`). We add no handler we don't use — an update type without a handler is ignored without cost.

---

## 4. Core platform constraints and the laws we code by

Every function in this codebase must obey these rules. They are not style preferences; they are the Serverless runtime contract.

| # | Law | Consequence in our code |
| --- | --- | --- |
| L1 | **No `setTimeout`/timers.** "Later" always means a task. | Every deferred action is `tasks.enqueue(..., { at/delay })`; the task queue horizon is **24 h** — anything further out lives in the DB and is picked up by a cron sweep (§9.4) |
| L2 | **A task runs at most once; no auto-retry.** A blind restart could double-send. | All sends inside tasks are **idempotent** via `kv` claim keys (`sent:<job>:<id>`); retries are explicit self-enqueues with attempt counters (§15) |
| L3 | **`enqueue` cannot be spammed from one run.** A single run can enqueue only a handful of tasks. | Fan-out happens by **task chaining**: a task sends its batch, then enqueues the *next* task with the cursor (broadcast §10, winner verification §9.5) |
| L4 | **Schedules tick one-at-a-time per bot; missed ticks are skipped, not queued.** | Cron tasks are thin scanners (≤ a few seconds) that only *discover* due work and enqueue per-item tasks; heavy work never runs inside a schedule |
| L5 | **No foreign keys.** `.references()` won't deploy. | Integrity is enforced in `lib/` domain functions + nightly `orphanSweep.js` (§5.2) |
| L6 | **Every db call is async**; raw SQL rows come back in raw mode (booleans are 0/1). | All queries via the table-bound builder (which converts modes); `db.all(sql\`...\`)` only for analytics; code never assumes sync db |
| L7 | **No npm packages, no filesystem, no network except `sdk/fetch`.** | Pure-JS helpers only; base64url encode/decode, date math, Fisher-Yates, CRC — all written in `lib/` |
| L8 | **kv/cache: ≤64 KB per value, ≤128-char keys, TTL ≤ 30 days; `null` means missing; no `NaN/Infinity/Map/Set` in values.** | FSM states and drafts are trimmed; big drafts go to a DB table instead |
| L9 | **A kv read may be a moment stale; consistent reads are rate-limited.** | Membership checks and counters use `kv.incr` (atomic) not read-modify-write; anything that must be exact (joins, draws) is guarded by `kv.compareAndSwap` claims |
| L10 | **`getChatMember` is only guaranteed to work if the bot is admin.** | The wizard only accepts channels where the bot is admin (checked at add time); membership re-checks treat "bot not admin" as *unverifiable* and re-ask the user |
| L10b | **Flood limits (FAQ):** ~1 msg/s per chat, ~20 msg/min in groups, **~30 msg/s broadcast cap** (free) — paid broadcast up to 1000 msg/s requires ≥100k Stars balance **and ≥100k MAU**, costing 0.1 Stars/message | Broadcast worker paces itself below caps and honors `retry_after` from 429s (§10); we do NOT plan on paid broadcast for launch (free tier is enough, §14) |
| L11 | **`file_id`s are persistent**, `getFile` download cap 20 MB, bot upload cap 50 MB (10 MB photos) | Media posts are stored as `file_id` + `file_unique_id` (never re-download on redraw); wizard validates size at intake |
| L12 | **Rich messages are the ONLY way to get inside-box buttons / native tables.** | All bot UI is `sendRichMessage`/`editMessageText({ rich_message })` via `lib/render/` (§7) |
| L13 | **Custom emoji on buttons requires bot owner Premium** (or Fragment username) | We rely on the owner having Premium (feature file §2); if ever lost, `lib/render/buttons.js` degrades gracefully (plain text buttons) |
| L14 | **Mini App calls are platform-verified.** `ctx.initData.user` is trustworthy; there is no public API surface. | Endpoints never re-implement auth, but MUST still enforce authorization (owner/admin/eligibility) because verification ≠ permission (§12.3, §16) |
| L15 | **push never migrates the DB; migrate is a separate, human-confirmed step.** | Schema changes ship in the same commit as code, applied via `npx tgcloud migrate` in release runbook (§19) |
| L16 | **Deployed state mirrors the folder exactly** (deletions included); stray `.js` files under `tgcloud/` are flagged. | No dead modules; `npx tgcloud status` in CI |
| L17 | **Bots can't start conversations**; a user must have started the bot. | Broadcast lists are filtered to users with an existing private chat (first `/start` sets `users.started = 1`) |
| L18 | **`api` results are unwrapped; `{ ok: false }` throws `BotApiError`** with `.code`, `.description`, `.parameters.retry_after`, `.parameters.migrate_to_chat_id`. | All sends go through `lib/telegram/send.js` wrappers that catch expected codes (400 message-deleted, 403 blocked, 429) and rethrow the rest (§15) |

---

## 5. Domain model & database schema

### 5.1 Entity overview

```
users ──< participants >── giveaways ──< giveaway_channels (required subs)
  │                              │
  │                              ├──< winners
  │                              ├──< tasks_state (per-participant task completion)
  ├──< user_channels (admin rights snapshot)
  ├──< referrals (referred_by)
  ├──< token_ledger (append-only)
  └──< admin_audit
```

### 5.2 schema.js (full listing)

Design notes: **no foreign keys** (L5) — integrity is application-enforced and swept nightly. All timestamps are **unix seconds INTEGER** (Bot API convention; `Date.now()` is milliseconds — never use it). `mode: 'timestamp'` columns convert to `Date` objects for display formatting.

```js
// tgcloud/schema.js
import { table, integer, text, boolean, json, index, unique, uniqueIndex, sql } from 'sdk/db';

// ── Users ────────────────────────────────────────────────────────────────
export const users = table('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tgId: integer('tg_id').notNull().unique(),              // Telegram user id
  lang: text('lang').notNull().default('en'),              // 'fa' | 'en' | 'ru'
  tzOffsetMin: integer('tz_offset_min'),                   // minutes from UTC (from "14:30" answer)
  isPremium: boolean('is_premium').default(false),
  started: boolean('started').default(false),             // has opened the bot (L17 broadcast filter)
  blocked: boolean('blocked').default(false),             // set on 403 from sendMessage
  referredBy: integer('referred_by'),                      // users.id (NO FK — app-enforced)
  referralCode: text('referral_code').unique(),            // base64url(6) for t.me/<bot>?start=ref_<code>
  accountLevel: integer('account_level').default(0),      // for `Account level` filter (TBD source — see §20)
  starsBalance: integer('stars_balance').notNull().default(0), // Phase-2 hook, displayed in Profile
  lastSeen: integer('last_seen', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
}, (t) => ({
  tgIdx: index('idx_users_tg').on(t.tgId),
  refIdx: index('idx_users_ref_by').on(t.referredBy),
}));

// ── Channels / chats the bot knows about ────────────────────────────────
export const channels = table('channels', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tgChatId: integer('tg_chat_id').notNull(),               // -100… id
  username: text('username'),                              // without @, nullable for private chats
  title: text('title').notNull(),
  type: text('type').notNull().default('channel'),          // 'channel' | 'chat' (group)
  isBotAdmin: boolean('is_bot_admin').default(false),       // refreshed by my_chat_member
  lastVerifiedAt: integer('last_verified_at', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
}, (t) => ({
  tgIdx: uniqueIndex('uq_channels_tgid').on(t.tgChatId),
}));

// which user administers which channel (creator picks from "previously connected")
export const userChannels = table('user_channels', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),                    // users.id
  channelId: integer('channel_id').notNull(),              // channels.id
  role: text('role').notNull().default('owner'),           // owner | admin (from getChatMember)
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
}, (t) => ({
  uq: unique('uq_user_channel').on(t.userId, t.channelId),
  userIdx: index('idx_uc_user').on(t.userId),
}));

// ── Giveaways ────────────────────────────────────────────────────────────
export const giveaways = table('giveaways', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  ownerId: integer('owner_id').notNull(),                  // users.id
  channel: integer('channel_id').notNull(),                // channels.id — where it runs/posts
  status: text('status').notNull().default('draft'),        // draft|scheduled|running|verifying|finished|cancelled
  // post
  postMedia: json('post_media'),                            // { file_id, file_unique_id, type, caption? }
  postText: text('post_text'),                              // raw text (entities preserved separately)
  postEntities: json('post_entities'),                     // MessageEntity[] to preserve formatting
  // button
  joinBtnText: text('join_btn_text').notNull().default('Join'),   // ≤ 40 chars (validated)
  joinBtnStyle: text('join_btn_style').notNull().default('default'), // 'green'|'blue'|'red'|'default'
  // results
  winnerCount: integer('winner_count').notNull().default(1),        // 1..1000 (validated)
  endCondition: text('end_condition').notNull().default('by_time'),  // 'by_time' | 'by_count'
  endAt: integer('end_at'),                                // unix seconds (by_time)
  targetCount: integer('target_count'),                     // by_count
  fallbackAt: integer('fallback_at'),                       // created+90d for by_count giveaways (L1/§9.4)
  resultsInChannel: text('results_in_channel').notNull().default('separate_post'), // 'separate_post' | 'reply_to_post' | 'edit_original'
  // filters
  captchaOn: boolean('captcha_on').notNull().default(true),
  premiumOnly: boolean('premium_only').notNull().default(false),
  minAccountLevel: integer('min_account_level'),
  channelBoosts: integer('channel_boosts'),                 // required boost count (filter)
  countries: json('countries'),                             // ISO-3166 alpha-2 allowlist
  profileFilters: json('profile_filters'),                   // reserved JSON (TBD §20)
  // tokens
  dailyTokenOn: boolean('daily_token_on').notNull().default(true),
  friendsOnlyOn: boolean('friends_only_on').notNull().default(false),
  // timing
  scheduledAt: integer('scheduled_at'),                     // publish time (null = right away)
  publishedAt: integer('published_at', { mode: 'timestamp' }),
  publishedMessageId: integer('published_message_id'),       // in `channel`
  drawState: json('draw_state'),                             // §9: { phase, seed, commitHash, startedAt }
  drawRetryAt: integer('draw_retry_at'),                      // unix seconds of the last verifying-claim (retry grace, §9.1)
  participantsCount: integer('participants_count').notNull().default(0), // denormalized counter
  tokensCount: integer('tokens_count').notNull().default(0),           // denormalized counter
  version: integer('version').notNull().default(0),          // optimistic locking for edits (§8.7)
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
}, (t) => ({
  ownerIdx: index('idx_gw_owner').on(t.ownerId, t.status),
  statusIdx: index('idx_gw_status').on(t.status, t.endAt),   // sweep scan (§9.4)
  pubIdx: index('idx_gw_pub').on(t.publishedAt),
}));

// required subscriptions for a giveaway (≤ 10, enforced in lib/giveaways/validate.js)
export const giveawayChannels = table('giveaway_channels', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  giveawayId: integer('giveaway_id').notNull(),
  channelId: integer('channel_id').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
}, (t) => ({
  uq: unique('uq_gw_channel').on(t.giveawayId, t.channelId),
}));

// ── Participation ────────────────────────────────────────────────────────
export const participants = table('participants', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  giveawayId: integer('giveaway_id').notNull(),
  userId: integer('user_id').notNull(),                    // users.id
  tasks: json('tasks'),                                     // { captcha: 'done', sub_123: 'done', … }
  deviceFp: text('device_fp'),                               // hash for 'one device one entry' (§8.10)
  joinedAt: integer('joined_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
}, (t) => ({
  uq: unique('uq_participant').on(t.giveawayId, t.userId),   // THE join idempotency guard
  gwIdx: index('idx_part_gw').on(t.giveawayId, t.id),        // draw scan (id order = stable draw input)
}));

export const winners = table('winners', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  giveawayId: integer('giveaway_id').notNull(),
  userId: integer('user_id').notNull(),
  rank: integer('rank').notNull(),                          // 1..winnerCount
  verified: boolean('verified').notNull().default(false),
  removedReason: text('removed_reason'),                     // if disqualified post-draw
  drawnAt: integer('drawn_at', { mode: 'timestamp' }),
}, (t) => ({
  uq: unique('uq_winner').on(t.giveawayId, t.userId),
  gwIdx: index('idx_win_gw').on(t.giveawayId, t.rank),      // results listing in rank order
}));

// ── Tokens (append-only ledger; balances are denormalized) ──────────────
export const tokenLedger = table('token_ledger', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  giveawayId: integer('giveaway_id'),
  reason: text('reason').notNull(),                          // join|daily|referral|referral_bonus|admin_grant
  amount: integer('amount').notNull(),                       // +1/+2/+5 deltas
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
}, (t) => ({
  userIdx: index('idx_tl_user').on(t.userId, t.createdAt),
}));

// ── Referrals ────────────────────────────────────────────────────────────
export const referrals = table('referrals', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  referrerId: integer('referrer_id').notNull(),             // users.id
  invitedId: integer('invited_id').notNull(),               // users.id
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
}, (t) => ({
  uq: unique('uq_referral').on(t.invitedId),                 // one attribution ever
  refIdx: index('idx_ref_referrer').on(t.referrerId),
}));

// ── Admin (control plane, §11) ───────────────────────────────────────────
export const admins = table('admins', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  tgId: integer('tg_id').notNull().unique(),                 // Telegram id, NOT users.id (admins may not be bot users)
  role: text('role').notNull().default('operator'),          // 'super' | 'operator' | 'support'
  addedBy: integer('added_by'),                              // users.id of adder
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
}, (t) => ({
  tgIdx: index('idx_admins_tg').on(t.tgId),
}));

export const adminAudit = table('admin_audit', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  adminTgId: integer('admin_tg_id').notNull(),
  action: text('action').notNull(),                          // broadcast_sent|giveaway_cancel|user_block|…
  payload: json('payload'),
  createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
}, (t) => ({
  adminIdx: index('idx_audit_admin').on(t.adminTgId, t.createdAt),
}));

// ── Wizard drafts that exceed kv's 64 KB value budget (post + entities) ──
export const drafts = table('drafts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  giveawayId: integer('giveaway_id'),                        // linked once created (draft stage 2)
  step: text('step').notNull(),                              // FSM step name
  data: json('data'),                                        // wizard payload (post, channels, etc.)
  updatedAt: integer('updated_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
}, (t) => ({
  userIdx: unique('uq_draft_user').on(t.userId),
}));
```

> **Note:** the listing above is the canonical schema — the committed `schema.js` must match it exactly. The QA document's migration test battery (§R2) verifies this by deploying it to the staging bot and running `npx tgcloud migrate --dry-run` expecting **zero pending changes**.

### 5.3 Index strategy (why these)

- `uq_participant (giveawayId, userId)` — the **unique constraint is the race-condition killer**: two taps of `Join` arriving simultaneously both attempt insert; one wins, the loser takes `onConflictDoNothing` → re-reads status and renders "already joined". No locking needed.
- `idx_gw_status (status, endAt)` — the sweep scan (§9.4) reads `status='running' AND endAt <= now` in one index hit, then `status='scheduled' AND scheduledAt <= now` for publish sweeps.
- `idx_users_ref_by` — referral counters (`Per friend` tokens: +1, 5th +2 more, 10th +5 more) computed via `db.$count(referrals, eq(referrals.referrerId, uid))` with a `cache.incr` memo (30-min TTL) — never a table scan per tap.
- `idx_part_gw (giveawayId, id)` — the draw's input cursor (§9.2) pages participants in **insertion order** which is the canonical, replay-stable ordering for the commitment (same input order ⇒ same seed ⇒ same winners).

### 5.4 kv & cache keys

| Key pattern | Store | TTL | Purpose |
| --- | --- | --- | --- |
| `fsm:<tgId>` | kv | 24 h | Wizard/dialog state (step + small payload); big payloads spill to `drafts` table |
| `draft:<tgId>` | kv | 24 h | Wizard draft snapshot (media file_ids, channels) — pointer into `drafts` row when > ~50 KB |
| `flood:cmd:<tgId>` | cache | 60 s | Command-level flood guard: `incr` and compare, per L9 atomicity |
| `flood:cb:<tgId>` | cache | 10 s | Callback-tap burst guard: more than 20 taps in this 10 s window → slow-down |
| `lock:draw:<giveawayId>` | cache | 300 s | Draw claim via `cache.add` — only one draw ever starts (§9.1) |
| `lock:join:<giveawayId>:<userId>` | cache | 30 s | Prevents double `joinGiveaway` endpoint storms |
| `lock:broadcast:<jobId>` | kv | 6 h | Broadcast **job-start** claim only (§10.1). Continuation chunks refresh this key; they do not `add` it again. |
| `subs:<userId>:<chatId>` | cache | 300 s | `getChatMember` result memo (halves API calls at 100k MAU, §14) |
| `cnt:post:<giveawayId>` | cache | 600 s | Participant count for post-button live update debounce |
| `lang:<tgId>` | cache | none (30 d) | Language fast-path (read on every update) |
| `sent:<job>:<id>` | kv | 72 h | Idempotent-send claims for tasks (L2) |
| `tz:<tgId>` | kv | none | Timezone offset minutes (also mirrored to users row) |
| `daily:<gid>:<uid>:<localdate>` | kv | 48 h | Daily-token claim marker — one per user-local calendar day (D12) |
| `dev:<userId>:<fp>` | kv | 30 d | Advisory device-fingerprint registry for abuse review (§8.10 — never blocks a join) |

**Design rule:** every mutation that must not double-apply uses `kv.add` / `kv.compareAndSwap` / a unique DB constraint — never read-then-write. This is the foundation of "works correctly without any problem or bugs" at scale (§15.2).

---

## 6. Update flow, routing & FSM

### 6.1 Inbound pipeline (every update, every time)

```
update arrives → platform routes to handler/<type>.js
  1. guards.flood(tgId)            # cache.incr on flood:cb / flood:cmd; > 20 callback taps in 10 s (or > 20 commands in 60 s) → answerCallbackQuery('calm down'), return
  2. users.register(from)          # upsert (onConflictDoUpdate), set lastSeen, started=true if /start
  3. lang = language.of(user)      # cache fast-path, fallback users.lang
  4. route(update)                 # command parser → FSM → callback router (below)
  5. errors → lib/telegram/send.js error handler → localized generic message (never raw error text)
```

`/start` with payload (`start` param, ≤64 chars base64url) routes to: `ref_<code>` (referral attribution before anything else — `kv.add('reft:<invitedTgId>', …)` ensures once-ever), `gw_<id>` (participant conditions screen §8.9), or plain menu.

### 6.2 Callback router (`handlers/callback_query.js`)

`callback_data` budget is **1–64 bytes** — so we use a compact grammar instead of JSON:

```
<area>:<action>[:<id>[:<arg>]]        e.g.  menu:giveaways   gw:launch:1024   gw:join:1024
areas: menu, gw (giveaway), wiz (wizard), lang, adm, nav
```

Every button press must `api.answerCallbackQuery` **within the handler** (even on early return) — otherwise the user sees a spinner forever. This is a hard rule (Bot API `answerCallbackQuery`; QA SEC-04 / callback-router tests).

### 6.3 Wizard FSM (`lib/fsm/wizard.js`)

- State: `kv.set('fsm:<tgId>', { step, data })` — one active wizard per user; starting a new one replaces the old (with a confirm screen if a draft exists).
- Steps are declarative: each step = `{ render(user, data), onText(data, text), onCallback(data, arg) }`; `wizard.js` persists `data` after each transition and enforces **back-navigation** (`← Back` pops to previous step's render with data intact).
- Free-text inputs (post, timezone `14:30`, results date phrases, winner counts) are parsed by `lib/text/parse.js` (§8.2) with per-language grammars; on parse failure the step re-renders with a localized error and **does not advance**.
- Timezone capture: user's answer `14:30` vs real UTC time. Offset is **user local minus UTC**, in minutes:
  `raw = (userHour*60+userMin) - (utcHour*60+utcMin)`;
  if `raw > 14*60` then `raw -= 24*60`; if `raw < -12*60` then `raw += 24*60` (midnight wrap).
  Example: UTC `11:00`, user `14:30` → `tzOffsetMin = +210`. Persist to `users.tzOffsetMin` and never ask again (unless the user later asks to change it).
- Draft expiry: `sweepStaleWizards.js` (hourly cron) drops FSM states older than 24 h and their `drafts` rows; `Delete draft` button deletes immediately.

### 6.4 `my_chat_member` / `chat_member` handlers

- `my_chat_member`: when the bot is promoted/kicked in a channel/group, upsert `channels.isBotAdmin` and refresh `user_channels` for the inviting admin — this is what makes "previously connected channels" reliable and what makes `getChatMember` trustworthy later (L10).
- `chat_member`: on join/leave events in required channels → `cache.delete('subs:<uid>:<chatId>')` for that user to invalidate the memo. (We do **not** track users via this event; it only invalidates.)

---

## 7. UI rendering engine (Rich Messages, tables, buttons)

### 7.1 The two button systems (strict distinction, per feature file §2)

The feature file's "inside-box vs outside-box" distinction maps **exactly** to the two Bot API button mechanisms:

| Feature file term | Bot API mechanism | Where used |
| --- | --- | --- |
| **Inside-box buttons** (rounded, inside the bubble, above timestamp) | `RichBlockButtons` block inside `InputRichMessage` → `sendRichMessage` / `editMessageText({ rich_message })`. Buttons are `RichMessageButton` with `style`: `success` (green), `primary` (blue), `danger` (red), or omitted (default). Text may be `RichTextCustomEmoji` (tgiosicons) — owner Premium required (L13) |
| **Outside-box buttons** (rectangular, below the bubble) | `InlineKeyboardMarkup` (`reply_markup`) on `sendRichMessage`/`editMessageReplyMarkup` — plain `InlineKeyboardButton` with `style` field (`danger`/`success`/`primary`) and `icon_custom_emoji_id` |

Both kinds live in one message: rich blocks (tables, blockquotes, inside buttons) + `reply_markup` (nav buttons below). Rendering is centralized in `lib/render/`:

- `lib/render/table.js` — `RichBlockTable` builder with `is_striped: true` (the "alternating shading" the feature file requires), `is_bordered`, `is_compact`, header row via `RichBlockTableCell.is_header`.
- `lib/render/buttons.js` — inside-box `RichBlockButtons` rows (max ~3 per row, `align: 'center'`) and outside-box `InlineKeyboardMarkup` rows; callback_data from the §6.2 grammar; styles from feature file colors (green/blue/red/default).
- `lib/render/details.js` — `RichBlockDetails` for collapsible sections (`Off (N)`, `All settings`) with `summary` + `blocks` + `is_open`.
- `lib/render/banner.js` — `RichBlockPhoto` for the banner image at top of the Main Menu, plus section headings. Runtime has **no filesystem** (L7), so `spec/startbanner.jpg` cannot be read from disk. On first staging/prod setup, upload the banner once (`InputFile` or an HTTPS URL under the Mini App static host), store the resulting `file_id` in `config.js` / kv `banner:file_id`, and send that `file_id` thereafter (L11).
- `lib/render/markup.js` — inline text: `RichTextBold`, `RichTextItalic`, `RichTextCustomEmoji` (tgiosicons), links, `RichTextDateTime` (dates rendered in user's locale/timezone — no string math).

**Rendering laws:**
- **R1:** every bot screen = one `sendRichMessage` (or edit of it); the module knows nothing about Telegram — it returns a *screen spec* `{ blocks, replyMarkup, meta }`, and one `send()` function turns it into API params. Screens are pure functions of (user, data, lang) → testable without Telegram (QA doc §3, `tests/unit/screens/`).
- **R2:** `editMessageText` is preferred over send-new on button taps (screen transitions feel instant); on 400 "message is not modified" we swallow the error (no-op).
- **R3:** long lists (My Giveaways) paginate inside the rich message via callback `nav:page:<n>`; page size 5.
- **R4:** custom emoji degrade to plain text if the owner ever loses Premium (L13) — `lib/render/markup.js` tries `RichTextCustomEmoji` and falls back per-field.

### 7.2 Main Menu structure (feature file §3)

One `sendRichMessage` with: banner photo block → headings → **outside-box** keyboard exactly per the feature file's 7-row layout. `Create a game` renders as a disabled button (`InlineKeyboardButton.disabled` — a `DisabledButton` object: `disabled: {}` in Bot API 10.5, not a boolean) or, if that ever fails validation, a plain button that answers "Phase 2 — coming soon" (both acceptable; tests assert the message shown).

---

## 8. Feature engineering specs (per feature)

Each subsection: contract, module functions (real names, real signatures), and invariants. Functions listed here are the **implementation checklist** for the backend — the QA doc maps test cases to each.

### 8.1 Giveaways hub (`menu:giveaways`)

`renderGiveawaysHub(user)` — description + blockquote; inside-box `Create giveaway` (green), `My giveaways` (blue); outside-box `Menu` (red). Blockquote text explains the lifecycle (posts to channel, verifies entries & grants tokens, picks winners, publishes results) per feature file §4.1.

### 8.2 Create Giveaway Wizard (`wiz:*` callbacks)

FSM steps in order (feature file §4.1 A). All free-text parsing in `lib/text/parse.js` — no step advances on invalid input.

**Step 1 — Channel or chat** (`lib/channels/resolve.js`):
- Accepts: forwarded post (extract `chat` object), `@username`, `t.me/…` link, numeric `-100…` ID.
- On resolve: `getChat` → store title/username/id; then `getChatMember(bot)` — bot must hold `administrator` with `can_post_messages` (channels) or `can_send_messages` (groups). Store to `channels` + `user_channels`.
- Inside-box: previously-connected channels for this user (from `user_channels` via `idx_uc_user`), `Cancel` (red).
- Outside-box: `+ Add the bot to a channel` → deep link that starts the bot with `addchannel` payload; `+ Add the bot to a chat` → `startgroup` payload. The user adds the bot as admin in the target; `my_chat_member` handler (§6.4) refreshes `isBotAdmin`, and returning to the bot shows the channel now in the list (re-render on `/start addchannel`).

**Step 2 — Subscriptions (≤10):** same `resolve.js` path per entry, pre-populated with Step 1's channel. `Remove «name»` (red, per channel, inside-box), `Next` (green), `No required channels` (default). Count enforced ≤10 in `validate.js`. *(The feature file's sentence "If the creator is admin in added channels, the post can also publish there" is explicitly **deferred** — decision D11 in §20: Phase 1 publishes to the single run channel only; do not build cross-posting.)*

**Step 3 — Giveaway post:** user sends the post directly (text and/or media with caption). Handler stores `{ file_id, file_unique_id, type, text, entities }` — **entities are preserved verbatim** so the channel post looks exactly like the user's draft. `← Back` outside-box.

**Step 4 — Winners:** inside-box rows `[1, 3, 5, 10]`, `[20, 30, 50]`, or typed number 1–1000. Parse rejects ≤0, >1000, non-integers.

**Step 5 — Start:** `Right away` (green) or `Schedule` (blue). Schedule without saved timezone → **Timezone setup sub-dialog** first ("Send it like this: `14:30`"). Timezone math in `lib/time/tz.js` (offset in minutes; scheduling stores UTC unix seconds computed from user-local time; DST note in §20).

**Step 6 — Join button:** 6a text (≤40 chars, presets `Join`/`Claim`/`Gimme`/`Get it`/`Claim the gift`/`Take part` + `Custom text`), 6b colour (`Green`→`success`, `Blue`→`primary`, `Red`→`danger`, `Default`→omitted). The post's under-post button is built by `lib/render/buttons.js` as a URL button: `https://t.me/<bot>?start=gw_<id>` — **deep-link to the bot**, not the web app (feature file §4.1 C).

**Step 7 — Results:** `By time` / `By participant count`, then **Results in channel**.
- 7a by count: presets 100/500/1000/5000 or typed; sets `targetCount` and `fallbackAt = now + 90 days` (feature file: automatic fallback draw after 3 months).
- 7b by time: timezone prompt if needed, then a date/time phrase in FA/EN/RU — understood formats (per feature file): `30.09 18:00`, `tomorrow 18:00`, `in 3 days` — parsed to UTC unix seconds via `lib/text/parse.js` + `lib/time/tz.js`. Preset buttons `In 1 day` / `In 3 days` / `In 7 days`.
- 7c Results in channel (feature file): `Separate post` (default, `separate_post`) | `Reply to post` (`reply_to_post`) | `Edit original post` (`edit_original`). Stored on `giveaways.resultsInChannel`.

**Draft review screen** (after step 7): renders the four tables (POST / RESULTS including `Results in channel` / ENTRY FILTERS with collapsible `Off (N)` / TOKENS) exactly per feature file, with inside-box buttons `See the post`, `Launch giveaway` (green), `Post and button` | `Entry filters`, `Time` | `Results`, `Daily token: on/off` (green on / red off), `Friends only: on/off`; outside-box `Delete draft` (red) | `Menu`. Toggles flip `dailyTokenOn`/`friendsOnlyOn` and re-render in place. `Results` re-opens step 7 (end condition + Results in channel). `Entry filters` opens the filters editor (defaults: Subscription on, Captcha on; optional: Premium only, Profile filters, Account level, Channel boosts, Countries — per feature file, no NFT).

**Launch:** confirmation prompt ("Launch giveaway #<id> now? …") → `Yes, launch` (green) | `No`. On yes:
- `giveaways.status = scheduled` (or `running` if immediate);
- if immediate: `tasks.enqueue('publishGiveaway', { giveawayId })` right away;
- if scheduled: `scheduledAt` stored; **the publish task is NOT enqueued** (24 h task horizon, L1) — the `sweepDueGiveaways` cron (every minute, §9.4) picks up `status='scheduled' AND scheduledAt <= now` and enqueues `publishGiveaway` per giveaway.
- `tasks.enqueue('updateParticipantCount', { giveawayId })` started for live counter.

**`publishGiveaway` task** (`tasks/publishGiveaway.js`): copy post via `sendRichMessage` to the channel (blocks from stored post; button row with under-post `Join` deep-link, styled), save `publishedMessageId` + `publishedAt`, set `status='running'`, DM the owner the posted notification ("Giveaway #<id> is posted in «Channel»." with outside-box `Open post` link). Idempotent (L2): `kv.add('sent:publish:<id>')` claim before sending.

### 8.3 My Giveaways

`listMyGiveaways(user, page)` — inside-box full-width buttons per giveaway: `<status indicator> #<id> · <Channel> · <N> participants` (🟢 running, 🕓 scheduled, 📝 draft, 🏁 finished, ⛔ cancelled), paginated 5/page via `nav:page:<n>`; outside-box `← Back`. Click → Active Giveaway View or Draft screen.

### 8.4 Active Giveaway View (management card)

`renderManageCard(giveaway, user)` — `GIVEAWAY #<id>` heading; summary table (Status, Channel, Participants `4 · tokens: 8`, Winners, Results trigger); collapsible `All settings` (details block with all four tables); inside-box `Edit` | `Link trackers`, `Draw the results now`, `Cancel giveaway` (red); outside-box `Open post` (link button to channel post), `← Back`.

- **`Draw the results now`** → confirm → `tasks.enqueue('drawGiveaway', { giveawayId, manual: true })` (§9).
- **`Cancel giveaway`** → confirm → `status='cancelled'`; post edited to announce cancellation (edit channel post); participants notified only if they had joined (batched task, §10 pacing).
- **`Link trackers`** → feature-file screen: total participants of this giveaway whose `users.referredBy` is set, count of distinct referrers, and a per-referrer list (`name or @username · N invited participants`). Empty state when nobody joined via a referral. Outside-box `← Back`. Data: `participants` of this `giveawayId` joined to `users`/`referrals` on `referredBy`.

### 8.5 Edit running giveaway

`lib/giveaways/edit.js` — optimistic-lock flow: read `version`, validate edits, `UPDATE … WHERE id=? AND version=?`; if `rowsAffected=0` → re-read and re-render (someone else edited; single-user in practice, but the guard also protects against double-tap). Editable while `status IN (scheduled, running)`:
- **Post and button:** new post media/text and button text/colour → `editMessageText({ rich_message, reply_markup })` on the channel post **in place** (feature file: "The text, picture and button change right in the channel"). The giveaway post is a rich message, so picture changes go through the rich-message media blocks and reuse `file_id`s; `editMessageMedia` is the fallback only if a client stored a classic photo/video message. New conditions apply to people who join after the edit, and to the winners check (re-verification at draw time reads current config).
- **Time:** change scheduledAt (only while scheduled) or endAt (while running).
- **Results:** change endCondition/endAt/targetCount and `resultsInChannel`.
- **Daily token:** toggle.
- No `Friends only` toggle once running (feature file) — validated in edit.js.

### 8.6 Entry flow — bot conditions screen (participant side)

`/start gw_<id>` (from the under-post `Join` deep-link) → `renderConditionsScreen(giveaway, user)`:
- Title `🎟 Giveaway #<id> in «<Channel>»`; blockquote per feature file; conditions list — one line per requirement, `❌`/`✅` with details (`Account level at least 2: yours is 0`), always including the informational `One device, one entry` line (always `✅` — it is guaranteed by the one-account-one-entry constraint, not a live check; §8.10).
- Each condition's live status from `lib/giveaways/entry.js#checkConditions(giveaway, user)` → array of `{ key, met, detail }` — subscriptions via `getChatMember` + `cache subs:` memo (300 s), Premium from `users.isPremium` (refreshed from `from.is_premium` on updates), account level / boosts / countries per §8.10.
- Outside-box buttons: per-not-met-channel `Subscribe to «<Channel>»` (URL button), `Join` (highlighted, **with Web App icon** — `web_app` button whose `WebAppInfo.url` is `https://app<app_id>.tgcloud.ai/?gw=<id>`), `Check again` (re-verify + `editMessageText` in place), `Open post`.
- The `Join` button here is the **only** entry to the web app entry flow (bot-first per feature file §4.1 C) — the same conditions are re-rendered inside the Mini App (§12).

### 8.7 Cancel / finish flows

- **Cancel:** confirm → status flip via `compareAndSwap`-guarded UPDATE (`WHERE status IN ('scheduled','running')`), edit the channel post (append "cancelled"), enqueue notify-participants batch task (paced, §10).
- **Finish:** draw task completes → status `verifying` → `finished`; results post via `sendRichMessage` to the channel (winners list with `@usernames` where public — `tg://user?id=` links for privacy-preserving mention); owner DM with full results table; participants who won get a DM (paced); token ledger finalized (§9.6).

### 8.8 Referrals & tokens

- **Attribution:** `/start ref_<code>` → `kv.add('reft:<tgId>')` (once-ever) → insert `referrals` (unique on `invitedId`), set `users.referredBy`; **from day one** (feature file §4.4) so early referrals are preserved.
- **Per-friend token rules** (feature file: `+1 token`, 5th friend `+2 more`, 10th `+5 more`): on each new attributed referral, `count = $count(referrals, referrerId)`; `amount = 1 + (count >= 5 ? 2 : 0) + (count >= 10 ? 5 : 0)`; append `tokenLedger` row, `kv.incr('tokbal:<uid>')` display counter, and a small DM/notification to the referrer (paced, deduped).
- **Daily token:** participant visits (bot or Mini App) → claim key `daily:<gid>:<uid>:<YYYY-MM-DD>` where the date is the **user's local calendar day** computed from `users.tzOffsetMin` (D12); `kv.add(..., { ttl: 172800 })` (48 h covers any timezone skew, then expires); if written → +1 token. One claim per giveaway per user-local day — matches how users read "daily return visit" (a rolling 24 h window would silently deny a 23:00 claimer returning at 23:30 the next day); the visit also increments channel post views naturally (user opens the post).
- **Friends only:** when ON, only users with `users.referredBy` set (they started the bot through someone's referral/invite link) may join this giveaway (feature file §4.1 TOKENS). Checked in the join flow; blocked users get a localized message.

### 8.9 Profile & Stars

`renderProfile(user)`: breadcrumb + `PROFILE` title, summary blockquote `Stars: <balance>` (Phase-2 hook: `users.starsBalance`, 0 in Phase 1), info blockquote; outside-box `Stars` | `Stats` | `Menu`.
- `Stars` screen: balance, withdrawals (Phase 1: informational, per feature file "what to spend on"), history placeholder tied to Stars ledger (Phase 2).
- `Stats` screen: user's giveaways count, wins count (`$count(giveaways, ownerId)`, `$count(winners, userId)`), participants across own giveaways — later extensible for games.
- Withdrawal of Stars is **out of scope for Phase 1** (no earning mechanism yet; bot's Stars balance accrues only if paid broadcasts are ever enabled — not planned, §14).

### 8.10 Entry filters — verification logic (`lib/giveaways/entry.js`)

| Filter | Check | Source of truth |
| --- | --- | --- |
| **Subscription** (per required channel, ≤10) | `getChatMember(chatId, userId).status` ∈ {member, administrator, creator} — memoized 300 s in `cache subs:` | Bot API (bot must be admin, L10) |
| **Captcha** | Mini App task: solve a simple challenge (image-free, lightweight: rotating arithmetic / slider with custom emoji) → answer checked by `endpoints/verifyTask.js` with `kv` attempt counter (≤5 attempts, then cooldown) | our own |
| **Premium only** | `from.is_premium` on the update that carried the user; mirrored `users.isPremium` | Bot API |
| **Account level** | `users.accountLevel >= minAccountLevel` — level derivation TBD (§20) | our own |
| **Channel boosts** | `getUserChatBoosts(chatId, userId)` on the run channel: boost count ≥ configured | Bot API (bot must be admin) |
| **Countries** | allowlist of ISO alpha-2 vs user's language / `ietf` hint — **approximate by design** (Telegram does not expose country); blocked when undeterminable and list is non-empty. Flagged TBD in §20 | heuristic |
| **One device, one entry** | Structurally guaranteed by Telegram identity: **one Telegram account = one entry** (`uq_participant (giveawayId, userId)` unique constraint — the same account cannot join twice). Multiple accounts on one physical device are not detectable from Mini App data (initData exposes no device id; `platform`/`tgw_version` are shared by millions of devices), so the conditions screen renders this line as **informational copy** (`key: 'one_device'`, `met: true` always) — NOT a checkable gate. As a best-effort abuse signal (advisory only, never blocks): on join, store `kv.add('dev:<uid>:<fp>')` with `fp = sha256(initData.platform + tgw_version)` and record the fingerprint on the participant row; the admin Users screen surfaces accounts sharing a fingerprint for **manual review**; if the same `(giveaway, fp)` pair is later found on ≥3 different users it is flagged in the daily health sweep (§17) — never auto-rejected (false-positive rate is far too high: two iPhone users produce the same fp). See §20 D13. | our own |

**Law:** every filter is a pure `check(user, giveaway) → { met, detail }`; the checklist UI (bot screen and Mini App) renders from the same array — one source of truth, zero drift between surfaces (feature file requires identical lists).

### 8.11 Commands, News, Support

- `/help` and `Commands` screen: static rich message listing commands with localized descriptions (feature file §4.5), outside-box `Menu`.
- News / Support: outside-box URL buttons to the official channel / support group (feature file §4.6); URLs are `config.js` constants.

### 8.12 Language selector

`renderLanguageSelector` — multilingual header; outside-box rows `🇷🇺 Русский` | `🇬🇧 English`, `🇮🇷 فارسی`, `Main menu`; active gets `✅`; on switch: `users.lang` update + `cache lang:` refresh + **immediate in-place re-render** (editMessageText) — including the `Main menu` label (feature file §4.7). Mini App calls `endpoints/setLanguage.js` to keep both surfaces in sync.

---

## 9. The draw function (provably fair winner selection)

The draw is the single most important correctness-critical function in the product. Design goals: **unbiased**, **verifiable**, **race-proof**, **retry-safe**, **auditable**.

### 9.1 Trigger paths (all converge on `tasks/drawGiveaway.js`)

1. Time due (`endAt <= now`) → discovered by `sweepDueGiveaways` cron (every minute) → enqueue `drawGiveaway`.
2. Target count reached (`participantsCount >= targetCount`) → detected in the join flow (`endpoints/joinGiveaway.js`) → enqueue immediately.
3. Owner taps `Draw the results now` → after confirm → enqueue with `manual: true`.
4. Fallback (by_count not reached in 3 months): `fallbackAt <= now` → sweep cron enqueues.

**Exactly-once guarantee (first run and crash-retry use the same state machine):**

1. **Claim lock:** `cache.add('lock:draw:<gid>', 1, { ttl: 300 })` — if `false` (someone holds it), return silently. A crash mid-draw leaves the lock to expire (≤ 5 min); the retry re-claims it.
2. **Step 0 — crash cleanup (ALWAYS runs before the status flip):** `DELETE FROM winners WHERE giveawayId = ? AND verified = 0` — safe because nothing is published until verification completes (§9.5). This is what makes a crashed attempt retryable: partial `winners` rows from a previous run are removed before a fresh insert. (On a first run this deletes zero rows; on a retry it deletes the crashed attempt's unverified rows.)
3. **Retry-capable guarded UPDATE (the claim transition):** flip the giveaway into the draw's claimed state with
   `UPDATE giveaways SET status = 'verifying', drawRetryAt = <now> WHERE id = ? AND (status IN ('running','scheduled') OR (status = 'verifying' AND COALESCE(drawRetryAt, 0) < now - 600))`
   — if `rowsAffected = 0`, either someone else drew it fresh (status already moved on to `finished`/`cancelled`) **or** another legitimate retry claimed it less than 10 minutes ago; return silently in both cases. The `drawRetryAt` grace clause is the recovery door: a crashed draw leaves the giveaway in `verifying`, and the sweep's re-enqueued task (§15.3) can legitimately re-claim it once the 10-minute grace passes — the exact path the original guard (which accepted only `running`/`scheduled`) closed, freezing crashed giveaways in `verifying` forever.

**The three failure windows and how each resolves (all converge on step 0 + step 3 above):**

| Crash point | State left behind | Recovery |
| --- | --- | --- |
| After lock, before flip | `running` (untouched) | Lock expires ≤ 5 min → sweep re-enqueues (still `running & endAt <= now`) → normal first-run path |
| After flip to `verifying`, before/during winners insert | `verifying`, partial/zero unverified `winners` rows | Sweep's verifying-scan (§9.4: `drawRetryAt <= now - 600`) finds it once the claim is 10 min stale → re-enqueue → step 0 deletes the unverified rows → step 3 re-claims via the grace clause → fresh draw |
| After winners verified (`verified=1` rows exist), before/during publish | `verifying`, verified winners, `sent:results:<gid>` maybe unset | Retry's step 0 deletes nothing (all rows verified); re-claim via grace clause; §9.5's finalization is itself idempotent (winner set is fixed: `uq_winner` absorbs re-inserts; the `sent:results:<gid>` claim prevents double publishing) |

Double lock (kv claim + guarded UPDATE) makes the draw idempotent even under triple-trigger storms, and the retry path is the same code as the first-run path — there is no special "recovery mode" to drift out of sync.

### 9.2 Randomness & algorithm

**Input:** participant ids in `idx_part_gw` order (insertion order — stable and replayable), paged 5,000/run via cursor (a 100k-participant giveaway pages 20 times, ≤ 0.8 MB per page, comfortably inside isolate memory).

**Algorithm — commit-then-reveal Fisher-Yates sample:**

```
drawGiveaway(input):
  1. claim lock (9.1)                       # cache.add
  2. step 0 crash cleanup (9.1): DELETE unverified winners rows (verified=0)
  3. guarded claim UPDATE (9.1)             # → status='verifying', drawRetryAt=now
     rowsAffected=0 → silent return
  4. n = participants total (db.$count)
  5. if n < winnerCount → draw anyway over n (min(n, winnerCount) winners; feature: 1..1000 winners)
  6. seed = secure random 128-bit from crypto.getRandomValues (V8)
  7. commitHash = sha256(seed || giveawayId || n)      # stored before the seed is copied into the revealed state
     → store { phase:'committed', seed, commitHash, n, startedAt } in giveaways.drawState
  8. page participants by (giveawayId, id ASC, id > cursor), accumulate ids[]
  9. Fisher-Yates partial shuffle on ids for winnerCount draws:
       for i in 0..k-1: j = i + floor(rand31() * (n - i)); swap(ids[i], ids[j])
     (rand31: 31 unbiased bits per 32-bit rand, rejection sampling for mod bias)
 10. winners = ids[0..k-1] → insert winners rows (rank = i+1)
 11. flip phase to 'revealed'; store full drawState (seed + commitHash + ids-hash)
 12. enqueue verifyWinners (§9.5)
```

**Why commit-then-reveal:** the hash is written to `drawState` before the seed is copied into the revealed phase, and the results post publishes **both** the fingerprint and the seed together. Anyone can re-run Fisher-Yates with the revealed seed over the same ordered participant list and get exactly the same winners (QA doc §7.2). This is a **replayable audit**, not a public pre-commit window: commit and reveal happen in the same task, so outsiders do not see the hash before the seed. The RNG itself is unbiased (`crypto.getRandomValues` + rejection sampling); the published pair lets a third party verify the shuffle after the fact.

**Why not `Math.random`:** it is neither cryptographically seeded nor reproducible. `crypto.getRandomValues` is available in V8 isolates (same API as browsers).

### 9.3 Draw input integrity

- Participants are read **after** the claim transition to `verifying` (the guarded UPDATE is the write barrier: joins that arrive mid-draw are rejected by `joinGiveaway` because status ≠ running). On a crash-retry the participant set is re-read after the re-claim — identical set, because no joins can land while `verifying` (§12.3 rejects non-`running` status).
- `min(n, winnerCount)` when fewer participants than winners — all participants win (feature allows 1..1000; math handles the edge; results message shows "fewer participants than winners").
- Duplicate participants are impossible (`uq_participant`); the draw never sees duplicates.

### 9.4 Scheduling the draw (the 24 h horizon problem)

`tasks.enqueue(..., { at })` works up to 24 h ahead — but giveaways can run for **months**. Therefore **no per-giveaway timer is ever enqueued for the draw itself**; instead `sweepDueGiveaways.js` runs on cron **every minute** (§schedules) and does 4 cheap indexed scans:

```
scheduled & scheduledAt <= now   → enqueue publishGiveaway   (post to channel)
running & endAt <= now           → enqueue drawGiveaway       (time-due draws)
running & fallbackAt <= now      → enqueue drawGiveaway       (3-month fallback)
verifying & drawRetryAt <= now - 600  → enqueue drawGiveaway  (crash-retry: §9.1 grace clause)
```

The fourth scan is the crash-recovery door: a giveaway stuck in `verifying` whose last claim (`drawRetryAt`) is older than the 10-minute grace is re-enqueued — the draw task's step 0 (delete unverified winners) plus the retry-capable claim UPDATE (§9.1) complete it. A giveaway that is verifying *and current* (claim < 10 min old) is simply in progress — not re-enqueued. The `drawRetryAt` column is indexed inside `idx_gw_status`'s prefix (status, endAt) via the status predicate; the scan stays an index hit.

Plus the in-flow trigger (target-count reached) fires immediately — the sweep is the safety net, not the primary trigger. The sweep honors L4: it only scans + enqueues, never draws inside the schedule. A due giveaway is never more than ~1 minute late (acceptable for a date-based end; feature file gives no tighter requirement).

### 9.5 Winner verification (`tasks/verifyWinners.js`)

After selection, every provisional winner is re-checked against the giveaway's **current** entry filters (feature file: "New conditions apply to people who join after the edit, and to the winners check"):
- Re-run `checkConditions` per winner (subscriptions current, premium, boosts, countries — every filter except the informational one-device line, which is structurally guaranteed by the unique constraint and needs no re-check, §8.10).
- Batched: **25 winners per task run** (L3: a run enqueues only a handful of follow-ups), self-enqueues with cursor until done (1000 winners → 40 runs, ~5–10 min under load — documented behavior, results post appears after verification).
- Disqualified winners → `removedReason` set → replacement draw: re-run Fisher-Yates **continuation** with same seed for the shortfall count (documented on results message as "redrawn for N removed winners" — reproducible too).
- When done: `status='finished'`, enqueue results publishing + winner DMs (paced batch task).
- **Finalization is idempotent** (the crash-after-verify window, §9.1): the finished flip is a guarded UPDATE `WHERE status='verifying'`; re-inserts of an already-complete winner set are absorbed by `uq_winner`; duplicate results publishing is prevented by the `sent:results:<gid>` claim (§10.3 family). A retry arriving after finalization finds `status='finished'` → the claim UPDATE in §9.1 matches nothing (`rowsAffected=0`) → silent return.

### 9.6 Token finalization & the ledger

Draw completion appends a `tokenLedger` entry per winner? **No** — tokens are user-level, not giveaway-scoped prizes; the ledger records join/daily/referral grants only (feature file §TOKENS). Tokens have no monetary value in Phase 1 (they are participation boosts/points). Balances shown in Profile/Mini App are `SUM(tokenLedger.amount)` denormalized onto a `kv` counter with the ledger as source of truth (nightly reconciliation task compares the two; drift > 0 → alert in admin audit).

### 9.7 Results publication

Publish according to `resultsInChannel`:
- `separate_post` (default): `sendRichMessage` a new channel post with the results table (rank, winner mention links), the draw fingerprint (commitHash + revealed seed), participant count, and the collapsed "All settings" details block.
- `reply_to_post`: same results message, sent as a reply to `publishedMessageId`.
- `edit_original`: `editMessageText({ rich_message })` on `publishedMessageId`, replacing the giveaway post with the results content (media in the edited rich message must reuse stored `file_id`s).
Then: DM to owner (full table); DMs to winners (paced 25/run batch); Mini App cards flip to finished state (read from DB on open).

---

## 10. Broadcast function

Broadcasts exist in two forms: **system notifications** (winner DMs, cancel notices, referral bonuses — user-scoped, low volume) and **admin broadcasts** (announce a feature, maintenance) — chat-scoped, potentially 100k messages.

### 10.1 The self-re-enqueueing worker (platform-canonical pattern)

The Serverless guide's broadcast example is the canonical shape (L3): a task sends **one batch** (25 messages), then enqueues **itself** with the cursor. `tasks/broadcastChunk.js` implements exactly this, hardened:

```
broadcastChunk({ jobId, text, cursor, attempt? }):
  job = kv.get('broadcast:<jobId>')                  # { cursor, sent, failed, done, cancelled }
  if job.cancelled OR job.done → return
  if cursor == 0:
    # start claim ONLY — continuation chunks must NOT kv.add the same lock
    # (a second add would fail and freeze the job after batch 1)
    if !kv.add('lock:broadcast:<jobId>', 1, { ttl: 21600 }) → return
  else:
    kv.set('lock:broadcast:<jobId>', 1, { ttl: 21600 })  # refresh / re-claim after crash TTL
  batch = next 25 users with started=1 AND blocked=0, users.id > cursor (indexed scan)
  for each user:
    if !kv.add('sent:broadcast:<jobId>:<userId>', 1, { ttl: 259200 }) → continue  # already sent
    try api.sendRichMessage({ chat_id: tgId, ...build(text) })
    catch BotApiError 429 → re-enqueue SELF with SAME cursor, { delay: parameters.retry_after + 1 }, return
    catch 403 (blocked) → users.blocked = 1, continue       # self-healing list
    catch 400/other     → log to adminAudit payload, continue
  if batch empty → mark job done in kv; kv.delete lock
  else → tasks.enqueue(ctx.task.name, { jobId, text, cursor: lastId }, { delay: PAUSE })   # self-chain (L3)
```

**Pacing constant `PAUSE`:** free-tier cap is ~30 msg/s (FAQ, L10b). 25 per run with ~1 s between runs ≈ **~20–25 msg/s** — safely under 30 with headroom for organic traffic (menu taps are also sends). At 100k users a full broadcast completes in **~60–70 minutes** (capacity model, §14) — acceptable for announcements; winner-DM batches are tiny by comparison. If the product later needs faster blasts and qualifies (≥100k Stars + ≥100k MAU), the same worker switches to `allow_paid_broadcast: true` at the press of one admin toggle — the code path is already written, just off.

### 10.2 Admin broadcast (`adminBroadcast.js`)

Admin UI (§11) composes text → preview → confirm → creates job id → enqueues the first chunk. Job progress readable by admins (`broadcast:<jobId>` kv: sent/failed/cursor/eta). Only `super`/`operator` roles may start broadcasts; every job is audit-logged with initiator, text, target count, and final stats.

### 10.3 Notification pacing (non-broadcast DMs)

Winner DMs, cancel notices, referral-bonus notices go through the **same worker** with a per-user "queue once" dedupe (`sent:` claims) — so we never exceed ~25 msg/s globally and never double-send on task re-runs.

---

## 11. Admin access & control plane

### 11.1 Model

- Roles: **super** (owner-level: manage admins, cancel any giveaway, global kill switches), **operator** (broadcasts, cancel/fix giveaways, view metrics), **support** (read-only user/giveaway lookup, no broadcasts).
- Admins are identified by **Telegram user id** in the `admins` table (separate from `users` — team members may never use the bot as participants). The bootstrap super-admin is inserted via one-time `npx tgcloud run` script at first deploy (id from BotFather-side owner).
- `/admin` command (private-chat scope) opens the admin console; non-admins get a localized "not available" message and an audit row on attempts (rate-limited).

### 11.2 Admin console screens

`menu:adm:*` callbacks, all rendered via the same rich-message engine, all actions audit-logged:

| Screen | Functions |
| --- | --- |
| Overview | live counters: MAU estimate (30-day `lastSeen` index), active giveaways, participants today, task-queue depth (`npx tgcloud tasks` parity via kv counters) |
| Broadcast | compose → preview → confirm → §10.2 job; list running jobs + cancel (job flag in kv → worker sees it and stops chaining) |
| Giveaways | search by id/owner/channel; force-cancel; force-draw (with `manual: true`); view any giveaway's card read-only |
| Users | lookup by tg id; block/unblock from bot features; view tokens/wins/participations |
| Admins | super only: add/remove operators & support |
| Audit log | last 50 actions (admin, action, payload, time) |

### 11.3 Security invariants

- Every `adm:*` callback and admin endpoint first checks `admins.tgId === from.id` AND role permission for that action — **defense in depth**: even though callbacks can only originate from Telegram users who tapped our buttons, a leaked screenshot of a callback_data string cannot be replayed by a non-admin (they'd fail the admins check).
- Broadcast cancel and giveaway force-draw/force-cancel are guarded `UPDATE`s (status predicates) exactly like §9.1 — no double-apply.
- All admin actions append `admin_audit` rows (initiator, action, JSON payload) — the audit table is append-only; no update/delete paths exist in code.

### 11.4 Audit log integrity

The `admin_audit` table is append-only: no code path updates or deletes rows. The audit writer (`lib/admin.js#audit`) is the single entry point used by every admin action, and it never throws into the caller — an audit failure is logged (`console.error`) but must not block the action's user-visible result, while the action itself remains guarded by the same idempotency laws as everything else (§15.2).

---

## 12. Mini App (one Web App, two pages): frontend + endpoints

### 12.1 Two pages, one bundle, one BotFather Mini App

| Page | Route | Entry | Primary endpoints |
| --- | --- | --- | --- |
| **Join Giveaway** | `/?gw=<id>` | bot conditions screen `Join` button (`web_app` URL with query `gw=<id>`) | `getGiveaway`, `verifyTask`, `joinGiveaway`, `getMyStatus`, `claimDailyToken` |
| **Active Giveaways** | `/browse` | Main Menu `Active giveaways` (`web_app` button) + menu button | `listActiveGiveaways`, `getGiveaway`, `verifyTask`, `joinGiveaway`, `getMyStatus` |
| **Game Arena** (Phase 2 reserved) | `/arena`, later `/game/:id` | Main Menu `Create a game` (coming soon in Phase 1) | future `gameJoin` etc. — **do not implement in Phase 1** |

Frontend layout (binding):

```
miniapp/src/
  app/                 # router, Telegram.WebApp, theme, i18n loader
  pages/join/          # Join visual shell (own CSS)
  pages/browse/        # Active visual shell (own CSS)
  pages/arena/         # Phase 2 reserved — Coming-soon stub only in Phase 1
  shared/              # condition list, task checklist, join, tokens
```

Join and Browse **must not** share a page stylesheet. They **must** share `shared/` and `app/`. Giveaway pages never import `pages/arena`. Arena may import `app/` and `shared/` only where the UX is identical (i18n, theme).

The Join page reads `giveawayId` from the URL query `gw`. `start_param` is used only when the Mini App was opened by a `?startapp=gw_<id>` direct link. `chat_instance` is not used (direct-link only). Active embeds the **same shared detail view** as Join (feature file: tapping a card must NOT open another Mini App; detail+tasks+join render inline with a back action).

### 12.2 Join flow in the Mini App

1. On open: read `giveawayId` from URL query `gw` (fallback: `start_param` if it is `gw_<id>`) → `Serverless.call('getGiveaway', { giveawayId })` → render details (channel, post summary, winners, results trigger/date, live participant count) + conditions checklist with ✅/❌ (same `checkConditions` array as the bot screen — single source of truth). The query/start_param is routing only; the endpoint still authorizes and re-checks eligibility (L14).
2. Task checklist: only owner-configured tasks appear (captcha if on; each required channel with its own `Subscribe → Verify` pair; boosts task with verify; premium/level/country/profile shown as static status lines). Each `Verify` → `Serverless.call('verifyTask', { giveawayId, taskKey })` → re-render single task row.
3. `Join` unlocks when all `met` → `Serverless.call('joinGiveaway', { giveawayId })`.
4. After join: token balance, personal invite link (`t.me/<bot>?start=ref_<code>` with per-friend token rules), `Daily token` claim button if enabled.
5. Edge states (all localized): already joined (show status + invite link), giveaway finished/cancelled (banner + link to post), not eligible (which requirement failed + why), bot-not-admin-in-channel (apologize, ask owner to fix).

### 12.3 Endpoint contracts (authorization ≠ verification)

The platform guarantees `ctx.initData.user` is the real Telegram user (L14). Every endpoint still enforces **authorization**:

- `getGiveaway` — public to bot users; sanitizes owner info.
- `joinGiveaway` — checks: giveaway `status='running'`, user not already a participant (uq constraint catch), all conditions met (server re-verifies — client checks are UX only), `friendsOnlyOn` referral rule. The one-device guarantee is the unique constraint itself (one account = one entry, §8.10); the platform/tgw_version fingerprint is recorded for advisory abuse review only — it never blocks a join. Grant of first token + `participantsCount` increment happen in one logical transaction guarded by the unique insert + `kv.incr` (denormalized counter) — the unique constraint absorbs the race.
- `verifyTask` — per-task verification with attempt counters (captcha ≤ 5 tries then 10-min cooldown), subscription memo refresh on demand.
- `claimDailyToken` — `kv.add('daily:<gid>:<uid>:<localdate>')` claim (user-local calendar day per D12; TTL 48 h) → ledger append; idempotent per day.

Endpoints throw `EndpointError(description, { code })` for user-facing failures (the Mini App displays `err.message`; codes let the frontend branch: `NOT_ELIGIBLE`, `ALREADY_JOINED`, `GIVEAWAY_ENDED`, `CAPTCHA_LOCKED`). All other exceptions become generic platform errors — internals never leak (per Serverless guide).

### 12.4 Frontend performance budget (100k MAU)

- Bundle ≤ 150 KB gzipped for Phase-1 routes (Join + Browse + shared); no chart libs, no moment (hand-rolled FA/EN/RU date formatting via `Intl`); lazy-load route chunks. Phase-2 game chunks must be dynamic imports so they are not in the Phase-1 gzip budget.
- `spa: true` (client-side router survives reload); `immutable: ["/assets/*"]` for content-hashed assets (per Serverless hosting docs).
- Every screen ≤ 2 endpoint calls on open; checklist updates re-render one row, not the page.
- RTL: `document.dir = 'rtl'` when lang is `fa`; all layouts flex/grid-based; logical CSS properties (`margin-inline-start`) so LTR↔RTL is a one-line switch.
- Dark/light via `themeParams` CSS variables; theme change events re-bind live.

---

## 13. Internationalization (FA/EN/RU + RTL)

- Catalogs: `lib/i18n/{en,fa,ru}.js` — flat key → string maps (dot-namespaced: `gw.create.title`); `t(lang, key, params)` with `{n}` interpolation. **No plural inline hacks**: counts use `Intl.PluralRules` per language (FA/EN/RU rules differ).
- The Mini App bundles the same catalogs at build time (imported from a shared `messages.json` — single source, exported by a small script to keep both in sync; CI checks key parity across the three files — a missing key fails the build).
- Dates: `Intl.DateTimeFormat(lang + '-u-tz-utc' + offset)` with the user's saved offset; FA uses Persian calendar via `Intl` (`fa-IR` default calendar) — the feature file's date examples (`30.09 18:00`) parse per-language.
- Every bot string is behind `t()` — tests assert no hardcoded strings in `lib/render/` output for the three languages (QA doc §10).
- Language selector switches everything immediately (bot re-renders in place; Mini App persists via `setLanguage` endpoint; both directions consistent).

---

## 14. Scaling & capacity plan for 100k MAU

Numbers computed in `scripts/capacity-model.mjs` (plain JS, no runtime Python; all derived from official limits in the FAQ + measured interaction depths; assumptions stated below).

### 14.1 Traffic model

| Scenario | DAU | Updates/day | Avg upd/s | p95 upd/s (×6 burst) | Bot API calls/s at p95 (×2.2) |
| --- | --- | --- | --- | --- | --- |
| Conservative | 10,000 | 30,000 | 0.35 | 2.1 | 4.6 |
| Expected | 15,000 | 90,000 | 1.04 | 6.3 | 13.8 |
| Peak day | 25,000 | 300,000 | 3.5 | 20.8 | 45.8 |

Assumptions (stated, not hidden): 6 updates per active user-day (menu taps, wizard steps, join checks); 15% of MAU active daily on average, 25% on peak; 2.2 Bot API calls per inbound update (answer callback + edit screen; some flows 1, wizard free-text 2–3); burst multiplier 6× for tap-storms around viral giveaway endings.

**Verdict: headroom is comfortable.** V8-isolate invocations absorb p95 bursts linearly; our only real ceilings are the **broadcast cap (~30 msg/s free)** and **schedule serialization (L4)** — both engineered around (§10 pacing, §9.4 thin sweeps).

### 14.2 The specific scale risks and our answers

| Risk | Magnitude at 100k MAU | Mitigation in design |
| --- | --- | --- |
| Broadcast flood-control (429 storms) | 100k users = ~56 min at free cap | Self-pacing worker at ~20–25 msg/s; `retry_after` honored with same-cursor re-enqueue (§10.1); 403s auto-prune blocked users |
| Giveaway-end tap storm | thousands of joins in the final minutes of a big giveaway | joins are inserts + `kv.incr` (atomic); participant-count button updates debounced (60 s) via one task per giveaway, not per join |
| Draw of 100k participants × 1000 winners | 0.8 MB id array; Fisher-Yates in-isolate | paged participant loading (5k/page); verification batched 25 winners/run (§9.5) |
| Scheduled-task pileup | draws ending simultaneously (e.g. midnight UTC) | sweep enqueues per-due giveaways as separate tasks (parallel invocations); the schedule itself stays thin (L4) |
| `getChatMember` fan-out | 10 channels × N joins | 300 s memo per (user, chat); `chat_member` updates invalidate on real join/leave events; join flow re-verifies at draw time anyway |
| kv value budget (64 KB) | wizard drafts with big posts | big payloads spill to `drafts` table; kv stores pointer + small state (L8) |
| Task-queue depth visibility | invisible without instrumentation | every enqueued job family increments `kv.incr('q:<task>')`, decremented on completion; admin Overview reads the counters |

### 14.3 Storage growth

Users ~40 MB, participants ~90 MB at 100k MAU with 6 participations/user average (capacity model). SQLite handles this comfortably; `orphanSweep` + draft expiry keep growth linear, not superlinear. `tokenLedger` grows ~1 row/user-event — a nightly rollup task (Phase 1.1 candidate) can compress rows older than 90 days if ever needed; not required at launch.

### 14.4 What does NOT scale with us (platform-managed)

Webhook management, isolate scaling, DB persistence, TLS, Mini App hosting — all platform-owned per the Serverless guide; our ops surface is `status/diff/push/migrate/run/tasks` (§19).

---

## 15. Reliability, errors, retries, idempotency

### 15.1 Error taxonomy & handling rules

| Error | Where | Handling |
| --- | --- | --- |
| `BotApiError` 429 (`parameters.retry_after`) | any send | Same-cursor re-enqueue with `delay: retry_after + 1` (broadcast/verify/dm tasks); in handlers: drop the action, show localized "slow down" toast |
| `BotApiError` 403 (user blocked bot) | DMs | `users.blocked=1`; skip in future batches (self-healing list) |
| `BotApiError` 400 "message is not modified" | edits | Swallow (R2) |
| `BotApiError` 400 "message to edit not found" | edits | Re-render a fresh screen instead of editing |
| `BotApiError` 403 "bot is not admin / kicked" | publish/edit channel post | giveaway `status` stays; owner DM'd "bot lost admin in «Channel» — re-add to continue"; retry task once daily via sweep until owner fixes (max 7 days, then auto-cancel with notice) |
| `TaskError` (enqueue refused) | code bugs | Surface in logs; never crash the handler — user gets generic localized error, job retried by sweep |
| `KvError/CacheError` `LIMIT_EXCEEDED` | oversized drafts | spill to `drafts` table (L8 fallback path always written first) |
| `KvError/CacheError` `RATE_LIMITED` | consistent reads/listings | fail the operation gracefully; next run picks it up (per guide: never wait out a rate limit inside a run) |
| `EndpointError` | Mini App endpoints | user-facing `code` + localized message (§12.3) |
| Unexpected throw in handler | anywhere | `console.error` (captured with stack per platform logging); user sees localized generic error; **no raw error text to users** |

### 15.2 Idempotency contract (the no-bugs backbone)

Every side-effectful operation has exactly one of these guards:

1. **Unique DB constraint** — joins (`uq_participant`), referrals (`uq_referral`), winners (`uq_winner`), user-channel pairs.
2. **Guarded status UPDATE** — `UPDATE … WHERE status IN (…)` (draws, cancels, publishes, edits' version bump).
3. **kv claim key** (`kv.add` / `cache.add`) — task send-claims (`sent:…`), locks (`lock:draw`, `lock:broadcast`, `lock:join`), daily tokens, device fingerprints.
4. **kv atomic counter** (`kv.incr`) — participant counters, token balances, flood guards, queue depth.

The testing doc's job (its §7.1 Idempotency & race battery) is to fire every one of these operations **twice concurrently** and assert exactly-once side effects.

### 15.3 Failure injection expectations (design intent, verified in QA doc)

- A task killed mid-broadcast leaves the job claimable: claims expire (TTL 6 h); the admin "resume" action re-enqueues from last cursor (cursor is in kv job state, updated per batch) — no message is re-sent to anyone because `sent:` claims are per-user id in the job.
- A crashed draw: lock TTL (5 min) expires; the sweep's **verifying-scan** (§9.4: `status='verifying' AND drawRetryAt <= now - 600`) re-discovers the giveaway once the 10-minute grace passes and re-enqueues. The retried task runs the same path as a first run: step 0 deletes unverified `winners` rows (`DELETE FROM winners WHERE giveawayId=? AND verified=0` — safe because verification hasn't published anything yet), then the retry-capable claim UPDATE of §9.1 (`status='verifying' AND drawRetryAt < now - 600` grace clause) re-claims it, then a fresh draw. If the crash happened *after* verification completed (all winners `verified=1`), step 0 deletes nothing and §9.5's idempotent finalization completes the publish exactly once. A giveaway can never freeze in `verifying`: either it completes on its own, or the sweep re-drives it every minute past the grace.

### 15.4 Consistency vs. availability choices

- Participant counts on buttons may lag (debounced 60 s) — acceptable UX, stated.
- Language cache (30 d) is invalidated on explicit switch — no stale language.
- Membership memos may be ≤ 300 s stale, but the **draw-time re-verification** (§9.5) is the correctness backstop: final winner eligibility always reads live `getChatMember`.
- kv `consistent: true` reads are reserved for the draw's lock read and broadcast job state — the two places staleness would be a correctness bug.

---

## 16. Security & privacy

- **Token handling:** bot token & CLI token never in repo; `.tgcloud/` git-ignored; CI uses `TGCLOUD_TOKEN` env; no token ever appears in logs (CLI redacts by design).
- **initData trust:** platform-verified (L14) — we never hand-roll hash checks; but every endpoint re-checks *authorization* (ownership, status, eligibility) because verification ≠ permission.
- **CallbackData tampering:** grammar is attacker-controllable in principle (any user can craft callback_data through crafted clients); every handler validates: entity ownership (only the giveaway owner sees Edit/Draw/Cancel), status preconditions, numeric ranges. **Callback data is never trusted as authorization** — `gw:cancel:123` from a non-owner renders "not your giveaway".
- **Flood/abuse:** per-user guards (§5.4) + wizard input length caps (post ≤ Telegram media limits; text ≤ 4096; button text ≤ 40; numbers range-checked); captcha attempt counters; advisory device-fingerprint flagging for multi-account review (§8.10 — never auto-blocking).
- **Privacy:** user data limited to what features need (tg id, name at join time, language, premium flag, timezone offset); no phone/email collected; country filter is heuristic (§8.10) and stored as an allowlist on the giveaway only. GDPR-ish rights handled via support (delete = user row + participants rows purge script, admin-triggered) — documented in §11.2 admin Users screen.
- **Content safety:** giveaway posts are user content published to their own channels; we render previews from stored entities verbatim (no extra parsing that could inject markup — entities are Bot API objects, not HTML).
- **Custom emoji:** `tgiosicons` IDs are config constants; if the pack changes, one config edit (no code).

---

## 17. Observability & ops runbook

- **Logs:** `console.*` per platform (captured, `[file:line]`-tagged); `npx tgcloud run` is the inner debug loop. Production debugging: temporary `console.log` in the module + `run` with a crafted payload — never on live traffic.
- **Counters (kv):** `q:<task>` queue gauges, `err:<module>` error counters (incremented in catch blocks), `api:429` global rate-limit hits. Admin Overview renders them.
- **Audit:** admin_audit for control-plane actions (append-only).
- **Daily health sweep (cron 03:00 UTC):** token ledger vs. kv balance reconciliation; orphan scan; stuck-verifying giveaways (>2 h in `verifying` despite the §9.4 retry scan — meaning retries themselves keep failing) alert via admin DM; drafts expiry report.
- **Runbook snippets (ops):**
  - Webhook out of sync after handler deploy → `npx tgcloud webhook sync` (status flags it).
  - Task queue backing up → check `npx tgcloud tasks`; if a broadcast is the cause, admin-cancel it (job flag) and re-run later.
  - Bot kicked from a channel mid-giveaway → sweep's daily owner-DM (auto) — owner re-adds as admin; no data lost.
  - Schema drift → `npx tgcloud status` + `diff`; never `push --force` unless resolving a known single-machine conflict.

---

## 18. Phase 2 isolation (Game Arena)

**Requirement (feature file §5.1): adding games later requires zero refactoring of the giveaway or wallet core.** The architecture reserves:

1. **Module isolation:** all Phase-2 code lives in `lib/domains/games/**` plus **flat** future modules such as `tasks/gameDraw.js` and `endpoints/gameJoin.js` (`tasks/` and `endpoints/` cannot nest). `handlers/` stays untouched; games reuse the `callback_query` router with area prefix `game:`. Giveaway code never imports from `games/`, and `games/` may import only from shared `lib/` (i18n, render, fsm, telegram, security, time, text, config) — never from `lib/giveaways/**`. Enforced by a CI import-lint rule (simple grep script in the QA doc §2.2 `scripts/import-lint.mjs`).
2. **Wallet hooks:** `lib/wallet/stars.js` exists now with a read-only balance API (`getBalance`, `addAuditEntry`) and a **stub `spend()`/`deposit()`** that throws `NOT_IMPLEMENTED` — Phase 2 games call the same interfaces for entry fees / prize funding / creator fees, so the ledger & audit design is settled before any money flows. Stars balance is already surfaced in Profile (§8.9) and the `stars` column exists.
3. **Menu reservation:** `Create a game` main-menu button renders "Coming soon" (disabled state) and routes to `game:enter` callback that answers with the Phase-2 notice — the route exists from day one; the domain behind it does not.
4. **Data isolation:** Phase-2 tables (game sessions, players, wagers) will follow the same laws (no FKs, guarded updates, append-only ledger for money movement) and get their own `lib/domains/games/schema-extension`-style PR — the giveaway tables above are not touched.
5. **Fairness precedent:** the commit-then-reveal RNG module (`lib/security/draw.js`) is domain-neutral (seed → shuffle with cursor) and is the mandated randomness source for Phase-2 games (Poker, Russian Roulette) — same audit story, same testing battery.
6. **One Mini App:** Phase-2 game UI is additional routes in the existing Mini App (`miniapp/src/pages/arena`, later `pages/game`). Do not add a second BotFather Mini App or a second `static` origin. Giveaway page CSS stays out of the games tree.

---

## 19. Deployment & CI/CD

- **Trunk-based, two-step deploys** (L15): PR merges → CI runs unit tests + `npx tgcloud status` (drift check) → `npx tgcloud push` (code only) → release engineer runs `npx tgcloud migrate` **only when schema.js changed**, reading its classification (safe/warning/manual) — warnings are never `--yes`'d.
- **CI gates:** (a) unit tests for `lib/` pure logic; (b) i18n key parity across en/fa/ru; (c) import-lint for domain isolation (§18); (d) `node --check`-style syntax pass over `tgcloud/**`; (e) Mini App build passes and bundle-size budget (≤150 KB gz) enforced.
- **Staging bot:** a second BotFather bot + project clone with its own database — required for the QA doc's integration phases; deploy flow identical. `config.js` reads a `STAGE` module constant (never env at runtime — no env in isolates; staging vs prod is chosen by which project folder you push).
- **Rollback:** `npx tgcloud pull` + revert commit + `push` — deployed state mirrors the folder; DB rollbacks are avoided by design (additive migrations; deprecated columns per guide's `.deprecated()` flow).
- **Release checklist:** see QA doc §15 (the gate list before any prod push).

---

## 20. Open decisions (TBD carried from features file)

These are product decisions the feature file marks TBD; engineering has taken a **stated default** for each so Phase 1 can ship. Any of them can be overridden without architectural change (each is data/config, not structure).

| # | Topic (feature file ref) | Default chosen here | Change cost later |
| --- | --- | --- | --- |
| D1 | Join-page & Active-page UI details (§4.2) | Component inventory in §12.1–12.2 (conditions, checklist, join, tokens panel, cards, inline detail) | Low — pure frontend |
| D2 | Active-page sorting/filtering/pagination (§4.2.2) | Sort: ending-soonest; filter: none; pagination: 20/page infinite scroll | Low |
| D3 | Whether scheduled giveaways appear in Active page | Yes, with `scheduled` badge (they are "active" in the bot per feature file wording) | Low |
| D4 | Exact task types beyond subs/captcha (§4.2.1) | Boosts, Premium, Account level, Countries implemented per §8.10; `profile_filters` reserved JSON | Medium if new verification sources appear |
| D5 | Referral payout rates (§4.4) | Placeholder copy only; `referred_by` tracked from day one (feature file requirement) — no money math in Phase 1 | None (data) |
| D6 | Account-level derivation (§8.10) | Phase 1: level = 0 for everyone (filter off by default); derivation TBD — any formula drops into `lib/users/level.js` | Low |
| D7 | Country determination (§8.10) | Heuristic (language/ietf hints); undeterminable + non-empty allowlist → blocked, message explains why | Medium |
| D8 | Winners announcement format details | Results rich-message with table + fingerprint + collapsed settings; publication mode is the owner’s `Results in channel` choice (§9.7) | Low |
| D9 | Phase-2 game types, Stars roles, prize payout (§5.1) | Out of scope; interfaces reserved (§18) | By design: zero refactor |
| D10 | Captcha exact shape | Arithmetic/custom-emoji slider challenge, server-verified, 5 attempts/10-min cooldown (§12.3) | Low |
| D11 | Cross-posting the giveaway to required-subscription channels (feature file §4.1 A.2 sentence: "If the creator is admin in added channels, the post can also publish there") | **Deferred — not in Phase 1.** The publish task posts to the single run channel only (§8.2). No schema reservation needed (a future `crossPostChannels` JSON column on `giveaways` + a wizard toggle suffice). This entry exists so the implementing AI treats the feature-file sentence as explicitly deferred, not forgotten — do NOT invent cross-posting behavior in Phase 1 tasks. | Low (additive) |
| D12 | Daily-token "day" semantics (feature file §4.1 TOKENS: "daily return visit grants a token") | **User-local calendar day** (not a rolling 24 h): claim key `daily:<gid>:<uid>:<YYYY-MM-DD local>` where the local date is computed from the user's `tzOffsetMin`; TTL 48 h (covers the longest timezone skew). Rationale: "daily" reads as a calendar day to users (a rolling window silently denies a user who claims at 23:00 and returns 23:30 the next day). A user can earn at most one token per giveaway per their own calendar day. | Low |
| D13 | "One device, one entry" semantics (feature file §4.1 C / §4.2.1) | Structural guarantee: one Telegram account = one entry (`uq_participant` unique). The conditions-screen line is informational copy (always ✅); the platform/tgw_version fingerprint is advisory-only abuse signal for admin review (§8.10) — it NEVER auto-rejects (platform+version is shared by millions of devices; false-positive rate is far too high). | Low |
| D14 | News / Support URLs (feature file §4.6) | Placeholders in `config.js` until the real channel/group links are supplied; F-14 asserts against config, not literals | Low |
| D15 | Phase-2 game Mini App surface (feature §4.2 / §5.1) | Same Mini App; routes `/arena` and later `/game/:id`; Phase 1 = empty `pages/arena` + Coming-soon stub; no second Mini App | By design: zero refactor |

**Assumption disclosures (for the record):** traffic model numbers in §14.1 are estimates (labeled); `getUserChatBoosts` requires bot-admin in the boosted channel (checked at intake, L10); paid broadcasts are not assumed (free 30 msg/s cap planned); "3-month fallback" implemented as 90 days.

---

*End of technical specification. Companion document: `spec/03-testing-qa.md` — every law (L1–L18), invariant, and function above has a traceable test case there (traceability matrix, QA doc §16).*
