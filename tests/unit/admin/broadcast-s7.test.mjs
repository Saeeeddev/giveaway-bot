import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { processCallback, processMessage } from '../../../tgcloud/lib/bot/pipeline.js';
import { adminGate } from '../../../tgcloud/lib/security/guards.js';
import { KEYS, SUPER_ADMIN_TG_IDS } from '../../../tgcloud/lib/config.js';
import {
  eligibleBroadcastUsers,
  isStartCursor,
  nextBroadcastBatch,
  planBroadcastLock,
  planRetrySameCursor,
} from '../../../tgcloud/lib/broadcast.js';
import { runBroadcastChunk } from '../../../tgcloud/lib/giveaways/broadcastDispatch.js';
import {
  AUDIT_ACTIONS,
  lastAuditPage,
  overviewCounters,
  healthAlertText,
  planHealth,
  resolveAdminRole,
} from '../../../tgcloud/lib/admin.js';
import { handleAdminCallback, handleAdminText, openAdminConsole } from '../../../tgcloud/lib/adminDispatch.js';
import { unpack, pack } from '../../../tgcloud/lib/callbacks/grammar.js';
import { validateScreen } from '../../../tgcloud/lib/render/screens/catalog.js';
import { renderAdminHome } from '../../../tgcloud/lib/render/screens/admin.js';
import { SEND_ACTIONS } from '../../../tgcloud/lib/telegram/send.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const NOW = 1_800_000_000;

function syntheticUsers(n, extra = {}) {
  const rows = [];
  for (let i = 1; i <= n; i += 1) {
    rows.push({
      id: i,
      tgId: 1000 + i,
      started: 1,
      blocked: extra.blocked && extra.blocked.has(i) ? 1 : 0,
      lang: 'en',
    });
  }
  return rows;
}

function memoryBroadcast(users, extra = {}) {
  const kvStore = extra.kvStore || new Map();
  const sentTo = extra.sentTo || [];
  const blocked = extra.blockedIds || new Set();
  const enqueued = extra.enqueued || [];
  let fail429 = extra.fail429 || 0;
  const fail403 = extra.fail403 || new Set();
  return {
    kvStore,
    sentTo,
    enqueued,
    kv: {
      async get(key) {
        return kvStore.has(key) ? kvStore.get(key) : null;
      },
      async set(key, value) {
        kvStore.set(key, value);
      },
      async add(key, value) {
        if (kvStore.has(key)) return false;
        kvStore.set(key, value ?? 1);
        return true;
      },
      async delete(key) {
        return kvStore.delete(key);
      },
    },
    async listBroadcastUsers(cursor) {
      return users.filter((u) => u.id > cursor && !blocked.has(u.id) && u.blocked !== 1 && u.blocked !== true);
    },
    async sendDm(tgId, screen) {
      const user = users.find((u) => u.tgId === tgId);
      if (user && fail403.has(user.id)) {
        return { ok: false, action: SEND_ACTIONS.BLOCKED };
      }
      if (fail429 > 0) {
        fail429 -= 1;
        return { ok: false, action: SEND_ACTIONS.RETRY, retryAfter: 2 };
      }
      sentTo.push(tgId);
      return { ok: true, screen };
    },
    async markBlocked(userId) {
      blocked.add(userId);
      const row = users.find((u) => u.id === userId);
      if (row) row.blocked = 1;
    },
    async enqueue(name, payload, opts) {
      enqueued.push({ name, payload, opts });
    },
  };
}

describe('source purity', () => {
  test('S7 lib never imports sdk', () => {
    for (const file of [
      'broadcast.js',
      'admin.js',
      'adminDispatch.js',
      'giveaways/broadcastDispatch.js',
      'render/screens/admin.js',
    ]) {
      const src = fs.readFileSync(path.join(REPO_ROOT, 'tgcloud/lib', file), 'utf8');
      assert.equal(/from ['"]sdk/.test(src), false, file);
    }
  });

  test('no update/delete of admin_audit', () => {
    function walk(dir) {
      const out = [];
      for (const name of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, name.name);
        if (name.isDirectory()) out.push(...walk(full));
        else if (name.name.endsWith('.js')) out.push(full);
      }
      return out;
    }
    for (const file of walk(path.join(REPO_ROOT, 'tgcloud'))) {
      const src = fs.readFileSync(file, 'utf8');
      assert.equal(/db\.update\(\s*adminAudit/.test(src), false, file);
      assert.equal(/db\.delete\(\s*adminAudit/.test(src), false, file);
    }
  });
});

describe('K-07 broadcastChunk 100 users chained', () => {
  test('100 sent once; continuation not blocked by start lock; 403 marks blocked', async () => {
    const users = syntheticUsers(100);
    users[2].blocked = 0;
    const deps = memoryBroadcast(users, { fail403: new Set([3]) });
    const jobId = 'job100';
    deps.kvStore.set(KEYS.broadcastStateKey(jobId), {
      cursor: 0,
      sent: 0,
      failed: 0,
      done: false,
      cancelled: false,
      text: 'hello',
    });
    let cursor = 0;
    let runs = 0;
    let last;
    do {
      runs += 1;
      last = await runBroadcastChunk({ jobId, text: 'hello', cursor }, deps);
      cursor = last.cursor ?? cursor;
    } while (last.chained);
    assert.equal(last.done, true);
    assert.ok(runs >= 4);
    const unique = new Set(deps.sentTo);
    assert.equal(unique.size, deps.sentTo.length);
    assert.equal(deps.sentTo.includes(1003), false);
    assert.equal(users[2].blocked, 1);
    const job = deps.kvStore.get(KEYS.broadcastStateKey(jobId));
    assert.equal(job.done, true);
    assert.equal(job.sent + job.failed, 100);
    assert.equal(planBroadcastLock(25).mode, 'set');
    assert.equal(planBroadcastLock(0).mode, 'add');
  });
});

describe('K-08 429 same cursor no dupes', () => {
  test('retry_after re-enqueues same cursor; claims prevent double send', async () => {
    const users = syntheticUsers(25);
    const deps = memoryBroadcast(users, { fail429: 1 });
    const jobId = 'job429';
    deps.kvStore.set(KEYS.broadcastStateKey(jobId), {
      cursor: 0,
      sent: 0,
      failed: 0,
      done: false,
      cancelled: false,
      text: 'x',
    });
    const first = await runBroadcastChunk({ jobId, text: 'x', cursor: 0 }, deps);
    assert.equal(first.retry, true);
    assert.equal(first.cursor, 0);
    assert.equal(deps.enqueued[0].payload.cursor, 0);
    assert.equal(deps.enqueued[0].payload.attempt, 1);
    assert.equal(planRetrySameCursor(0, 2).delay, 3);
    const second = await runBroadcastChunk(
      { jobId, text: 'x', cursor: 0, attempt: 1 },
      deps,
    );
    assert.equal(Boolean(second.done || second.chained), true);
    const unique = new Set(deps.sentTo);
    assert.equal(unique.size, deps.sentTo.length);
  });
});

describe('F-15 / F-16 admin console', () => {
  function adminDeps(role) {
    const kvStore = new Map();
    const auditRows = [];
    const admins = role ? [{ tgId: 7, role }] : [];
    const giveaways = [{ id: 88, status: 'running', ownerId: 1, channel: 1 }];
    const enqueued = [];
    return {
      kvStore,
      auditRows,
      enqueued,
      giveaways,
      now: () => NOW,
      kv: {
        async get(key) {
          return kvStore.has(key) ? kvStore.get(key) : null;
        },
        async set(key, value) {
          kvStore.set(key, value);
        },
        async add(key, value) {
          if (kvStore.has(key)) return false;
          kvStore.set(key, value ?? 1);
          return true;
        },
      },
      async getAdmin(tgId) {
        return admins.find((a) => a.tgId === tgId) || null;
      },
      async insertAudit(row) {
        auditRows.push({ id: auditRows.length + 1, createdAt: NOW, ...row });
      },
      async listAudit() {
        return auditRows;
      },
      async listAdmins() {
        return admins;
      },
      async listAllGiveaways() {
        return giveaways;
      },
      async listUsers() {
        return [];
      },
      async listBroadcastJobs() {
        return [];
      },
      async enqueue(name, payload) {
        enqueued.push({ name, payload });
      },
      async forceCancelGiveaway(id) {
        const row = giveaways.find((g) => g.id === id);
        if (row && ['scheduled', 'running', 'verifying'].includes(row.status)) row.status = 'cancelled';
      },
      async newJobId() {
        return '1';
      },
    };
  }

  test('operator can open console, start and cancel broadcast, audit rows', async () => {
    const deps = adminDeps('operator');
    const user = { lang: 'en', tgId: 7, id: 1 };
    const opened = await openAdminConsole(user, deps);
    assert.equal(opened.ok, true);
    validateScreen(opened.screen);
    await handleAdminCallback(user, unpack(pack('adm', 'open', 'bcast')), deps);
    await deps.kv.set(KEYS.sentKey('admCompose', 7), 'hello fleet');
    const sent = await handleAdminCallback(user, unpack(pack('adm', 'send', 'go')), deps);
    assert.equal(sent.jobId, '1');
    assert.equal(deps.enqueued[0].name, 'broadcastChunk');
    const cancelled = await handleAdminCallback(user, unpack(pack('adm', 'cancel', '1')), deps);
    assert.equal(cancelled.cancelled, true);
    assert.ok(deps.auditRows.some((row) => row.action === AUDIT_ACTIONS.BROADCAST));
    assert.ok(deps.auditRows.some((row) => row.action === AUDIT_ACTIONS.BROADCAST_CANCEL));
  });

  test('F-16 force-draw/cancel; non-admin denied + audit', async () => {
    const ops = adminDeps('operator');
    const user = { lang: 'en', tgId: 7, id: 1 };
    await handleAdminCallback(user, unpack(pack('adm', 'fdraw', 88)), ops);
    assert.equal(ops.enqueued.some((e) => e.name === 'drawGiveaway' && e.payload.manual === true), true);
    await handleAdminCallback(user, unpack(pack('adm', 'fcncl', 88)), ops);
    assert.equal(ops.giveaways[0].status, 'cancelled');

    const none = adminDeps(null);
    const opened = await openAdminConsole({ lang: 'en', tgId: 9 }, none);
    assert.equal(opened.ok, false);
    assert.equal(opened.screen.meta.screen, 'adminDenied');
    assert.equal(none.auditRows[0].action, AUDIT_ACTIONS.DENIED);

    const replay = await handleAdminCallback({ lang: 'en', tgId: 9 }, unpack(pack('adm', 'send', 'go')), none);
    assert.equal(replay.ok, false);
  });

  test('bootstrap Telegram ids are always super even with empty admins table', async () => {
    assert.equal(resolveAdminRole(SUPER_ADMIN_TG_IDS[0], null), 'super');
    assert.equal(resolveAdminRole(7, 'super'), 'operator');
    const none = adminDeps(null);
    const opened = await openAdminConsole({ lang: 'en', tgId: SUPER_ADMIN_TG_IDS[1] }, none);
    assert.equal(opened.ok, true);
    assert.equal(opened.role, 'super');
  });

  test('bootstrap supers cannot be removed; extra super add is operator', async () => {
    const deps = adminDeps('super');
    deps.superAdminTgIds = [7];
    const removed = [];
    deps.removeAdmin = async (tgId) => {
      removed.push(tgId);
    };
    const added = [];
    deps.addAdmin = async (row) => {
      added.push(row);
    };
    const user = { lang: 'en', tgId: 7, id: 1 };
    await handleAdminCallback(user, unpack(pack('adm', 'rmadm', 7)), deps);
    assert.deepEqual(removed, []);
    await deps.kv.set(KEYS.sentKey('admSearch', 7), 'adms');
    await handleAdminText(user, { text: '99 super' }, deps);
    assert.equal(added[0].role, 'operator');
    assert.equal(added[0].tgId, 99);
  });

  test('support cannot start broadcast; operator cannot manage admins', async () => {
    assert.equal(adminGate('support', 'broadcast.start'), false);
    assert.equal(adminGate('operator', 'admins.add'), false);
    const support = adminDeps('support');
    const user = { lang: 'en', tgId: 7 };
    const send = await handleAdminCallback(user, unpack(pack('adm', 'send', 'go')), support);
    assert.equal(send.ok, false);
  });
});

describe('health sweep planner', () => {
  test('ledger drift and stuck verifying >2h alert', () => {
    const plan = planHealth({
      users: [{ id: 1 }],
      ledger: [{ userId: 1, amount: 2 }],
      kvBalances: { 1: 5 },
      giveaways: [{ id: 9, status: 'verifying', drawRetryAt: NOW - 8000 }],
      drafts: [{ id: 3, updatedAt: NOW - 90_000 }],
      nowUnix: NOW,
    });
    assert.equal(plan.drifts[0].drift, 3);
    assert.deepEqual(plan.stuckVerifying, [9]);
    assert.equal(plan.alert, true);
  });

  test('health alert text is localized', () => {
    const plan = { drifts: [1], stuckVerifying: [9], staleDrafts: [3] };
    assert.match(healthAlertText('en', plan), /drift 1/);
    assert.match(healthAlertText('fa', plan), /انحراف 1/);
    assert.match(healthAlertText('ru', plan), /расхождение 1/);
  });
});

describe('broadcast helpers', () => {
  test('eligible started and not blocked; batch 25', () => {
    const users = [
      { id: 1, started: 1, blocked: 0 },
      { id: 2, started: 0, blocked: 0 },
      { id: 3, started: 1, blocked: 1 },
      { id: 4, started: 1, blocked: 0 },
    ];
    assert.deepEqual(
      eligibleBroadcastUsers(users).map((u) => u.id),
      [1, 4],
    );
    const page = nextBroadcastBatch(syntheticUsers(40), 0, 25);
    assert.equal(page.batch.length, 25);
    assert.equal(page.lastId, 25);
    assert.equal(isStartCursor(0), true);
  });
});

describe('pipeline /admin', () => {
  test('non-admin /admin is denied', async () => {
    const result = await processMessage(
      {
        message_id: 1,
        chat: { id: 9, type: 'private' },
        from: { id: 9, is_bot: false, first_name: 'X', language_code: 'en' },
        date: NOW,
        text: '/admin',
      },
      {
        now: () => NOW,
        async upsertUser(from) {
          return { id: 1, tgId: from.id, lang: 'en' };
        },
        async getAdmin() {
          return null;
        },
        auditRows: [],
        async insertAudit(row) {
          this.auditRows.push(row);
        },
        send: { send: async () => ({ ok: true }) },
      },
    );
    assert.equal(result.meta.screen, 'adminDenied');
  });
});

describe('admin home screen', () => {
  test('six menu entries validate', () => {
    const screen = renderAdminHome({ lang: 'en', tgId: 7 });
    validateScreen(screen);
    assert.equal(overviewCounters({ users: [], giveaways: [], nowUnix: NOW }).mau, 0);
    assert.equal(lastAuditPage([{ id: 1 }, { id: 2 }]).length, 2);
  });
});
