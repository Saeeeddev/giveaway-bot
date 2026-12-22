import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { extractPost } from '../../../tgcloud/lib/giveaways/post.js';
import { claimPublish, joinDeepLink, launchEnqueuePlan, planChannelPost } from '../../../tgcloud/lib/giveaways/publish.js';
import { planDueGiveaways, planOrphans, planStaleWizards } from '../../../tgcloud/lib/giveaways/sweeps.js';
import { joinButtonLabel, shouldEditParticipantCount } from '../../../tgcloud/lib/giveaways/participantCount.js';
import {
  handleWizardCallback,
  handleWizardText,
  showLaunchConfirm,
  startCreateWizard,
} from '../../../tgcloud/lib/giveaways/wizardDispatch.js';
import { KEYS } from '../../../tgcloud/lib/config.js';
import { validateScreen } from '../../../tgcloud/lib/render/screens/catalog.js';
import { renderWizStep4, renderWizReview, renderWizLaunchConfirm } from '../../../tgcloud/lib/render/screens/wizard.js';
import { WIZARD_TTL_SEC } from '../../../tgcloud/lib/fsm/wizard.js';

const NOW = 1_800_000_000;

function memoryWizardDeps(extra = {}) {
  const fsmStore = new Map();
  const kvStore = new Map();
  const giveaways = [];
  const channels = [
    { id: 1, tgChatId: -1001, title: 'Details MemeZone', username: 'memezone', type: 'channel' },
  ];
  return {
    now: () => NOW,
    botUsername: 'staging_giveaway_bot',
    botId: 99,
    kv: {
      async add(key, value) {
        if (kvStore.has(key)) return false;
        kvStore.set(key, value ?? 1);
        return true;
      },
      async incr(key, n) {
        const next = (kvStore.get(key) || 0) + (n || 1);
        kvStore.set(key, next);
        return next;
      },
    },
    kvStore,
    fsm: {
      async getState(tgId) {
        return fsmStore.has(tgId) ? fsmStore.get(tgId) : null;
      },
      async saveState(tgId, state) {
        fsmStore.set(tgId, state);
      },
      async deleteState(tgId) {
        return fsmStore.delete(tgId);
      },
    },
    api: {
      async getChat(ref) {
        if (ref === '@memezone' || ref === -1001) {
          return { id: -1001, title: 'Details MemeZone', username: 'memezone', type: 'channel' };
        }
        throw new Error('not found');
      },
      async getChatMember() {
        return { status: 'administrator', can_post_messages: true, user: { id: 99, is_bot: true } };
      },
    },
    async storeChannel() {
      return channels[0];
    },
    async listUserChannels() {
      return channels;
    },
    async getChannel() {
      return channels[0];
    },
    async saveGiveaway(payload) {
      const row = { id: 1024, ...payload, status: payload.status || 'draft' };
      giveaways.push(row);
      return row;
    },
    async loadGiveaway(id) {
      return giveaways.find((g) => g.id === id) ?? null;
    },
    async updateGiveaway(id, patch) {
      const row = giveaways.find((g) => g.id === id);
      if (row) Object.assign(row, patch);
    },
    enqueued: [],
    async enqueue(name, input) {
      this.enqueued.push({ name, input });
    },
    giveaways,
    ...extra,
  };
}

const user = { id: 7, tgId: 901, lang: 'en', tzOffsetMin: 210, connected: [] };

describe('H-10 post intake', () => {
  test('photo+caption stores file_id, file_unique_id, type, text, entities', () => {
    const entities = [{ type: 'bold', offset: 0, length: 3 }];
    const got = extractPost({
      caption: 'Win a prize',
      caption_entities: entities,
      photo: [
        { file_id: 'small', file_unique_id: 'u1', width: 10, height: 10, file_size: 12 },
        { file_id: 'AgAD-file', file_unique_id: 'uniq', width: 100, height: 100, file_size: 99 },
      ],
    });
    assert.equal(got.ok, true);
    assert.deepEqual(got.post, {
      file_id: 'AgAD-file',
      file_unique_id: 'uniq',
      type: 'photo',
      text: 'Win a prize',
      entities,
    });
  });
});

describe('wizard screens F-02 presets', () => {
  test('winners presets 1/3/5/10 and 20/30/50; review has four tables', () => {
    const step4 = renderWizStep4({ lang: 'en' });
    assert.equal(validateScreen(step4), step4);
    const labels = step4.blocks
      .filter((b) => b.type === 'buttons')
      .flatMap((b) => b.rows.flat().map((btn) => btn.text));
    for (const n of ['1', '3', '5', '10', '20', '30', '50']) {
      assert.ok(labels.includes(n), n);
    }
    const review = renderWizReview({
      lang: 'en',
      data: {
        giveawayId: 1024,
        channel: { title: 'Details MemeZone', username: 'memezone' },
        post: { type: 'photo', text: 'Win a prize', file_id: 'x' },
        joinBtnText: 'Claim',
        joinBtnStyle: 'green',
        winnerCount: 10,
        startMode: 'now',
        endCondition: 'by_time',
        resultsInChannel: 'separate_post',
        captchaOn: true,
        dailyTokenOn: true,
        friendsOnlyOn: false,
      },
    });
    const tables = review.blocks.filter((b) => b.type === 'table');
    assert.ok(tables.length >= 4);
    const blob = JSON.stringify(review);
    assert.match(blob, /\+1 token/);
    assert.match(blob, /5th friend \+2 more/);
    assert.match(blob, /10th friend \+5 more/);
    assert.match(blob, /Separate post/);
    assert.equal(review.replyMarkup.inline_keyboard[0][0].style, 'danger');
  });
});

describe('H-04 / H-05 launch', () => {
  test('gw:launch confirm keeps draft; confirmLaunch runs immediate publish enqueue', async () => {
    const deps = memoryWizardDeps();
    const started = await startCreateWizard(user, deps);
    assert.equal(started.screen.meta.screen, 'wizStep1');
    await handleWizardCallback(user, { action: 'pick', id: '1' }, deps);
    await handleWizardCallback(user, { action: 'next' }, deps);
    await handleWizardText(
      user,
      {
        caption: 'Win',
        photo: [{ file_id: 'f', file_unique_id: 'u', width: 2, height: 2 }],
      },
      deps,
    );
    await handleWizardCallback(user, { action: 'winners', id: '10' }, deps);
    await handleWizardCallback(user, { action: 'start', id: 'now' }, deps);
    await handleWizardCallback(user, { action: 'join', id: 'Claim' }, deps);
    await handleWizardCallback(user, { action: 'color', id: 'green' }, deps);
    await handleWizardCallback(user, { action: 'end', id: 'count' }, deps);
    await handleWizardCallback(user, { action: 'count', id: '100' }, deps);
    const ric = await handleWizardCallback(user, { action: 'ric', id: 'separate_post' }, deps);
    assert.equal(ric.screen.meta.screen, 'wizReview');
    assert.equal(deps.giveaways[0].status, 'draft');

    const confirm = await showLaunchConfirm(user, 1024, deps);
    assert.equal(confirm.status, 'draft');
    assert.equal(confirm.screen.meta.screen, 'wizLaunchConfirm');
    assert.equal(confirm.screen.meta.status, 'draft');
    assert.match(JSON.stringify(confirm.screen.blocks), /right away/);

    const launched = await handleWizardCallback(user, { action: 'confirmLaunch' }, deps);
    assert.equal(launched.launched, true);
    assert.equal(launched.status, 'running');
    assert.equal(deps.enqueued[0].name, 'publishGiveaway');
    assert.equal(deps.enqueued[1].name, 'updateParticipantCount');
  });
});

describe('K-01 / K-02 publish', () => {
  test('channel post uses bot deep-link and claim is once', async () => {
    const gw = {
      id: 1024,
      joinBtnText: 'Claim',
      joinBtnStyle: 'green',
      participantsCount: 0,
      postText: 'Win a prize',
      postEntities: [{ type: 'bold', offset: 0, length: 3 }],
      postMedia: { file_id: 'AgAD-file', file_unique_id: 'uniq', type: 'photo' },
    };
    const plan = planChannelPost(gw, { tgChatId: -1001 }, { botUsername: 'staging_giveaway_bot' });
    assert.equal(plan.joinUrl, joinDeepLink('staging_giveaway_bot', 1024));
    assert.equal(plan.replyMarkup.inline_keyboard[0][0].url, 'https://t.me/staging_giveaway_bot?start=gw_1024');
    assert.equal(plan.replyMarkup.inline_keyboard[0][0].style, 'success');
    assert.equal(plan.blocks[0].type, 'photo');
    assert.deepEqual(plan.blocks[1].entities, gw.postEntities);

    const kv = new Map();
    const add = async (key, value) => {
      if (kv.has(key)) return false;
      kv.set(key, value);
      return true;
    };
    const first = await claimPublish({ add }, 1024);
    const second = await claimPublish({ add }, 1024);
    assert.equal(first.claimed, true);
    assert.equal(second.claimed, false);
    assert.equal(first.key, KEYS.sentKey('publish', 1024));
  });

  test('scheduled launch does not enqueue publish', () => {
    const plan = launchEnqueuePlan({ scheduledAt: NOW + 3600 }, NOW);
    assert.equal(plan.status, 'scheduled');
    assert.equal(plan.enqueuePublish, false);
  });
});

describe('K-09 / K-09b / K-10 sweeps', () => {
  test('four due fixtures enqueue four tasks; verifying grace 600s', () => {
    const plan = planDueGiveaways(
      {
        scheduled: [{ id: 1, status: 'scheduled', scheduledAt: NOW - 1 }],
        runningEnd: [{ id: 2, status: 'running', endAt: NOW - 1 }],
        fallback: [{ id: 3, status: 'running', fallbackAt: NOW - 1 }],
        verifying: [
          { id: 4, status: 'verifying', drawRetryAt: NOW - 700 },
          { id: 5, status: 'verifying', drawRetryAt: NOW - 60 },
        ],
      },
      NOW,
    );
    assert.equal(plan.enqueues.length, 4);
    assert.equal(plan.heavyWork, false);
    assert.deepEqual(
      plan.enqueues.map((e) => e.input.giveawayId).sort(),
      [1, 2, 3, 4],
    );
  });

  test('stale wizard 25h dropped; fresh kept', () => {
    const plan = planStaleWizards(
      [
        { tgId: 1, state: { updatedAt: NOW - (WIZARD_TTL_SEC + 3600) } },
        { tgId: 2, state: { updatedAt: NOW - 60 } },
      ],
      NOW,
    );
    assert.deepEqual(
      plan.drop.map((d) => d.tgId),
      [1],
    );
  });

  test('orphan links without giveaway are listed', () => {
    const plan = planOrphans({
      drafts: [{ id: 9, updatedAt: NOW - WIZARD_TTL_SEC - 10 }],
      giveawayIds: [1],
      links: [
        { id: 3, giveawayId: 1 },
        { id: 4, giveawayId: 99 },
      ],
      nowUnix: NOW,
    });
    assert.deepEqual(plan.deleteDrafts, [9]);
    assert.deepEqual(plan.deleteLinks, [4]);
  });
});

describe('K-12 participant count debounce', () => {
  test('50 joins in a burst → one edit window', () => {
    let edits = 0;
    let claimedOnce = false;
    for (let i = 0; i < 50; i += 1) {
      const claimed = !claimedOnce;
      claimedOnce = true;
      if (shouldEditParticipantCount({ claimed })) edits += 1;
    }
    assert.equal(edits, 1);
    assert.equal(joinButtonLabel('Claim', 50), 'Claim · 50');
  });
});

describe('channel resolve in wizard step 1', () => {
  test('@username advances when bot is admin', async () => {
    const deps = memoryWizardDeps();
    await startCreateWizard(user, deps);
    const next = await handleWizardText(user, { text: '@memezone' }, deps);
    assert.equal(next.screen.meta.screen, 'wizStep2');
  });
});
