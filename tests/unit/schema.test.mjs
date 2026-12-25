// Schema inventory regression (task 1.1; spec 02 §5.2 canonical listing).
// Pure Node: parses tgcloud/schema.js as source text (no SDK import).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const SCHEMA_URL = new URL('../../tgcloud/schema.js', import.meta.url);
const SCHEMA_PATH = fileURLToPath(SCHEMA_URL);

const EXPECTED_IMPORT =
  "import { table, integer, text, boolean, json, index, unique, uniqueIndex, sql } from 'sdk/db';";

const EXPECTED_TABLES = {
  users: {
    table: 'users',
    columns: [
      "id: integer('id').primaryKey({ autoIncrement: true })",
      "tgId: integer('tg_id').notNull().unique()",
      "lang: text('lang').notNull().default('en')",
      "tzOffsetMin: integer('tz_offset_min')",
      "isPremium: boolean('is_premium').default(false)",
      "started: boolean('started').default(false)",
      "blocked: boolean('blocked').default(false)",
      "referredBy: integer('referred_by')",
      "referralCode: text('referral_code').unique()",
      "accountLevel: integer('account_level').default(0)",
      "starsBalance: integer('stars_balance').notNull().default(0)",
      "lastSeen: integer('last_seen', { mode: 'timestamp' })",
      "createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`)",
    ],
    constraints: [
      "tgIdx: index('idx_users_tg').on(t.tgId)",
      "refIdx: index('idx_users_ref_by').on(t.referredBy)",
    ],
  },
  channels: {
    table: 'channels',
    columns: [
      "id: integer('id').primaryKey({ autoIncrement: true })",
      "tgChatId: integer('tg_chat_id').notNull()",
      "username: text('username')",
      "title: text('title').notNull()",
      "type: text('type').notNull().default('channel')",
      "isBotAdmin: boolean('is_bot_admin').default(false)",
      "lastVerifiedAt: integer('last_verified_at', { mode: 'timestamp' })",
      "createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`)",
    ],
    constraints: ["tgIdx: uniqueIndex('uq_channels_tgid').on(t.tgChatId)"],
  },
  userChannels: {
    table: 'user_channels',
    columns: [
      "id: integer('id').primaryKey({ autoIncrement: true })",
      "userId: integer('user_id').notNull()",
      "channelId: integer('channel_id').notNull()",
      "role: text('role').notNull().default('owner')",
      "createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`)",
    ],
    constraints: [
      "uq: unique('uq_user_channel').on(t.userId, t.channelId)",
      "userIdx: index('idx_uc_user').on(t.userId)",
    ],
  },
  giveaways: {
    table: 'giveaways',
    columns: [
      "id: integer('id').primaryKey({ autoIncrement: true })",
      "ownerId: integer('owner_id').notNull()",
      "channel: integer('channel_id').notNull()",
      "status: text('status').notNull().default('draft')",
      "postMedia: json('post_media')",
      "postText: text('post_text')",
      "postEntities: json('post_entities')",
      "joinBtnText: text('join_btn_text').notNull().default('Join')",
      "joinBtnStyle: text('join_btn_style').notNull().default('default')",
      "winnerCount: integer('winner_count').notNull().default(1)",
      "endCondition: text('end_condition').notNull().default('by_time')",
      "endAt: integer('end_at')",
      "targetCount: integer('target_count')",
      "fallbackAt: integer('fallback_at')",
      "resultsInChannel: text('results_in_channel').notNull().default('separate_post')",
      "captchaOn: boolean('captcha_on').notNull().default(true)",
      "premiumOnly: boolean('premium_only').notNull().default(false)",
      "minAccountLevel: integer('min_account_level')",
      "channelBoosts: integer('channel_boosts')",
      "countries: json('countries')",
      "profileFilters: json('profile_filters')",
      "dailyTokenOn: boolean('daily_token_on').notNull().default(true)",
      "friendsOnlyOn: boolean('friends_only_on').notNull().default(false)",
      "scheduledAt: integer('scheduled_at')",
      "publishedAt: integer('published_at', { mode: 'timestamp' })",
      "publishedMessageId: integer('published_message_id')",
      "drawState: json('draw_state')",
      "drawRetryAt: integer('draw_retry_at')",
      "participantsCount: integer('participants_count').notNull().default(0)",
      "fakeEntriesCount: integer('fake_entries_count').notNull().default(0)",
      "tokensCount: integer('tokens_count').notNull().default(0)",
      "version: integer('version').notNull().default(0)",
      "createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`)",
      "updatedAt: integer('updated_at', { mode: 'timestamp' }).default(sql`(unixepoch())`)",
    ],
    constraints: [
      "ownerIdx: index('idx_gw_owner').on(t.ownerId, t.status)",
      "statusIdx: index('idx_gw_status').on(t.status, t.endAt)",
      "pubIdx: index('idx_gw_pub').on(t.publishedAt)",
    ],
  },
  giveawayChannels: {
    table: 'giveaway_channels',
    columns: [
      "id: integer('id').primaryKey({ autoIncrement: true })",
      "giveawayId: integer('giveaway_id').notNull()",
      "channelId: integer('channel_id').notNull()",
      "createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`)",
    ],
    constraints: ["uq: unique('uq_gw_channel').on(t.giveawayId, t.channelId)"],
  },
  participants: {
    table: 'participants',
    columns: [
      "id: integer('id').primaryKey({ autoIncrement: true })",
      "giveawayId: integer('giveaway_id').notNull()",
      "userId: integer('user_id').notNull()",
      "tasks: json('tasks')",
      "deviceFp: text('device_fp')",
      "joinedAt: integer('joined_at', { mode: 'timestamp' }).default(sql`(unixepoch())`)",
    ],
    constraints: [
      "uq: unique('uq_participant').on(t.giveawayId, t.userId)",
      "gwIdx: index('idx_part_gw').on(t.giveawayId, t.id)",
    ],
  },
  winners: {
    table: 'winners',
    columns: [
      "id: integer('id').primaryKey({ autoIncrement: true })",
      "giveawayId: integer('giveaway_id').notNull()",
      "userId: integer('user_id').notNull()",
      "rank: integer('rank').notNull()",
      "verified: boolean('verified').notNull().default(false)",
      "removedReason: text('removed_reason')",
      "drawnAt: integer('drawn_at', { mode: 'timestamp' })",
    ],
    constraints: [
      "uq: unique('uq_winner').on(t.giveawayId, t.userId)",
      "gwIdx: index('idx_win_gw').on(t.giveawayId, t.rank)",
    ],
  },
  tokenLedger: {
    table: 'token_ledger',
    columns: [
      "id: integer('id').primaryKey({ autoIncrement: true })",
      "userId: integer('user_id').notNull()",
      "giveawayId: integer('giveaway_id')",
      "reason: text('reason').notNull()",
      "amount: integer('amount').notNull()",
      "createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`)",
    ],
    constraints: ["userIdx: index('idx_tl_user').on(t.userId, t.createdAt)"],
  },
  referrals: {
    table: 'referrals',
    columns: [
      "id: integer('id').primaryKey({ autoIncrement: true })",
      "referrerId: integer('referrer_id').notNull()",
      "invitedId: integer('invited_id').notNull()",
      "createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`)",
    ],
    constraints: [
      "uq: unique('uq_referral').on(t.invitedId)",
      "refIdx: index('idx_ref_referrer').on(t.referrerId)",
    ],
  },
  admins: {
    table: 'admins',
    columns: [
      "id: integer('id').primaryKey({ autoIncrement: true })",
      "tgId: integer('tg_id').notNull().unique()",
      "role: text('role').notNull().default('operator')",
      "addedBy: integer('added_by')",
      "createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`)",
    ],
    constraints: ["tgIdx: index('idx_admins_tg').on(t.tgId)"],
  },
  adminAudit: {
    table: 'admin_audit',
    columns: [
      "id: integer('id').primaryKey({ autoIncrement: true })",
      "adminTgId: integer('admin_tg_id').notNull()",
      "action: text('action').notNull()",
      "payload: json('payload')",
      "createdAt: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`)",
    ],
    constraints: ["adminIdx: index('idx_audit_admin').on(t.adminTgId, t.createdAt)"],
  },
  drafts: {
    table: 'drafts',
    columns: [
      "id: integer('id').primaryKey({ autoIncrement: true })",
      "userId: integer('user_id').notNull()",
      "giveawayId: integer('giveaway_id')",
      "step: text('step').notNull()",
      "data: json('data')",
      "updatedAt: integer('updated_at', { mode: 'timestamp' }).default(sql`(unixepoch())`)",
    ],
    constraints: ["userIdx: unique('uq_draft_user').on(t.userId)"],
  },
};

function cleanDeclaration(rawLine) {
  return rawLine
    .replace(/\/\/.*$/, '')
    .trim()
    .replace(/,$/, '')
    .trim();
}

function parseSchema(source) {
  const tableRe =
    /export const (\w+) = table\('([^']+)', \{([\s\S]*?)\n\}, \(t\) => \(\{\n([\s\S]*?)\n\}\)\);/g;
  const tables = {};
  for (const match of source.matchAll(tableRe)) {
    const [, exportName, tableName, columnBody, constraintBody] = match;
    assert.equal(tables[exportName], undefined, `duplicate export ${exportName}`);
    tables[exportName] = {
      table: tableName,
      columns: columnBody.split('\n').map(cleanDeclaration).filter(Boolean),
      constraints: constraintBody.split('\n').map(cleanDeclaration).filter(Boolean),
    };
  }
  return tables;
}

const source = fs.readFileSync(SCHEMA_PATH, 'utf8');

test('schema.js exposes the canonical 12 tables from spec §5.2', () => {
  const parsed = parseSchema(source);
  assert.deepEqual(Object.keys(parsed), Object.keys(EXPECTED_TABLES));
  for (const [exportName, expected] of Object.entries(EXPECTED_TABLES)) {
    assert.equal(parsed[exportName].table, expected.table, `${exportName} table name`);
  }
  assert.equal((source.match(/^export const /gm) ?? []).length, 12);
});

test('schema.js imports only the canonical SDK schema builders', () => {
  assert.ok(source.includes(EXPECTED_IMPORT), 'canonical import line present');
  assert.equal((source.match(/^import /gm) ?? []).length, 1);
});

test('every table column declaration matches the §5.2 inventory exactly', () => {
  const parsed = parseSchema(source);
  for (const [exportName, expected] of Object.entries(EXPECTED_TABLES)) {
    assert.deepEqual(
      parsed[exportName].columns,
      expected.columns,
      `${expected.table} column inventory`,
    );
  }
});

test('every named index and unique constraint matches the §5.2 inventory exactly', () => {
  const parsed = parseSchema(source);
  const names = [];
  for (const [exportName, expected] of Object.entries(EXPECTED_TABLES)) {
    assert.deepEqual(
      parsed[exportName].constraints,
      expected.constraints,
      `${expected.table} constraints`,
    );
    for (const constraint of parsed[exportName].constraints) {
      const name = /'([^']+)'/.exec(constraint)?.[1];
      assert.ok(name, `constraint name parsed: ${constraint}`);
      names.push(name);
    }
  }
  assert.deepEqual(
    [...names].sort(),
    [
      'idx_admins_tg',
      'idx_audit_admin',
      'idx_gw_owner',
      'idx_gw_pub',
      'idx_gw_status',
      'idx_part_gw',
      'idx_ref_referrer',
      'idx_tl_user',
      'idx_uc_user',
      'idx_users_ref_by',
      'idx_users_tg',
      'idx_win_gw',
      'uq_channels_tgid',
      'uq_draft_user',
      'uq_gw_channel',
      'uq_participant',
      'uq_referral',
      'uq_user_channel',
      'uq_winner',
    ],
  );
});

test('schema.js uses no foreign keys, deprecated columns, or placeholder markers', () => {
  assert.doesNotMatch(source, /\.references\s*\(/);
  assert.doesNotMatch(source, /foreignKey\s*\(/);
  assert.doesNotMatch(source, /\bREFERENCES\b/i);
  assert.doesNotMatch(source, /\bFOREIGN\s+KEY\b/i);
  assert.doesNotMatch(source, /\.deprecated\s*\(/);
  assert.doesNotMatch(source, /\b(?:TOD|FIXM)[OE]\b/);
});

test('giveaways includes drawRetryAt for the §9.1 retry grace', () => {
  const parsed = parseSchema(source);
  assert.ok(
    parsed.giveaways.columns.some((column) => column.startsWith("drawRetryAt: integer('draw_retry_at')")),
  );
});

test('giveaways includes resultsInChannel for feature §4.1 A.7c', () => {
  const parsed = parseSchema(source);
  assert.ok(
    parsed.giveaways.columns.some((column) =>
      column.startsWith("resultsInChannel: text('results_in_channel').notNull().default('separate_post')"),
    ),
  );
});
