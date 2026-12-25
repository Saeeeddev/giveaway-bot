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
  fallbackAt: integer('fallback_at'),                       // created+6 months for by_count giveaways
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
  fakeEntriesCount: integer('fake_entries_count').notNull().default(0), // rejected duplicate device/IP joins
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
