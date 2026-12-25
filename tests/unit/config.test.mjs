// L1 unit suite for tgcloud/lib/config.js (task 0.3).
// Covers: pure-Node import boundary (QA T-BOUND), LIMITS values, key patterns
// and ≤128-char keys at max ids, spec §5.4 TTL table, STYLES completeness,
// URL/emoji placeholders and degrade logic, PHASE constant, documentation of
// every exported constant, and the tgcloud.jsonc final review (spec §2.2).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as config from '../../tgcloud/lib/config.js';
import {
  BANNER,
  EMOJI,
  EMOJI_POLICY,
  KEYS,
  KEY_STORES,
  LIMITS,
  PHASE,
  STYLES,
  TTL,
  SUPER_ADMIN_TG_IDS,
  URLS,
  isSuperAdminTgId,
  resolveEmojiId,
} from '../../tgcloud/lib/config.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONFIG_PATH = path.join(REPO_ROOT, 'tgcloud', 'lib', 'config.js');
const TGCONFIG_PATH = path.join(REPO_ROOT, 'tgcloud.jsonc');
const configSource = fs.readFileSync(CONFIG_PATH, 'utf8');

const MAX_ID = '99999999999999999999'; // 20-digit upper bound for Telegram numeric ids
const MAX_CHAT_ID = `-100${MAX_ID}`;
const MAX_DATE = '2026-12-17'; // YYYY-MM-DD
const MAX_FP = 'f'.repeat(64); // sha256 hex digest
const MAX_JOB = `broadcast:${MAX_ID}`;
const MAX_MODULE = 'tasks/updateParticipantCount';

const KEY_LENGTH_CASES = [
  ['fsmKey', [MAX_ID]],
  ['draftKey', [MAX_ID]],
  ['floodCmdKey', [MAX_ID]],
  ['floodCbKey', [MAX_ID]],
  ['lockDrawKey', [MAX_ID]],
  ['lockJoinKey', [MAX_ID, MAX_ID]],
  ['lockBroadcastKey', [MAX_JOB]],
  ['subsKey', [MAX_ID, MAX_CHAT_ID]],
  ['cntPostKey', [MAX_ID]],
  ['langKey', [MAX_ID]],
  ['sentKey', [MAX_JOB, MAX_ID]],
  ['tzKey', [MAX_ID]],
  ['dailyKey', [MAX_ID, MAX_ID, MAX_DATE]],
  ['devKey', [MAX_ID, MAX_FP]],
  ['spamDeviceKey', [MAX_ID, MAX_FP]],
  ['spamIpKey', [MAX_ID, MAX_FP]],
  ['reftKey', [MAX_ID]],
  ['tokbalKey', [MAX_ID]],
  ['qKey', [MAX_MODULE]],
  ['errKey', [MAX_MODULE]],
  ['broadcastStateKey', [MAX_JOB]],
  ['lostAdminKey', [MAX_ID]],
];

const TTL_TABLE = {
  fsmKey: 24 * 60 * 60, // 24 h
  draftKey: 24 * 60 * 60, // 24 h
  floodCmdKey: 60, // 60 s
  floodCbKey: 10, // 10 s
  lockDrawKey: 300, // 300 s
  lockJoinKey: 30, // 30 s
  lockBroadcastKey: 6 * 60 * 60, // 6 h
  subsKey: 300, // 300 s
  cntPostKey: 600, // 600 s
  langKey: null, // none (cache max 30 d)
  sentKey: 72 * 60 * 60, // 72 h
  tzKey: null, // persistent
  dailyKey: 48 * 60 * 60, // 48 h
  devKey: 30 * 24 * 60 * 60, // 30 d
  spamDeviceKey: 30 * 24 * 60 * 60, // 30 d
  spamIpKey: 30 * 24 * 60 * 60, // 30 d
  reftKey: null, // persistent once-ever claim
  tokbalKey: null, // persistent counter
  qKey: null, // persistent gauge
  errKey: null, // persistent counter
  broadcastStateKey: null, // persistent job state
  lostAdminKey: null, // persistent lost-admin ladder
};

const KEY_STORE_TABLE = {
  fsmKey: 'kv',
  draftKey: 'kv',
  floodCmdKey: 'cache',
  floodCbKey: 'cache',
  lockDrawKey: 'cache',
  lockJoinKey: 'cache',
  lockBroadcastKey: 'kv',
  subsKey: 'cache',
  cntPostKey: 'cache',
  langKey: 'cache',
  sentKey: 'kv',
  tzKey: 'kv',
  dailyKey: 'kv',
  devKey: 'kv',
  spamDeviceKey: 'kv',
  spamIpKey: 'kv',
  reftKey: 'kv',
  tokbalKey: 'kv',
  qKey: 'kv',
  errKey: 'kv',
  broadcastStateKey: 'kv',
  lostAdminKey: 'kv',
};

function extractExportBlock(source, name) {
  const lines = source.split(/\r?\n/);
  const start = lines.findIndex((line) =>
    new RegExp(`^export\\s+(?:const|function)\\s+${name}\\b`).test(line),
  );
  assert.notEqual(start, -1, `export ${name} not found in config.js`);
  if (/^export\s+function\b/.test(lines[start])) {
    return lines.slice(start, lines.findIndex((line, i) => i > start && line === '}') + 1).join('\n');
  }
  const end = lines.findIndex((line, i) => i > start && /^\}\);?$/.test(line));
  assert.notEqual(end, -1, `closing brace for ${name} not found`);
  return lines.slice(start, end + 1).join('\n');
}

describe('config.js import boundary (QA T-BOUND)', () => {
  test('imports cleanly in pure Node and is frozen/import-safe', () => {
    assert.equal(typeof config, 'object');
    assert.equal(typeof LIMITS, 'object');
  });

  test('source has no imports, require(), SDK references, or runtime env reads', () => {
    assert.doesNotMatch(configSource, /^\s*import\b/m, 'config.js must not import any module');
    assert.doesNotMatch(configSource, /\bimport\s*\(/, 'config.js must not dynamically import');
    assert.doesNotMatch(configSource, /\brequire\s*\(/, 'config.js must not call require()');
    assert.doesNotMatch(configSource, /\bfrom\s+['"`](?:sdk|@tgcloud)/, 'config.js must not reference the SDK');
    assert.doesNotMatch(configSource, /\bprocess\.env\b/, 'STAGE is a constant, never runtime env (spec §19)');
    assert.doesNotMatch(configSource, /\bDeno\.env\b/, 'STAGE is a constant, never runtime env (spec §19)');
  });

  test('all exported configuration containers are frozen', () => {
    for (const [name, value] of Object.entries({
      LIMITS,
      KEYS,
      TTL,
      KEY_STORES,
      STYLES,
      URLS,
      EMOJI,
      EMOJI_POLICY,
      BANNER,
      PHASE,
      SUPER_ADMIN_TG_IDS,
    })) {
      assert.ok(Object.isFrozen(value), `${name} must be frozen`);
    }
  });
});

describe('LIMITS', () => {
  test('matches the task 0.3 contract exactly', () => {
    assert.deepEqual({ ...LIMITS }, {
      MAX_REQUIRED_CHANNELS: 10,
      WINNERS_MIN: 1,
      WINNERS_MAX: 1000,
      JOIN_BTN_TEXT_MAX: 40,
      CAPTCHA_MAX_ATTEMPTS: 5,
      CAPTCHA_COOLDOWN_SEC: 600,
      DAILY_TOKEN_WINDOW_SEC: 86400,
      FALLBACK_DRAW_MONTHS: 6,
      POST_TEXT_MAX: 4096,
      DRAW_PAGE_SIZE: 5000,
      VERIFY_WINNERS_BATCH: 25,
      BROADCAST_BATCH: 25,
      BROADCAST_PAUSE_MS: 1000,
      PARTICIPANT_COUNT_DEBOUNCE_SEC: 60,
      SUBS_MEMO_TTL_SEC: 300,
      FSM_TTL_HOURS: 24,
      DRAFT_SPILL_BYTES: 50 * 1024,
      MY_GIVEAWAYS_PAGE_SIZE: 5,
      ACTIVE_PAGE_SIZE: 20,
      SWEEP_MAX_SCAN: 500,
      LOST_ADMIN_DAYS: 7,
    });
  });

  test('values are positive integers and respect invariants', () => {
    assert.equal(Object.keys(LIMITS).length, 21);
    for (const [name, value] of Object.entries(LIMITS)) {
      assert.ok(Number.isInteger(value) && value > 0, `${name} must be a positive integer`);
    }
    assert.ok(LIMITS.WINNERS_MIN < LIMITS.WINNERS_MAX);
    assert.ok(LIMITS.DRAFT_SPILL_BYTES < 64 * 1024, 'draft spill threshold must stay under kv 64 KB limit L8');
    assert.equal(LIMITS.DAILY_TOKEN_WINDOW_SEC, 24 * 60 * 60);
  });
});

describe('KEYS and key builders', () => {
  test('exports every required key builder in KEYS and as named exports', () => {
    const expected = KEY_LENGTH_CASES.map(([name]) => name).sort();
    assert.deepEqual(Object.keys(KEYS).sort(), expected);
    for (const name of expected) {
      assert.equal(typeof KEYS[name], 'function', `KEYS.${name} must be a function`);
      assert.equal(typeof config[name], 'function', `config.${name} must be exported`);
      assert.equal(KEYS[name], config[name], `KEYS.${name} must reference the named export`);
    }
  });

  test('produce the exact spec §5.4 / auxiliary key patterns', () => {
    const expected = {
      fsmKey: ['fsm', '12345'],
      draftKey: ['draft', '12345'],
      floodCmdKey: ['flood:cmd', '12345'],
      floodCbKey: ['flood:cb', '12345'],
      lockDrawKey: ['lock:draw', '77'],
      lockJoinKey: ['lock:join', '77:12345'],
      lockBroadcastKey: ['lock:broadcast', 'job-9'],
      subsKey: ['subs', '12345:-100777'],
      cntPostKey: ['cnt:post', '77'],
      langKey: ['lang', '12345'],
      sentKey: ['sent', 'publish:77'],
      tzKey: ['tz', '12345'],
      dailyKey: ['daily', '77:12345:2026-12-17'],
      devKey: ['dev', '12345:deadbeef'],
      spamDeviceKey: ['spamdev', '77:deadbeef'],
      spamIpKey: ['spamip', '77:deadbeef'],
      reftKey: ['reft', '12345'],
      tokbalKey: ['tokbal', '12345'],
      qKey: ['q', 'drawGiveaway'],
      errKey: ['err', 'handlers/message'],
      broadcastStateKey: ['broadcast', 'job-9'],
      lostAdminKey: ['lostadmin', '77'],
    };
    const calls = {
      fsmKey: ['12345'],
      draftKey: ['12345'],
      floodCmdKey: ['12345'],
      floodCbKey: ['12345'],
      lockDrawKey: ['77'],
      lockJoinKey: ['77', '12345'],
      lockBroadcastKey: ['job-9'],
      subsKey: ['12345', '-100777'],
      cntPostKey: ['77'],
      langKey: ['12345'],
      sentKey: ['publish', '77'],
      tzKey: ['12345'],
      dailyKey: ['77', '12345', '2026-12-17'],
      devKey: ['12345', 'deadbeef'],
      spamDeviceKey: ['77', 'deadbeef'],
      spamIpKey: ['77', 'deadbeef'],
      reftKey: ['12345'],
      tokbalKey: ['12345'],
      qKey: ['drawGiveaway'],
      errKey: ['handlers/message'],
      broadcastStateKey: ['job-9'],
      lostAdminKey: ['77'],
    };
    for (const [name, [prefix, suffix]] of Object.entries(expected)) {
      const value = KEYS[name](...calls[name]);
      assert.equal(value, `${prefix}:${suffix}`, `${name} pattern mismatch`);
    }
  });

  test('never exceeds 128 chars at max ids (spec L8)', () => {
    for (const [name, args] of KEY_LENGTH_CASES) {
      const key = KEYS[name](...args);
      assert.ok(key.length > 0 && key.length <= 128, `${name} key length ${key.length} > 128: ${key}`);
    }
    // The longest pattern in practice: dev:<maxUserId>:<64-char sha256 fp>.
    const longest = KEYS.devKey(MAX_ID, MAX_FP);
    assert.equal(longest.length, `dev:${MAX_ID}:${MAX_FP}`.length);
    assert.ok(longest.length <= 128);
  });
});

describe('TTL table matches spec §5.4', () => {
  test('TTL contains every key builder with the exact §5.4 values', () => {
    assert.deepEqual({ ...TTL }, TTL_TABLE);
    assert.deepEqual(Object.keys(TTL).sort(), Object.keys(KEYS).sort());
  });

  test('non-null TTLs stay within the 30-day kv/cache cap (spec L8)', () => {
    const THIRTY_DAYS = 30 * 24 * 60 * 60;
    for (const [name, ttl] of Object.entries(TTL)) {
      if (ttl !== null) {
        assert.ok(Number.isInteger(ttl) && ttl > 0, `${name} TTL must be positive integer seconds or null`);
        assert.ok(ttl <= THIRTY_DAYS, `${name} TTL ${ttl} exceeds 30 days`);
      }
    }
    assert.equal(TTL.fsmKey, LIMITS.FSM_TTL_HOURS * 60 * 60);
    assert.equal(TTL.subsKey, LIMITS.SUBS_MEMO_TTL_SEC);
  });

  test('KEY_STORES records the right store for every key builder', () => {
    assert.deepEqual({ ...KEY_STORES }, KEY_STORE_TABLE);
    assert.deepEqual(Object.keys(KEY_STORES).sort(), Object.keys(KEYS).sort());
    for (const [name, store] of Object.entries(KEY_STORES)) {
      assert.ok(store === 'kv' || store === 'cache', `${name} store must be kv or cache`);
    }
  });
});

describe('STYLES', () => {
  test('maps all four feature-file colour tokens to Bot API styles', () => {
    assert.deepEqual({ ...STYLES }, {
      green: 'success',
      blue: 'primary',
      red: 'danger',
      default: null,
    });
    assert.deepEqual(Object.keys(STYLES).sort(), ['blue', 'default', 'green', 'red']);
  });

  test('non-default styles are distinct valid values and default omits style', () => {
    const allowed = new Set(['success', 'primary', 'danger']);
    for (const [token, style] of Object.entries(STYLES)) {
      if (token === 'default') {
        assert.equal(style, null, 'default must omit the style field');
      } else {
        assert.ok(allowed.has(style), `${token} has invalid style ${style}`);
      }
    }
    const nonNull = Object.values(STYLES).filter((value) => value !== null);
    assert.equal(new Set(nonNull).size, nonNull.length);
  });
});

describe('URLS', () => {
  test('exports valid HTTPS News and Support links', () => {
    assert.deepEqual(Object.keys(URLS).sort(), ['NEWS_CHANNEL_URL', 'SUPPORT_GROUP_URL']);
    for (const [name, value] of Object.entries(URLS)) {
      assert.equal(typeof value, 'string', `${name} must be a string`);
      assert.ok(value.length > 0 && !/\s/.test(value), `${name} must be a clean URL`);
      const parsed = new URL(value);
      assert.equal(parsed.protocol, 'https:', `${name} must be HTTPS`);
    }
  });

  test('placeholder status is clearly marked in config comments until real links arrive', () => {
    const usesPlaceholders = Object.values(URLS).some((value) => /PLACEHOLDER/i.test(value));
    if (!usesPlaceholders) return; // real links supplied (task 11.1) — URLs above are still validated
    const block = extractExportBlock(configSource, 'URLS');
    assert.match(block, /PLACEHOLDER/i, 'URLS placeholders must be clearly marked in config comments');
  });
});

describe('EMOJI and centralized degrade policy', () => {
  test('EMOJI is one object of named constants (ids are null placeholders or numeric strings)', () => {
    const entries = Object.entries(EMOJI);
    assert.ok(entries.length >= 20, 'expected named tgiosicons slots');
    const seen = new Set();
    for (const [name, value] of entries) {
      assert.match(name, /^[A-Z][A-Z0-9_]*$/, `${name} must be a named constant key`);
      if (value !== null) {
        assert.match(value, /^[0-9]+$/, `${name} must be a Telegram custom-emoji numeric id or null placeholder`);
        assert.ok(!seen.has(value), `${name} duplicates emoji id ${value}`);
        seen.add(value);
      }
    }
    const hasPlaceholders = entries.some(([, value]) => value === null);
    if (hasPlaceholders) {
      const block = extractExportBlock(configSource, 'EMOJI');
      assert.match(block, /PLACEHOLDER/i, 'unverified emoji ids must be marked for task 11.1 verification');
      assert.match(block, /11\.1/, 'emoji id verification must be assigned to task 11.1');
    }
  });

  test('EMOJI_POLICY pins the tgiosicons pack and owner-Premium requirement', () => {
    assert.equal(EMOJI_POLICY.PACK_URL, 'https://t.me/addemoji/tgiosicons');
    assert.equal(EMOJI_POLICY.REQUIRE_OWNER_PREMIUM, true);
  });

  test('resolveEmojiId centralizes the L13 degrade rule', () => {
    // Current placeholders never emit a bogus id even with owner Premium.
    assert.equal(resolveEmojiId('MENU', { ownerHasPremium: true }), EMOJI.MENU);

    const ids = { MENU: '5368324170671202286', OTHER: null, BAD: 'not-a-number' };
    assert.equal(resolveEmojiId('MENU', { ownerHasPremium: false, ids }), null);
    assert.equal(resolveEmojiId('MENU', { ownerHasPremium: true, ids }), '5368324170671202286');
    assert.equal(resolveEmojiId('OTHER', { ownerHasPremium: true, ids }), null);
    assert.equal(resolveEmojiId('UNKNOWN', { ownerHasPremium: true, ids }), null);
    assert.equal(resolveEmojiId('', { ownerHasPremium: true, ids }), null);
    assert.equal(resolveEmojiId(null, { ownerHasPremium: true, ids }), null);
    assert.equal(resolveEmojiId('toString', { ownerHasPremium: true, ids }), null);
    assert.equal(
      resolveEmojiId('MENU', { ownerHasPremium: true, ids: { MENU: '' } }),
      null,
    );
    assert.equal(
      resolveEmojiId('MENU', { ownerHasPremium: true, ids: { MENU: 12345 } }),
      null,
    );
    // Policy flag is the single switch: disabling it allows ids without Premium.
    assert.equal(
      resolveEmojiId('MENU', {
        ownerHasPremium: false,
        ids,
        policy: { REQUIRE_OWNER_PREMIUM: false },
      }),
      '5368324170671202286',
    );
  });
});

describe('BANNER and PHASE', () => {
  test('BANNER carries the reference asset name and a marked file_id placeholder', () => {
    assert.equal(BANNER.PATH, 'startbanner.jpg');
    assert.ok(BANNER.FILE_ID === null || typeof BANNER.FILE_ID === 'string');
    if (BANNER.FILE_ID === null) {
      const block = extractExportBlock(configSource, 'BANNER');
      assert.match(block, /PLACEHOLDER/i);
    }
  });

  test('PHASE.STAGE is the staging module constant, never runtime env (spec §19)', () => {
    assert.deepEqual({ ...PHASE }, { STAGE: 'staging' });
    assert.equal(config.PHASE.STAGE, 'staging');
  });

  test('SUPER_ADMIN_TG_IDS is the two bootstrap supers', () => {
    assert.deepEqual([...SUPER_ADMIN_TG_IDS], [5582070508, 6082750182]);
    assert.equal(isSuperAdminTgId(5582070508), true);
    assert.equal(isSuperAdminTgId('6082750182'), true);
    assert.equal(isSuperAdminTgId(7), false);
  });
});

describe('documentation completeness', () => {
  test('every exported symbol has a JSDoc block comment', () => {
    const lines = configSource.split(/\r?\n/);
    const exported = Object.keys(config);
    for (const name of exported) {
      const index = lines.findIndex((line) =>
        new RegExp(`^export\\s+(?:const|function)\\s+${name}\\b`).test(line),
      );
      assert.notEqual(index, -1, `export ${name} missing from source scan`);
      let cursor = index - 1;
      while (cursor >= 0 && lines[cursor].trim() === '') cursor -= 1;
      assert.ok(cursor >= 0, `${name} has no preceding documentation`);
      assert.ok(lines[cursor].trim().endsWith('*/'), `${name} must be preceded by a JSDoc block`);
      const start = lines.slice(0, cursor + 1).map((l) => l.trim()).lastIndexOf('/**');
      assert.notEqual(start, -1, `${name} JSDoc block start not found`);
      const doc = lines.slice(start, cursor + 1).join(' ').replace(/\s+/g, ' ').trim();
      assert.ok(doc.length > 20, `${name} documentation is too short`);
    }
  });

  test('every property in config objects carries a documenting comment', () => {
    for (const name of ['LIMITS', 'KEYS', 'TTL', 'KEY_STORES', 'STYLES', 'URLS', 'EMOJI', 'EMOJI_POLICY', 'BANNER', 'PHASE']) {
      const block = extractExportBlock(configSource, name);
      const lines = block.split(/\r?\n/).slice(1); // skip `export const NAME = ...`
      let propertyCount = 0;
      for (const line of lines) {
        const property = line.match(/^\s{2}([A-Za-z0-9_]+)\s*[:,]?\s*/);
        if (!property) continue;
        if (/^\s*\*/.test(line)) continue; // comment line
        propertyCount += 1;
        assert.match(line, /\/\/\s*\S/, `${name}.${property[1]} must have an inline documentation comment`);
      }
      assert.ok(propertyCount > 0, `${name} properties were not detected`);
    }
  });
});

describe('tgcloud.jsonc final review (spec §2.2)', () => {
  test('static block matches the spec verbatim and schedules is configured', () => {
    const parsed = JSON.parse(fs.readFileSync(TGCONFIG_PATH, 'utf8'));
    assert.equal(parsed.$schema, './node_modules/@tgcloud/cli/schema/tgcloud.json');
    assert.deepEqual(parsed.static, {
      source: 'dist',
      spa: true,
      immutable: ['/assets/*'],
    });
    assert.equal(typeof parsed.schedules, 'object');
    assert.ok(parsed.schedules !== null);
    assert.ok(!Array.isArray(parsed.schedules));
  });
});
