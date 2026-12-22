import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { LIMITS } from '../../../tgcloud/lib/config.js';
import { KEYS } from '../../../tgcloud/lib/config.js';
import { handleGetGiveaway } from '../../../tgcloud/lib/giveaways/joinDispatch.js';
import {
  handleListActiveGiveaways,
  handleSetLanguage,
  miniappCopy,
  pageActiveGiveaways,
  withMiniappCopy,
} from '../../../tgcloud/lib/giveaways/browse.js';
import { setLang } from '../../../tgcloud/lib/users/language.js';
import { parseLaunch } from '../../../miniapp/src/lib/route.js';
import { applyTaskResult, edgeState, joinUnlocked } from '../../../miniapp/src/lib/gate.js';
import { isUnauthorized, toastKey } from '../../../miniapp/src/lib/errors.js';
import { themeVars } from '../../../miniapp/src/lib/theme.js';
import { dir as miniDir, t as miniT } from '../../../miniapp/src/lib/i18n.js';
import { canJoin, initialSession, reduceSession } from '../../../miniapp/src/lib/session.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

function ctx(over = {}) {
  return {
    initData: {
      user: { id: 501, first_name: 'P', language_code: 'en', is_premium: false },
      ...over.initData,
    },
  };
}

function memoryDeps(extra = {}) {
  const users = extra.users || new Map();
  const kvStore = extra.kvStore || new Map();
  const cacheStore = extra.cacheStore || new Map();
  let nextId = 1;
  return {
    now: () => 1_800_000_000,
    kv: {
      async get(key) {
        return kvStore.has(key) ? kvStore.get(key) : null;
      },
      async set(key, value) {
        kvStore.set(key, value);
      },
    },
    cache: {
      async get(key) {
        return cacheStore.has(key) ? cacheStore.get(key) : null;
      },
      async set(key, value) {
        cacheStore.set(key, value);
      },
    },
    async upsertUser(from) {
      const existing = [...users.values()].find((u) => u.tgId === from.id);
      if (existing) return existing;
      const row = {
        id: nextId++,
        tgId: from.id,
        lang: from.language_code === 'fa' || from.language_code === 'ru' ? from.language_code : 'en',
      };
      users.set(row.id, row);
      return row;
    },
    async saveUserLang(tgId, lang) {
      const row = [...users.values()].find((u) => u.tgId === tgId);
      if (row) row.lang = lang;
      else users.set(tgId, { id: nextId++, tgId, lang });
    },
    async setLang(tgId, lang) {
      return setLang({
        cache: this.cache,
        saveUserLang: (id, next) => this.saveUserLang(id, next),
        tgId,
        lang,
      });
    },
    async loadGiveaway(id) {
      return extra.giveaways.find((g) => g.id === Number(id)) ?? null;
    },
    async listActiveGiveaways() {
      return extra.giveaways || [];
    },
    async getParticipant() {
      return extra.participant || null;
    },
    users,
    kvStore,
    cacheStore,
    ...extra,
  };
}

function gw(id, over = {}) {
  return {
    id,
    status: 'running',
    endAt: 1_800_100_000 + id,
    winnerCount: 1,
    participantsCount: 0,
    postText: `post ${id}`,
    channel: { id: 1, title: 'Host' },
    captchaOn: false,
    requiredChannels: [],
    ...over,
  };
}

describe('E-08 listActiveGiveaways', () => {
  test('running+scheduled only, ending-soonest, 20/page cursor', async () => {
    const rows = [];
    for (let i = 1; i <= 25; i += 1) {
      rows.push(gw(i, { endAt: 2_000_000_000 - i, status: i === 25 ? 'scheduled' : 'running' }));
    }
    rows.push(gw(90, { status: 'draft' }));
    rows.push(gw(91, { status: 'finished' }));
    rows.push(gw(92, { status: 'cancelled' }));
    const deps = memoryDeps({ giveaways: rows });
    const first = await handleListActiveGiveaways({}, ctx(), deps);
    assert.equal(first.items.length, LIMITS.ACTIVE_PAGE_SIZE);
    assert.equal(first.items.every((item) => item.status === 'running' || item.status === 'scheduled'), true);
    assert.equal(first.items[0].id, 25);
    assert.equal(first.items[0].scheduled, true);
    const keys = first.items.map((item) => item.sortKey);
    const sorted = [...keys].sort((a, b) => a - b);
    assert.deepEqual(keys, sorted);
    assert.equal(first.nextCursor, first.items[19].id);
    const second = pageActiveGiveaways(rows, { cursor: first.nextCursor });
    assert.equal(second.items.length, 5);
    assert.equal(second.nextCursor, null);
    assert.equal(
      first.items.concat(second.items).some((item) => item.id === 90 || item.id === 91 || item.id === 92),
      false,
    );
  });
});

describe('E-09 setLanguage', () => {
  test('users.lang flips; getGiveaway copy is fa; lang cache key set', async () => {
    const users = new Map();
    users.set(1, { id: 1, tgId: 501, lang: 'en' });
    const giveaways = [gw(2908, { captchaOn: false })];
    const deps = memoryDeps({ users, giveaways });
    const set = await handleSetLanguage({ lang: 'fa' }, ctx(), deps);
    assert.equal(set.lang, 'fa');
    assert.equal(users.get(1).lang, 'fa');
    assert.equal(deps.cacheStore.get(KEYS.langKey(501)), 'fa');
    const payload = withMiniappCopy(await handleGetGiveaway({ giveawayId: 2908 }, ctx(), deps));
    assert.equal(payload.lang, 'fa');
    assert.equal(payload.copy.lang, 'fa');
    assert.equal(payload.copy.dir, 'rtl');
    assert.equal(payload.copy.join, miniappCopy('fa').join);
    assert.notEqual(payload.copy.join, miniappCopy('en').join);
  });
});

describe('W-01 launch routing', () => {
  test('query gw wins; start_param is fallback only; one-device line present', async () => {
    const q = parseLaunch({ pathname: '/', search: '?gw=2908' });
    assert.equal(q.page, 'join');
    assert.equal(q.giveawayId, 2908);
    assert.equal(q.startParamFallback, false);
    const fb = parseLaunch({ pathname: '/', search: '', startParam: 'gw_77' });
    assert.equal(fb.giveawayId, 77);
    assert.equal(fb.startParamFallback, true);
    const both = parseLaunch({ pathname: '/', search: '?gw=12', startParam: 'gw_99' });
    assert.equal(both.giveawayId, 12);
    const payload = await handleGetGiveaway(
      { giveawayId: 2908 },
      ctx({ initData: { start_param: 'gw_2908', user: { id: 501, language_code: 'en' } } }),
      memoryDeps({ giveaways: [gw(2908)] }),
    );
    assert.equal(payload.conditions.some((row) => row.key === 'one_device' && row.met === true), true);
    assert.equal(payload.copy === undefined, true);
  });
});

describe('W-02 checklist gating', () => {
  test('Join locked until every verify task is met; one row update', () => {
    const tasks = [
      { taskKey: 'captcha', met: false, verify: true },
      { taskKey: 'sub_11', met: true, verify: true },
    ];
    assert.equal(joinUnlocked(tasks), false);
    const next = applyTaskResult(tasks, { taskKey: 'captcha', met: true });
    assert.equal(next[0].met, true);
    assert.equal(next[1].met, true);
    assert.equal(joinUnlocked(next), true);
  });
});

describe('W-03 after-join panel', () => {
  test('joined session keeps tokens, invite, daily claim once', () => {
    let state = initialSession({ pathname: '/', search: '?gw=1' }, 'en');
    state = reduceSession(state, { type: 'payload', payload: { giveaway: { status: 'running' }, alreadyJoined: false, tasks: [] } });
    state = reduceSession(state, { type: 'joined', tokens: 1, inviteLink: 'https://t.me/bot?start=ref_aaaaaa' });
    assert.equal(state.joined, true);
    assert.match(state.inviteLink, /ref_aaaaaa/);
    state = reduceSession(state, { type: 'claimed', applied: true });
    assert.equal(state.dailyClaimed, true);
    assert.equal(state.tokens, 2);
    state = reduceSession(state, { type: 'claimed', applied: false });
    assert.equal(state.tokens, 2);
  });
});

describe('W-04 edge states', () => {
  test('already-joined / finished / cancelled / not-eligible', () => {
    assert.equal(edgeState({ status: 'cancelled' }), 'cancelled');
    assert.equal(edgeState({ status: 'finished' }), 'finished');
    assert.equal(edgeState({ status: 'running' }, { alreadyJoined: true }), 'already-joined');
    assert.equal(edgeState({ status: 'running' }, { eligibilityReason: 'sub' }), 'not-eligible');
  });
});

describe('W-05 browse inline detail', () => {
  test('path stays /browse; back restores scroll', () => {
    const launch = parseLaunch({ pathname: '/browse', search: '' });
    assert.equal(launch.page, 'browse');
    assert.equal(launch.path, '/browse');
    let state = initialSession({ pathname: '/browse', search: '' }, 'en');
    state = reduceSession(state, { type: 'list', items: [{ id: 5 }], replace: true });
    state = reduceSession(state, { type: 'scroll', scroll: 240 });
    state = reduceSession(state, { type: 'open-detail', id: 5, payload: { giveaway: { status: 'running' } } });
    assert.equal(state.detailId, 5);
    state = reduceSession(state, { type: 'back' });
    assert.equal(state.detailId, null);
    assert.equal(state.scroll, 240);
    const deep = parseLaunch({ pathname: '/browse', search: '?gw=5' });
    assert.equal(deep.path, '/browse');
    assert.equal(deep.giveawayId, 5);
  });
});

describe('W-06 endpoint errors', () => {
  test('codes map to i18n keys; platform UNAUTHORIZED is re-open prompt', () => {
    assert.equal(toastKey({ parameters: { code: 'NOT_ELIGIBLE' } }), 'errors.notEligible');
    assert.equal(toastKey({ parameters: { code: 'ALREADY_JOINED' } }), 'errors.alreadyJoined');
    assert.equal(toastKey({ parameters: { code: 'GIVEAWAY_ENDED' } }), 'errors.finished');
    assert.equal(toastKey({ parameters: { code: 'CAPTCHA_LOCKED' } }), 'errors.captchaLocked');
    assert.equal(isUnauthorized({ type: 'UNAUTHORIZED' }), true);
    assert.equal(toastKey({ type: 'UNAUTHORIZED' }), 'errors.unauthorized');
    assert.equal(miniT('en', 'errors.unauthorized').includes('Telegram'), true);
  });
});

describe('W-07 theme viewport CSS', () => {
  test('themeParams bind CSS variables; CSS uses logical props and safe-area', () => {
    const light = themeVars({ bg_color: '#abc' }, 'light');
    assert.equal(light['--tg-bg'], '#abc');
    const dark = themeVars({}, 'dark');
    assert.equal(dark['--tg-bg'], '#18222d');
    const css = fs.readFileSync(path.join(ROOT, 'miniapp/src/styles.css'), 'utf8');
    assert.match(css, /margin-inline/);
    assert.match(css, /padding-inline/);
    assert.match(css, /max-inline-size/);
    assert.match(css, /safe-area-inset/);
    assert.match(css, /overflow-x:\s*hidden/);
  });
});

describe('W-08 language + RTL', () => {
  test('fa is rtl; en/ru ltr; Mini App catalogs match backend copy', () => {
    assert.equal(miniDir('fa'), 'rtl');
    assert.equal(miniDir('en'), 'ltr');
    assert.equal(miniDir('ru'), 'ltr');
    assert.equal(miniT('fa', 'conditions.join'), miniappCopy('fa').join);
  });
});

describe('W-09 refresh resilience', () => {
  test('hard reload re-reads gw query and start_param', () => {
    let state = initialSession({ pathname: '/', search: '?gw=3' }, 'en');
    state = reduceSession(state, { type: 'payload', payload: { giveaway: { status: 'running' }, tasks: [] } });
    state = reduceSession(state, { type: 'reload', loc: { pathname: '/', search: '?gw=3' } });
    assert.equal(state.launch.giveawayId, 3);
    const start = initialSession({ pathname: '/', search: '', startParam: 'gw_44' }, 'en');
    assert.equal(start.launch.giveawayId, 44);
    assert.equal(start.launch.startParamFallback, true);
  });
});

describe('join button uses gate', () => {
  test('canJoin false until ok + unlocked', () => {
    let state = initialSession({ pathname: '/', search: '?gw=1' }, 'en');
    state = reduceSession(state, {
      type: 'payload',
      payload: { giveaway: { status: 'running' }, alreadyJoined: false, tasks: [{ taskKey: 'captcha', met: false }] },
    });
    assert.equal(canJoin(state), false);
    state = reduceSession(state, { type: 'task', result: { taskKey: 'captcha', met: true } });
    assert.equal(canJoin(state), true);
  });
});

describe('hosting contract', () => {
  test('tgcloud.jsonc spa + hashed assets; vite emits repo dist/', () => {
    const jsonc = fs.readFileSync(path.join(ROOT, 'tgcloud.jsonc'), 'utf8');
    assert.match(jsonc, /"source": "dist"/);
    assert.match(jsonc, /"spa": true/);
    const vite = fs.readFileSync(path.join(ROOT, 'miniapp/vite.config.ts'), 'utf8');
    assert.match(vite, /outDir: path\.resolve\(__dirname, '\.\.\/dist'\)/);
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    assert.match(pkg.scripts.deploy, /miniapp-build/);
    assert.match(pkg.scripts.deploy, /bundle-budget/);
    assert.match(pkg.scripts.deploy, /tgcloud push/);
  });
});
