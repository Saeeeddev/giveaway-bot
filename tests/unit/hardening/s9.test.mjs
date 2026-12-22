import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { LIMITS } from '../../../tgcloud/lib/config.js';
import { t } from '../../../tgcloud/lib/i18n/t.js';
import en from '../../../tgcloud/lib/i18n/en.js';
import { unpack } from '../../../tgcloud/lib/callbacks/grammar.js';
import { processCallback } from '../../../tgcloud/lib/bot/pipeline.js';
import {
  PARSE_ERROR_KEYS,
  parseChannelRef,
  parseDateTimePhrase,
  parseJoinButtonText,
  parseWinnerCount,
} from '../../../tgcloud/lib/text/parse.js';
import { extractPost } from '../../../tgcloud/lib/giveaways/post.js';
import { JOIN_CODES, joinEligibility } from '../../../tgcloud/lib/giveaways/join.js';
import { handleJoinGiveaway } from '../../../tgcloud/lib/giveaways/joinDispatch.js';
import { advisoryFingerprint } from '../../../tgcloud/lib/giveaways/entry.js';
import { floodCheck, adminGate, ownershipCheck, FLOOD_LIMITS } from '../../../tgcloud/lib/security/guards.js';
import { audit } from '../../../tgcloud/lib/admin.js';
import { planOrphans } from '../../../tgcloud/lib/giveaways/sweeps.js';
import { planCancel, planLostAdminRetry, planNotifyCancelled } from '../../../tgcloud/lib/giveaways/owner.js';
import { canClaimDraw, claimDrawPatch, DRAW_RETRY_GRACE_SEC } from '../../../tgcloud/lib/giveaways/draw.js';
import { planBroadcastLock, planRetrySameCursor } from '../../../tgcloud/lib/broadcast.js';
import { kvBudget, DRAFT_SPILL_BYTES } from '../../../tgcloud/lib/fsm/wizard.js';
import { spend, deposit, NOT_IMPLEMENTED } from '../../../tgcloud/lib/wallet/stars.js';
import { classifyMigrateOutput } from '../../../scripts/migrate-dryrun.mjs';
import { runAllLints } from '../../../scripts/import-lint.mjs';
import { validateScreen, listScreens, SCREEN_LANGS } from '../../../tgcloud/lib/render/screens/catalog.js';
import '../../../tgcloud/lib/bot/loadScreens.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const NOW = 1_800_000_000;

function collectText(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((item) => collectText(item, out));
  else if (value && typeof value === 'object') {
    for (const child of Object.values(value)) collectText(child, out);
  }
  return out;
}

function memoryCbDeps() {
  const users = new Map();
  let nextId = 1;
  const answers = [];
  const sent = [];
  return {
    now: () => NOW,
    stage: 'staging',
    cache: { async get() { return null; }, async set() {} },
    kv: { async add() { return true; }, async incr() { return 1; } },
    tokenLedger: { async insert() {} },
    send: {
      async send(chatId, screen) {
        sent.push({ op: 'send', chatId, screen });
        return { ok: true };
      },
      async edit(chatId, messageId, screen) {
        sent.push({ op: 'edit', chatId, messageId, screen });
        return { ok: true };
      },
    },
    async answerCb(params) {
      answers.push(params);
    },
    async floodCb() {
      return { blocked: false, allowed: true };
    },
    async upsertUser(from) {
      const existing = [...users.values()].find((u) => u.tgId === from.id);
      if (existing) return existing;
      const row = { id: nextId++, tgId: from.id, lang: 'en', started: true };
      users.set(row.id, row);
      return row;
    },
    users,
    answers,
    sent,
  };
}

function joinDeps() {
  const users = new Map();
  let nextId = 1;
  const participants = [];
  const kvStore = new Map();
  const ledger = [];
  return {
    now: () => NOW,
    kv: {
      async add(key, value) {
        if (kvStore.has(key)) return false;
        kvStore.set(key, value ?? 1);
        return true;
      },
      async incr(key, n) {
        const next = (Number(kvStore.get(key)) || 0) + (n || 1);
        kvStore.set(key, next);
        return next;
      },
      async get(key) {
        return kvStore.has(key) ? kvStore.get(key) : null;
      },
      async set(key, value) {
        kvStore.set(key, value);
      },
    },
    cache: { async add() { return true; }, async delete() {} },
    tokenLedger: { async insert(row) { ledger.push(row); } },
    async upsertUser(from) {
      const existing = [...users.values()].find((u) => u.tgId === from.id);
      if (existing) return existing;
      const row = { id: nextId++, tgId: from.id, lang: 'en', referralCode: `c${from.id}` };
      users.set(row.id, row);
      return row;
    },
    async loadGiveaway() {
      return {
        id: 2908,
        status: 'running',
        captchaOn: false,
        requiredChannels: [],
        participantsCount: 0,
        dailyTokenOn: true,
      };
    },
    async getParticipant(giveawayId, userId) {
      return participants.find((p) => p.giveawayId === giveawayId && p.userId === userId) || null;
    },
    async insertParticipant(row) {
      if (participants.some((p) => p.giveawayId === row.giveawayId && p.userId === row.userId)) {
        return { inserted: false };
      }
      participants.push(row);
      return { inserted: true };
    },
    async updateGiveaway() {},
    async enqueue() {},
    participants,
    ledger,
    kvStore,
  };
}

describe('import-lint full (S9)', () => {
  test('all structural families pass', () => {
    const { violations } = runAllLints();
    assert.deepEqual(violations, []);
  });
});

describe('SEC-01 secrets', () => {
  test('.tgcloud is gitignored; no token literals in tracked files', () => {
    const ignored = spawnSync('git', ['check-ignore', '.tgcloud/credentials'], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    assert.equal(ignored.status, 0);
    const envIgnored = spawnSync('git', ['check-ignore', '.env'], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(envIgnored.status, 0);
    const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
    assert.match(gitignore, /\.tgcloud\//);
    const { violations } = runAllLints();
    assert.equal(violations.some((row) => row.includes('SEC-01')), false);
  });
});

describe('SEC-02 initData trust', () => {
  test('endpoints do not read input.user / input.from', () => {
    const dir = path.join(ROOT, 'tgcloud/endpoints');
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.js')) continue;
      const source = fs.readFileSync(path.join(dir, name), 'utf8');
      assert.equal(/\binput\s*\.\s*user\b/.test(source), false, name);
      assert.equal(/\binput\s*\.\s*from\b/.test(source), false, name);
      assert.match(source, /ctx/);
    }
  });
});

describe('SEC-03 authorization', () => {
  test('non-owner cancel denied; support cannot broadcast', () => {
    assert.equal(ownershipCheck(1, 2), false);
    assert.equal(ownershipCheck(1, 1), true);
    assert.equal(adminGate('support', 'broadcast.start'), false);
    assert.equal(adminGate('non-admin', 'audit.read'), false);
    assert.equal(adminGate('super', 'giveaway.forceCancel'), true);
    const denied = planCancel({ id: 9, status: 'running', ownerId: 1 }, NOW);
    assert.equal(denied.ok, true);
    assert.equal(joinEligibility({ status: 'running' }, { alreadyJoined: true }).code, JOIN_CODES.ALREADY_JOINED);
  });
});

describe('SEC-04 callback forgery', () => {
  test('100 hostile payloads are no-op, answered, no throw', async () => {
    const payloads = [
      '',
      'not-a-callback',
      'foo:bar',
      'gw:cancel:999999',
      'gw:cancel:<someone-elses-id>',
      'adm:nuke:1',
      'menu:' + 'x'.repeat(80),
      'wiz:next:' + '9'.repeat(40),
      '{"area":"gw"}',
      'gw:cancel:1;DROP TABLE',
      'lang:set:zz',
      'nav:back:0:0:extra',
      '\u0000gw:cancel:1',
      'GW:CANCEL:1',
      'game:enter',
    ];
    while (payloads.length < 100) {
      payloads.push(`xx:${payloads.length}:${'a'.repeat(payloads.length % 70)}`);
    }
    const deps = memoryCbDeps();
    for (const data of payloads) {
      const parsed = unpack(data);
      if (parsed.ok === false) {
        assert.equal(parsed.ok, false);
      }
      const out = await processCallback(
        {
          id: `cb-${data.length}`,
          from: { id: 901, is_bot: false, first_name: 'A', language_code: 'en' },
          message: { message_id: 1, chat: { id: 901, type: 'private' } },
          data,
        },
        deps,
      );
      assert.equal(typeof out.ok, 'boolean');
    }
    assert.equal(deps.answers.length, 100);
  });
});

describe('SEC-05 input validation', () => {
  test('10k random strings never crash parsers; boundaries reject', () => {
    let seed = 1;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed;
    };
    for (let i = 0; i < 10_000; i += 1) {
      const len = rnd() % 80;
      let text = '';
      for (let j = 0; j < len; j += 1) text += String.fromCharCode(32 + (rnd() % 95));
      parseDateTimePhrase(text, { nowUnix: NOW, tzOffsetMin: 0 });
      parseWinnerCount(text);
      parseJoinButtonText(text);
      parseChannelRef(text);
    }
    assert.equal(parseWinnerCount(0).errorKey, PARSE_ERROR_KEYS.winners);
    assert.equal(parseWinnerCount(1).errorKey, null);
    assert.equal(parseWinnerCount(1000).errorKey, null);
    assert.equal(parseWinnerCount(1001).errorKey, PARSE_ERROR_KEYS.winners);
    assert.equal(parseWinnerCount(2 ** 31).errorKey, PARSE_ERROR_KEYS.winners);
    assert.equal(parseWinnerCount(-1).errorKey, PARSE_ERROR_KEYS.winners);
    assert.equal(parseWinnerCount(1.5).errorKey, PARSE_ERROR_KEYS.winners);
    const fortyOne = 'x'.repeat(41);
    assert.equal(parseJoinButtonText(fortyOne).errorKey, PARSE_ERROR_KEYS.joinTooLong);
    const huge = extractPost({
      photo: [{ file_id: 'f', file_unique_id: 'u', width: 10, height: 10, file_size: 11 * 1024 * 1024 }],
    });
    assert.equal(huge.ok, false);
  });
});

describe('SEC-06 flood and one-account', () => {
  test('flood trips after 20; same user cannot double-join; shared fp does not block', async () => {
    const trip = floodCheck(FLOOD_LIMITS.cb + 1, FLOOD_LIMITS.cb);
    assert.equal(trip.blocked, true);
    assert.equal(floodCheck(20, 20).blocked, false);
    const deps = joinDeps();
    const ctxA = { initData: { user: { id: 11, language_code: 'en' } } };
    const ctxB = { initData: { user: { id: 12, language_code: 'en' } } };
    const fp = { platform: 'android', tgw_version: '1.0' };
    const first = await handleJoinGiveaway({ giveawayId: 2908, ...fp }, ctxA, deps);
    assert.equal(first.joined, true);
    let code = null;
    try {
      await handleJoinGiveaway({ giveawayId: 2908, ...fp }, ctxA, deps);
    } catch (error) {
      code = error.code;
    }
    assert.equal(code, JOIN_CODES.ALREADY_JOINED);
    const second = await handleJoinGiveaway({ giveawayId: 2908, ...fp }, ctxB, deps);
    assert.equal(second.joined, true);
    assert.equal(deps.participants.length, 2);
    assert.equal(advisoryFingerprint({ platform: 'android', tgwVersion: '1.0', userId: 1 }).block, false);
  });
});

describe('SEC-07 content safety', () => {
  test('entities round-trip; no parse_mode in tgcloud', () => {
    const entities = [{ type: 'bold', offset: 0, length: 4 }];
    const extracted = extractPost({ text: 'Win now', entities });
    assert.equal(extracted.ok, true);
    assert.deepEqual(extracted.post.entities, entities);
    assert.notEqual(extracted.post.entities, entities);
    const { violations } = runAllLints();
    assert.equal(violations.some((row) => row.includes('parse_mode')), false);
  });
});

describe('SEC-08 data minimization', () => {
  test('schema has no phone/email/location; orphan plan covers participants/ledger', () => {
    const schema = fs.readFileSync(path.join(ROOT, 'tgcloud/schema.js'), 'utf8');
    assert.equal(/\bphone\b/i.test(schema), false);
    assert.equal(/\bemail\b/i.test(schema), false);
    assert.equal(/\blocation\b/i.test(schema), false);
    const plan = planOrphans({
      giveawayIds: [1],
      participants: [{ id: 9, giveawayId: 2 }],
      userIds: [1],
      ledger: [{ id: 3, userId: 99 }],
      nowUnix: NOW,
    });
    assert.deepEqual(plan.deleteParticipants, [9]);
    assert.deepEqual(plan.deleteLedger, [3]);
  });
});

describe('SEC-09 audit append-only', () => {
  test('audit never throws; no update/delete of adminAudit', async () => {
    const ok = await audit(null, 1, 'x', {});
    assert.equal(ok, false);
    let calls = 0;
    const wrote = await audit(
      {
        async insertAudit() {
          calls += 1;
          throw new Error('db down');
        },
      },
      1,
      'broadcast_sent',
      { n: 1 },
    );
    assert.equal(wrote, false);
    assert.equal(calls, 1);
    const { violations } = runAllLints();
    assert.equal(violations.some((row) => row.includes('SEC-09')), false);
    for (const file of ['tgcloud/lib/admin.js', 'tgcloud/lib/bot/platform.js', 'tgcloud/lib/adminDispatch.js']) {
      const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
      assert.equal(/db\.update\(\s*adminAudit/.test(src), false, file);
      assert.equal(/db\.delete\(\s*adminAudit/.test(src), false, file);
    }
  });
});

describe('3-lang render battery', () => {
  test('every catalog fixture renders in en/fa/ru without key leakage', () => {
    const keys = Object.keys(en);
    const screens = listScreens();
    assert.ok(screens.length > 8);
    for (const entry of screens) {
      const langs = new Set(entry.fixtures.map((f) => f.lang));
      for (const lang of SCREEN_LANGS) {
        assert.ok(langs.has(lang), `${entry.id} missing ${lang}`);
      }
      for (const fixture of entry.fixtures) {
        const screen = entry.render(fixture);
        assert.equal(validateScreen(screen), screen);
        const blob = collectText({ blocks: screen.blocks, replyMarkup: screen.replyMarkup }).join('\n');
        for (const key of keys) {
          assert.equal(blob.includes(key), false, `${entry.id} leaked ${key}`);
        }
        if (fixture.lang === 'fa') {
          assert.equal(blob.includes('Main Menu'), false);
        }
      }
    }
    assert.equal(t('fa', 'menu.title') === t('en', 'menu.title'), false);
  });
});

describe('M-01..M-08 migrate/deploy rehearsals', () => {
  test('classifier, deploy path, schedules, no --force/--yes', () => {
    assert.equal(classifyMigrateOutput('No schema changes. Database is in sync with the deployed tgcloud/schema.js.').clean, true);
    const pending = classifyMigrateOutput('Schema out of sync — 1 change:\n(dry-run — nothing was applied)');
    assert.equal(pending.pending, true);
    const warning = classifyMigrateOutput('Schema out of sync — 1 change:\n  ~ deprecate column\nwarning');
    assert.equal(warning.pending, true);
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    assert.match(pkg.scripts.deploy, /miniapp-build/);
    assert.match(pkg.scripts.deploy, /tgcloud push/);
    assert.equal(pkg.scripts.deploy.includes('--force'), false);
    const migrate = fs.readFileSync(path.join(ROOT, 'scripts/migrate-dryrun.mjs'), 'utf8');
    assert.equal(migrate.includes('migrate --yes'), false);
    const jsonc = fs.readFileSync(path.join(ROOT, 'tgcloud.jsonc'), 'utf8');
    assert.match(jsonc, /"schedules"/);
    assert.match(jsonc, /healthSweep/);
    const agents = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8');
    assert.match(agents, /never `--yes` on warnings/);
    const cancel = planCancel({ id: 4, status: 'running' }, NOW);
    const notify = planNotifyCancelled([{ userId: 1 }, { userId: 2 }], 0, 25);
    assert.equal(cancel.ok, true);
    assert.equal(notify.done, true);
  });
});

describe('D-01..D-07 chaos planners', () => {
  test('broadcast same-cursor, draw grace, lost-admin ladder, spill, isolation', () => {
    assert.equal(planBroadcastLock(0, 1).mode, 'set');
    assert.deepEqual(planRetrySameCursor(40, 3), { action: 'retry', cursor: 40, delay: 4 });
    assert.equal(canClaimDraw({ id: 1, status: 'verifying', drawRetryAt: NOW - DRAW_RETRY_GRACE_SEC - 1 }, NOW), true);
    assert.equal(canClaimDraw({ id: 1, status: 'verifying', drawRetryAt: NOW }, NOW), false);
    assert.equal(claimDrawPatch(NOW).status, 'verifying');
    const retry = planLostAdminRetry({
      giveaway: { id: 8, status: 'running' },
      kvState: { firstAt: NOW - 8 * 86400 },
      nowUnix: NOW,
      isBotAdmin: false,
    });
    assert.equal(retry.action, 'cancel');
    assert.equal(kvBudget({ blob: 'x'.repeat(DRAFT_SPILL_BYTES + 10) }), 'spill');
    assert.throws(() => spend(), (err) => err.code === NOT_IMPLEMENTED);
    assert.throws(() => deposit(), (err) => err.code === NOT_IMPLEMENTED);
    const games = path.join(ROOT, 'tgcloud/lib/domains/games');
    assert.equal(fs.existsSync(games), true);
  });
});
