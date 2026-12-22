// tgcloud/lib/config.js — single source of truth for cross-cutting constants.
//
// Contract: spec §3 (lib/config.js), §8.11 (News/Support URLs), §16 (tgiosicons
// emoji IDs are config constants), §19 (STAGE is a module constant, never env).
// This module MUST stay import-safe in pure Node: NO sdk imports (QA T-BOUND).
// User-facing copy never lives here — all strings go through lib/i18n/t.js.

/**
 * Platform and product limits, batch sizes, page sizes and timing windows.
 * Sources: spec §8.2, §8.10, §9.2, §9.5, §10.1, §14.2, §16; feature §4.1 A;
 * QA §8.1; implementation plan task 0.3.
 */
export const LIMITS = Object.freeze({
  MAX_REQUIRED_CHANNELS: 10, // max required subscription channels/chats per giveaway (spec §8.2; feature §4.1 A.2)
  WINNERS_MIN: 1, // minimum winner count (spec §8.2; feature §4.1 A.4)
  WINNERS_MAX: 1000, // maximum winner count (spec §8.2; feature §4.1 A.4)
  JOIN_BTN_TEXT_MAX: 40, // max join-button label length in characters (spec §8.2; feature §4.1 A.6a)
  CAPTCHA_MAX_ATTEMPTS: 5, // captcha attempts before lockout (spec §8.10; §20 D10)
  CAPTCHA_COOLDOWN_SEC: 600, // 10-minute captcha cooldown after max attempts (spec §8.10; §20 D10)
  DAILY_TOKEN_WINDOW_SEC: 86400, // 24-hour day length for daily-token windows (spec §8.8; §20 D12)
  FALLBACK_DRAW_DAYS: 90, // by_count fallback draw after 90 days (3 months; spec §9.4; §20 note)
  POST_TEXT_MAX: 4096, // max giveaway post text length (spec §16; Bot API text cap)
  DRAW_PAGE_SIZE: 5000, // participant ids paged per draw run (spec §9.2)
  VERIFY_WINNERS_BATCH: 25, // provisional winners verified per task run (spec §9.5; L3 self-chain)
  BROADCAST_BATCH: 25, // users messaged per broadcast task run (spec §10.1)
  BROADCAST_PAUSE_MS: 1000, // ~1 s self-enqueue delay between batches (~20-25 msg/s, spec §10.1)
  PARTICIPANT_COUNT_DEBOUNCE_SEC: 60, // post-button count edit debounce window (spec §14.2; QA K-12)
  SUBS_MEMO_TTL_SEC: 300, // getChatMember subscription memo TTL (spec §5.4; §8.10)
  FSM_TTL_HOURS: 24, // wizard/FSM state lifetime (spec §5.4; §6.3; task horizon L1)
  DRAFT_SPILL_BYTES: 50 * 1024, // ~50 KB kv draft spill threshold into drafts table (spec §5.4; L8)
  MY_GIVEAWAYS_PAGE_SIZE: 5, // My Giveaways inline page size (spec §7 R3)
  ACTIVE_PAGE_SIZE: 20, // Active Giveaways page size (spec §20 D2; QA E-08)
  SWEEP_MAX_SCAN: 500, // max rows per thin sweep scan query (L4 thin-scanner guard)
  LOST_ADMIN_DAYS: 7, // bot-kicked auto-cancel after 7 days of no re-add (spec §15.1; F-17)
});

/**
 * Wizard FSM key `fsm:<tgId>` — state { step, data } in kv, 24 h TTL.
 * Spec §5.4; §6.3.
 */
export function fsmKey(tgId) {
  return `fsm:${tgId}`;
}

/**
 * Draft snapshot key `draft:<tgId>` — pointer/small snapshot in kv, 24 h TTL.
 * Spec §5.4.
 */
export function draftKey(tgId) {
  return `draft:${tgId}`;
}

/**
 * Command flood-guard key `flood:cmd:<tgId>` — cache atomic counter, 60 s TTL.
 * Spec §5.4; §6.1.
 */
export function floodCmdKey(tgId) {
  return `flood:cmd:${tgId}`;
}

/**
 * Callback flood-guard key `flood:cb:<tgId>` — cache atomic counter, 10 s TTL.
 * Spec §5.4; §6.2.
 */
export function floodCbKey(tgId) {
  return `flood:cb:${tgId}`;
}

/**
 * Draw lock key `lock:draw:<giveawayId>` — cache.add claim, 300 s TTL.
 * Spec §5.4; §9.1.
 */
export function lockDrawKey(giveawayId) {
  return `lock:draw:${giveawayId}`;
}

/**
 * Join lock key `lock:join:<giveawayId>:<userId>` — cache claim, 30 s TTL.
 * Spec §5.4; §12.3.
 */
export function lockJoinKey(giveawayId, userId) {
  return `lock:join:${giveawayId}:${userId}`;
}

/**
 * Broadcast job lock key `lock:broadcast:<jobId>` — kv.add **start-only**
 * claim, 6 h TTL. Continuation chunks must kv.set/refresh this key, not add.
 * Spec §5.4; §10.1.
 */
export function lockBroadcastKey(jobId) {
  return `lock:broadcast:${jobId}`;
}

/**
 * Subscription memo key `subs:<userId>:<chatId>` — cache memo, 300 s TTL.
 * Spec §5.4; §8.10; §6.4 invalidation.
 */
export function subsKey(userId, chatId) {
  return `subs:${userId}:${chatId}`;
}

/**
 * Post participant-count key `cnt:post:<giveawayId>` — cache debounce, 600 s TTL.
 * Spec §5.4; §14.2.
 */
export function cntPostKey(giveawayId) {
  return `cnt:post:${giveawayId}`;
}

/**
 * Language fast-path key `lang:<tgId>` — cache entry; no explicit TTL (cache
 * retains at most 30 days), invalidated on explicit language switch.
 * Spec §5.4 ("none (30 d)"); §15.4.
 */
export function langKey(tgId) {
  return `lang:${tgId}`;
}

/**
 * Idempotent-send claim key `sent:<job>:<id>` — kv.add claim, 72 h TTL.
 * Examples: sentKey('publish', giveawayId), sentKey('results', giveawayId),
 * sentKey(`broadcast:${jobId}`, userId) for per-user broadcast claims.
 * Spec §5.4; L2; §10.3; §15.2.
 */
export function sentKey(job, id) {
  return `sent:${job}:${id}`;
}

/**
 * Timezone mirror key `tz:<tgId>` — kv offset in minutes, persistent (no TTL).
 * Spec §5.4; §8.9.
 */
export function tzKey(tgId) {
  return `tz:${tgId}`;
}

/**
 * Daily-token claim key `daily:<gid>:<uid>:<YYYY-MM-DD>` — kv claim, 48 h TTL,
 * keyed by the user-local calendar day (spec §5.4; §8.8; §20 D12).
 */
export function dailyKey(giveawayId, userId, localDate) {
  return `daily:${giveawayId}:${userId}:${localDate}`;
}

/**
 * Advisory device-fingerprint key `dev:<userId>:<fp>` — kv, 30 d TTL; never
 * blocks a join (spec §5.4; §8.10; §20 D13).
 */
export function devKey(userId, fp) {
  return `dev:${userId}:${fp}`;
}

/**
 * Referral-attribution claim key `reft:<invitedTgId>` — kv once-ever claim,
 * persistent (no TTL). Spec §6.1; §8.8; QA H-03.
 */
export function reftKey(invitedTgId) {
  return `reft:${invitedTgId}`;
}

/**
 * Token display-balance counter key `tokbal:<uid>` — kv atomic counter,
 * persistent (no TTL), reconciled with tokenLedger nightly.
 * Spec §8.8; §9.6; §17.
 */
export function tokbalKey(userId) {
  return `tokbal:${userId}`;
}

/**
 * Task-queue gauge key `q:<task>` — kv counter, persistent (no TTL).
 * Spec §14.2; §17; QA K-09.
 */
export function qKey(task) {
  return `q:${task}`;
}

/**
 * Bot-lost-admin ladder key `lostadmin:<giveawayId>` — kv { firstAt, lastDmAt }.
 * Spec §15.1; F-17 daily retry then auto-cancel at LIMITS.LOST_ADMIN_DAYS.
 * @param {string|number} giveawayId
 * @returns {string}
 */
export function lostAdminKey(giveawayId) {
  return `lostadmin:${giveawayId}`;
}

/**
 * Error counter key `err:<module>` — kv counter, persistent (no TTL).
 * Spec §17; QA §12.
 */
export function errKey(module) {
  return `err:${module}`;
}

/**
 * Broadcast job state key `broadcast:<jobId>` — kv state
 * { sent, failed, cursor, eta, done }, persistent (no TTL).
 * Spec §10.1; §10.2.
 */
export function broadcastStateKey(jobId) {
  return `broadcast:${jobId}`;
}

/**
 * All kv/cache key template functions (spec §5.4 plus the §8.8/§10/§17
 * auxiliary keys). Use these builders — never hand-concatenate key strings.
 */
export const KEYS = Object.freeze({
  fsmKey, // fsm:<tgId>
  draftKey, // draft:<tgId>
  floodCmdKey, // flood:cmd:<tgId>
  floodCbKey, // flood:cb:<tgId>
  lockDrawKey, // lock:draw:<giveawayId>
  lockJoinKey, // lock:join:<giveawayId>:<userId>
  lockBroadcastKey, // lock:broadcast:<jobId>
  subsKey, // subs:<userId>:<chatId>
  cntPostKey, // cnt:post:<giveawayId>
  langKey, // lang:<tgId>
  sentKey, // sent:<job>:<id>
  tzKey, // tz:<tgId>
  dailyKey, // daily:<gid>:<uid>:<YYYY-MM-DD>
  devKey, // dev:<userId>:<fp>
  reftKey, // reft:<invitedTgId>
  tokbalKey, // tokbal:<uid>
  qKey, // q:<task>
  errKey, // err:<module>
  broadcastStateKey, // broadcast:<jobId>
  lostAdminKey, // lostadmin:<giveawayId>
});

/**
 * TTL in seconds for each key builder, matching spec §5.4. `null` means the
 * write passes no explicit ttl: persistent kv keys live forever; cache keys
 * without ttl live at most 30 days (langKey — §5.4 "none (30 d)", §15.4).
 */
export const TTL = Object.freeze({
  fsmKey: LIMITS.FSM_TTL_HOURS * 60 * 60, // 24 h (spec §5.4)
  draftKey: 24 * 60 * 60, // 24 h (spec §5.4)
  floodCmdKey: 60, // 60 s (spec §5.4)
  floodCbKey: 10, // 10 s (spec §5.4)
  lockDrawKey: 300, // 5 min (spec §5.4; §9.1)
  lockJoinKey: 30, // 30 s (spec §5.4)
  lockBroadcastKey: 6 * 60 * 60, // 6 h (spec §5.4; §10.1)
  subsKey: LIMITS.SUBS_MEMO_TTL_SEC, // 300 s (spec §5.4; §8.10)
  cntPostKey: 600, // 10 min (spec §5.4)
  langKey: null, // no explicit ttl; cache max 30 d (spec §5.4; §15.4)
  sentKey: 72 * 60 * 60, // 72 h (spec §5.4)
  tzKey: null, // persistent kv, no ttl (spec §5.4)
  dailyKey: 48 * 60 * 60, // 48 h (spec §5.4; §8.8; §20 D12)
  devKey: 30 * 24 * 60 * 60, // 30 d (spec §5.4; L8 max)
  reftKey: null, // persistent once-ever claim (spec §8.8)
  tokbalKey: null, // persistent display counter (spec §8.8)
  qKey: null, // persistent queue gauge (spec §17)
  errKey: null, // persistent error counter (spec §17)
  broadcastStateKey: null, // persistent job state (spec §10.1)
  lostAdminKey: null, // persistent lost-admin ladder (spec §15.1; F-17)
});

/**
 * Store for each key builder: 'kv' (persistent) or 'cache' (volatile), per
 * spec §5.4 and the auxiliary key sections.
 */
export const KEY_STORES = Object.freeze({
  fsmKey: 'kv', // persistent FSM state (spec §5.4)
  draftKey: 'kv', // persistent draft snapshot (spec §5.4)
  floodCmdKey: 'cache', // volatile command flood counter (spec §5.4)
  floodCbKey: 'cache', // volatile callback flood counter (spec §5.4)
  lockDrawKey: 'cache', // volatile draw lock claim (spec §5.4; §9.1)
  lockJoinKey: 'cache', // volatile join lock claim (spec §5.4)
  lockBroadcastKey: 'kv', // persistent start-only broadcast job lock (spec §5.4; §10.1)
  subsKey: 'cache', // volatile subscription memo (spec §5.4)
  cntPostKey: 'cache', // volatile count-debounce memo (spec §5.4)
  langKey: 'cache', // volatile language fast-path (spec §5.4)
  sentKey: 'kv', // persistent send claim (spec §5.4; L2)
  tzKey: 'kv', // persistent timezone mirror (spec §5.4)
  dailyKey: 'kv', // persistent daily claim marker (spec §5.4)
  devKey: 'kv', // persistent fingerprint registry (spec §5.4)
  reftKey: 'kv', // persistent once-ever referral claim (spec §8.8)
  tokbalKey: 'kv', // persistent token display counter (spec §8.8)
  qKey: 'kv', // persistent queue gauge (spec §17)
  errKey: 'kv', // persistent error counter (spec §17)
  broadcastStateKey: 'kv', // persistent broadcast job state (spec §10.1)
  lostAdminKey: 'kv', // persistent lost-admin ladder (spec §15.1; F-17)
});

/**
 * Feature-file colour tokens → Bot API button `style` values (spec §7.1).
 * `default` maps to `null`: omit the `style` field from the payload entirely.
 * Shared by render/buttons and every bot screen.
 */
export const STYLES = Object.freeze({
  green: 'success', // green → RichMessageButton/InlineKeyboardButton style success
  blue: 'primary', // blue → style primary
  red: 'danger', // red → style danger
  default: null, // default → omit style field (no `style` key in payload)
});

/**
 * External Telegram links for News/Support (spec §8.11; feature §4.6).
 * PLACEHOLDERS until the operator supplies the real links — replace these two
 * values only; F-14 asserts against config, never hard-coded literals.
 */
export const URLS = Object.freeze({
  NEWS_CHANNEL_URL: 'https://t.me/PLACEHOLDER_NEWS_CHANNEL', // PLACEHOLDER: official News channel link (F-14)
  SUPPORT_GROUP_URL: 'https://t.me/PLACEHOLDER_SUPPORT_GROUP', // PLACEHOLDER: official Support group link (F-14)
});

/**
 * Hardcoded super-admin Telegram user ids (spec §11.1 bootstrap). Only these
 * accounts are `super` (admin console + super-user actions). Changing the
 * list requires a code change — the Admins UI cannot add another super.
 */
export const SUPER_ADMIN_TG_IDS = Object.freeze([
  5582070508, // super-admin Telegram user id
  6082750182, // super-admin Telegram user id
]);

/**
 * True when `tgId` is a bootstrap super-admin (spec §11.1).
 * @param {string|number|null|undefined} tgId
 * @param {readonly number[]} [ids]
 * @returns {boolean}
 */
export function isSuperAdminTgId(tgId, ids = SUPER_ADMIN_TG_IDS) {
  const n = Number(tgId);
  if (!Number.isInteger(n) || n <= 0) return false;
  const list = Array.isArray(ids) ? ids : SUPER_ADMIN_TG_IDS;
  for (const id of list) {
    if (Number(id) === n) return true;
  }
  return false;
}

/**
 * Mini App origin `https://app<id>.tgcloud.ai` (session S2 / S8). Browse is
 * `/browse`; Join uses `/?gw=<id>` (not web_app start_param).
 * @param {string|number|null|undefined} appId
 * @returns {string}
 */
export function miniAppOrigin(appId) {
  if (appId === undefined || appId === null || appId === '') {
    return 'https://app.tgcloud.ai';
  }
  return `https://app${appId}.tgcloud.ai`;
}

/**
 * Active Giveaways Mini App URL (`/browse`).
 * @param {string|number|null|undefined} appId
 * @returns {string}
 */
export function miniAppBrowseUrl(appId) {
  return `${miniAppOrigin(appId)}/browse`;
}

/**
 * Join Mini App URL `/?gw=<id>` (not web_app start_param).
 * @param {string|number|null|undefined} appId
 * @param {string|number} giveawayId
 * @returns {string}
 */
export function miniAppJoinUrl(appId, giveawayId) {
  return `${miniAppOrigin(appId)}/?gw=${giveawayId}`;
}

/**
 * tgiosicons custom-emoji IDs, one named slot per UI icon (spec §16; L13).
 * Single object: if the pack changes, edit this file only (spec §16).
 * PLACEHOLDERS: all ids are null until task 11.1 verifies the live pack
 * (t.me/addemoji/tgiosicons) with the owner's Premium account; the centralized
 * resolver below degrades to plain text while any id is null.
 */
export const EMOJI = Object.freeze({
  MENU: null, // menu/navigation icon (placeholder — verify task 11.1)
  CREATE_GAME: null, // Create a game main-menu row (placeholder — verify task 11.1)
  GIVEAWAYS: null, // Giveaways hub entry (placeholder — verify task 11.1)
  ACTIVE_GIVEAWAYS: null, // Active giveaway / Web App icon (placeholder — verify task 11.1)
  PROFILE: null, // Profile main-menu row (placeholder — verify task 11.1)
  REFERRALS: null, // Referrals main-menu row (placeholder — verify task 11.1)
  COMMANDS: null, // Commands screen (placeholder — verify task 11.1)
  NEWS: null, // News external link (placeholder — verify task 11.1)
  SUPPORT: null, // Support external link (placeholder — verify task 11.1)
  LANGUAGE: null, // Language selector (placeholder — verify task 11.1)
  BACK: null, // Back navigation button (placeholder — verify task 11.1)
  CREATE: null, // Create giveaway action (placeholder — verify task 11.1)
  MY_GIVEAWAYS: null, // My giveaways action (placeholder — verify task 11.1)
  EDIT: null, // Edit giveaway action (placeholder — verify task 11.1)
  LINK_TRACKERS: null, // Link trackers action (placeholder — verify task 11.1)
  DRAW: null, // Draw results action (placeholder — verify task 11.1)
  CANCEL: null, // Cancel/delete action (placeholder — verify task 11.1)
  OPEN_POST: null, // Open channel post link (placeholder — verify task 11.1)
  JOIN: null, // Participant Join action (placeholder — verify task 11.1)
  CHECK: null, // Check again / verify action (placeholder — verify task 11.1)
  SUBSCRIBE: null, // Subscribe/required channel action (placeholder — verify task 11.1)
  CAPTCHA: null, // Captcha task (placeholder — verify task 11.1)
  PREMIUM: null, // Telegram Premium filter (placeholder — verify task 11.1)
  ACCOUNT_LEVEL: null, // Account-level filter (placeholder — verify task 11.1)
  BOOSTS: null, // Channel boosts filter (placeholder — verify task 11.1)
  COUNTRIES: null, // Countries filter (placeholder — verify task 11.1)
  TOKENS: null, // Token balance/ledger display (placeholder — verify task 11.1)
  DAILY_TOKEN: null, // Daily token indicator (placeholder — verify task 11.1)
  FRIENDS: null, // Friends-only / referral indicator (placeholder — verify task 11.1)
  WINNERS: null, // Winners count/result (placeholder — verify task 11.1)
  TIME: null, // Start/results time (placeholder — verify task 11.1)
  RESULTS: null, // Results action/section (placeholder — verify task 11.1)
  DELETE: null, // Delete draft action (placeholder — verify task 11.1)
  LAUNCH: null, // Launch giveaway action (placeholder — verify task 11.1)
  SCHEDULE: null, // Schedule option (placeholder — verify task 11.1)
  RIGHT_AWAY: null, // Right-away publish option (placeholder — verify task 11.1)
  PREVIEW: null, // See the post preview (placeholder — verify task 11.1)
  FILTERS: null, // Entry filters action (placeholder — verify task 11.1)
});

/**
 * Custom-emoji policy (spec §16; L13; §7.1 R4). Every renderer must call
 * resolveEmojiId() so the owner-Premium degrade rule is centralized here.
 */
export const EMOJI_POLICY = Object.freeze({
  PACK_URL: 'https://t.me/addemoji/tgiosicons', // source pack for every EMOJI id (spec §2.3; §16)
  REQUIRE_OWNER_PREMIUM: true, // L13: emit custom emoji fields only with owner Premium
});

/**
 * Resolve a tgiosicons id for rendering, centralizing the L13/R4 degrade rule.
 * Returns null (omit icon_custom_emoji_id / fall back to plain text) when the
 * owner lacks Premium, the name is unknown, or the id is still a placeholder.
 * Spec §16; L13; §7.1 R4.
 */
export function resolveEmojiId(name, { ownerHasPremium = false, ids = EMOJI, policy = EMOJI_POLICY } = {}) {
  if (policy.REQUIRE_OWNER_PREMIUM && !ownerHasPremium) return null;
  if (!name || !Object.prototype.hasOwnProperty.call(ids, name)) return null;
  const id = ids[name];
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/**
 * Main Menu banner placeholder (plan task 2.1; task 11.1). The real banner is
 * uploaded in Phase 8/11 and its Telegram file_id is recorded here.
 */
export const BANNER = Object.freeze({
  FILE_ID: null, // PLACEHOLDER: Telegram file_id for startbanner (task 11.1)
  PATH: 'startbanner.jpg', // reference asset name shown in feature §3
});

/**
 * Deployment stage marker (spec §19). Staging vs production is chosen by
 * which project folder is pushed — never by an environment variable at runtime.
 */
export const PHASE = Object.freeze({
  STAGE: 'staging', // module constant: 'staging' now; production clone sets 'production' in task 11.1
});
