import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { extractPost } from '../../../tgcloud/lib/giveaways/post.js';
import {
  canPublishGiveaway,
  claimPublish,
  joinDeepLink,
  launchEnqueuePlan,
  planChannelPost,
  releasePublish,
  usableBotUsername,
} from '../../../tgcloud/lib/giveaways/publish.js';
import { planDueGiveaways, planOrphans, planStaleWizards, planSweepScan } from '../../../tgcloud/lib/giveaways/sweeps.js';
import {
  joinButtonLabel,
  planParticipantCountDebounce,
  shouldEditParticipantCount,
} from '../../../tgcloud/lib/giveaways/participantCount.js';
import {
  handleWizardCallback,
  handleWizardText,
  showLaunchConfirm,
  startCreateWizard,
} from '../../../tgcloud/lib/giveaways/wizardDispatch.js';
import { KEYS } from '../../../tgcloud/lib/config.js';
import { fallbackAtFrom } from '../../../tgcloud/lib/giveaways/validate.js';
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
      async getChat(params) {
        const ref = params && params.chat_id;
        if (ref === '@memezone' || ref === -1001) {
          return { id: -1001, title: 'Details MemeZone', username: 'memezone', type: 'channel' };
        }
        throw new Error('not found');
      },
      async getChatMember(params) {
        assert.deepEqual(params, { chat_id: -1001, user_id: 99 });
        return { status: 'administrator', can_post_messages: true, user: { id: 99, is_bot: true } };
      },
    },
    storeChannelCalls: 0,
    async storeChannel() {
      this.storeChannelCalls += 1;
      return channels[0];
    },
    async listUserChannels() {
      return channels;
    },
    async getChannel() {
      return channels[0];
    },
    async saveGiveaway(payload) {
      if (payload.id) {
        const existing = giveaways.find((g) => g.id === payload.id);
        if (existing) {
          Object.assign(existing, payload, { status: existing.status || 'draft' });
          return existing;
        }
      }
      const row = {
        id: 1024 + giveaways.length,
        version: 0,
        ...payload,
        status: payload.status || 'draft',
      };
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
    async updateGiveawayWhere(set, where) {
      const row = giveaways.find((g) => g.id === where.id);
      if (!row) return { rowsAffected: 0 };
      if (where.version != null && row.version !== where.version) return { rowsAffected: 0 };
      if (Array.isArray(where.statusIn) && !where.statusIn.includes(row.status)) {
        return { rowsAffected: 0 };
      }
      Object.assign(row, set);
      return { rowsAffected: 1 };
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
    const released = await releasePublish(
      {
        async delete(key) {
          return kv.delete(key);
        },
      },
      1024,
    );
    assert.equal(released, true);
    const third = await claimPublish({ add }, 1024);
    assert.equal(third.claimed, true);
  });

  test('publish refuses cancelled, draft, future scheduled, and already posted rows', () => {
    assert.equal(canPublishGiveaway({ id: 1, status: 'cancelled' }, NOW).ok, false);
    assert.equal(canPublishGiveaway({ id: 1, status: 'draft' }, NOW).ok, false);
    assert.equal(canPublishGiveaway({ id: 1, status: 'finished' }, NOW).ok, false);
    assert.equal(
      canPublishGiveaway({ id: 1, status: 'scheduled', scheduledAt: NOW + 60 }, NOW).reason,
      'not_due',
    );
    assert.equal(
      canPublishGiveaway({ id: 1, status: 'running', publishedMessageId: 9 }, NOW).reason,
      'already_posted',
    );
    assert.equal(canPublishGiveaway({ id: 1, status: 'running' }, NOW).ok, true);
    assert.equal(canPublishGiveaway({ id: 1, status: 'scheduled', scheduledAt: NOW - 1 }, NOW).ok, true);
    assert.equal(usableBotUsername(''), null);
    assert.equal(usableBotUsername('@staging_giveaway_bot'), 'staging_giveaway_bot');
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

  test('due by-time rows beyond the scan cap are kept after filtering', () => {
    const running = [];
    for (let i = 1; i <= 5; i += 1) {
      running.push({ id: i, status: 'running', endAt: NOW + 9999 });
    }
    running.push({ id: 99, status: 'running', endAt: NOW - 1 });
    const scanned = planSweepScan({ running }, NOW, 5);
    assert.deepEqual(
      scanned.runningEnd.map((row) => row.id),
      [99],
    );
    const plan = planDueGiveaways(scanned, NOW);
    assert.deepEqual(
      plan.enqueues.map((item) => item.input.giveawayId),
      [99],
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

  test('lost debounce claim reschedules a trailing edit', () => {
    const first = planParticipantCountDebounce({ claimed: true });
    const later = planParticipantCountDebounce({ claimed: false });
    assert.equal(first.edit, true);
    assert.equal(first.reschedule, false);
    assert.equal(later.edit, false);
    assert.equal(later.reschedule, true);
    assert.equal(later.delaySec, 60);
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

async function completeToReview(deps, { end = 'count' } = {}) {
  await startCreateWizard(user, deps);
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
  if (end === 'count') {
    await handleWizardCallback(user, { action: 'end', id: 'count' }, deps);
    await handleWizardCallback(user, { action: 'count', id: '100' }, deps);
  }
  return handleWizardCallback(user, { action: 'ric', id: 'separate_post' }, deps);
}

describe('wizard launch and draft integrity', () => {
  test('invalid draft stays on review and does not launch or wipe FSM', async () => {
    const deps = memoryWizardDeps();
    await deps.fsm.saveState(user.tgId, {
      step: 'review',
      history: [],
      updatedAt: NOW,
      data: {
        channel: { id: 1, tgChatId: -1001, title: 'Details MemeZone' },
        requiredChannels: [{ id: 1, tgChatId: -1001 }],
        post: { type: 'text', text: 'Win', file_id: null, file_unique_id: null, entities: [] },
        joinBtnText: 'Claim',
        joinBtnStyle: 'green',
        startMode: 'now',
        endCondition: 'by_count',
        targetCount: 100,
        fallbackAt: fallbackAtFrom(NOW),
        resultsInChannel: 'separate_post',
        readyReview: true,
      },
    });
    const launched = await handleWizardCallback(user, { action: 'confirmLaunch' }, deps);
    assert.equal(launched.launched, undefined);
    assert.equal(launched.ok, false);
    assert.equal(launched.reason, 'invalid_draft');
    assert.equal(deps.giveaways.length, 0);
    assert.equal(deps.enqueued.length, 0);
    const kept = await deps.fsm.getState(user.tgId);
    assert.ok(kept);
    assert.equal(kept.step, 'review');
    assert.match(JSON.stringify(launched.screen), /Winner count must be a whole number/);
  });

  test('edit cycle updates the same draft row instead of inserting orphans', async () => {
    const deps = memoryWizardDeps();
    const review = await completeToReview(deps);
    assert.equal(review.screen.meta.screen, 'wizReview');
    assert.equal(deps.giveaways.length, 1);
    const firstId = deps.giveaways[0].id;
    await handleWizardCallback(user, { action: 'edit', id: 'results' }, deps);
    await handleWizardCallback(user, { action: 'count', id: '500' }, deps);
    await handleWizardCallback(user, { action: 'ric', id: 'reply_to_post' }, deps);
    await handleWizardCallback(user, { action: 'toggle', id: 'daily' }, deps);
    assert.equal(deps.giveaways.length, 1);
    assert.equal(deps.giveaways[0].id, firstId);
    assert.equal(deps.giveaways[0].targetCount, 500);
    assert.equal(deps.giveaways[0].resultsInChannel, 'reply_to_post');
    assert.equal(deps.giveaways[0].dailyTokenOn, false);
  });

  test('duplicate required-channel pick does not persist a rejected link', async () => {
    const deps = memoryWizardDeps();
    await startCreateWizard(user, deps);
    await handleWizardText(user, { text: '@memezone' }, deps);
    assert.equal(deps.storeChannelCalls, 1);
    const dup = await handleWizardText(user, { text: '@memezone' }, deps);
    assert.equal(deps.storeChannelCalls, 1);
    assert.match(JSON.stringify(dup.screen), /already in the list/);
  });

  test('bot-not-admin resolve shows the specific admin error', async () => {
    const deps = memoryWizardDeps({
      api: {
        async getChat() {
          return { id: -1001, title: 'Details MemeZone', username: 'memezone', type: 'channel' };
        },
        async getChatMember() {
          return { status: 'left' };
        },
      },
    });
    await startCreateWizard(user, deps);
    const failed = await handleWizardText(user, { text: '@memezone' }, deps);
    assert.equal(failed.screen.meta.screen, 'wizStep1');
    assert.match(JSON.stringify(failed.screen), /not an admin/);
  });

  test('oversized post media keeps the media error key', async () => {
    const deps = memoryWizardDeps();
    await startCreateWizard(user, deps);
    await handleWizardCallback(user, { action: 'pick', id: '1' }, deps);
    await handleWizardCallback(user, { action: 'next' }, deps);
    const failed = await handleWizardText(
      user,
      {
        photo: [{ file_id: 'f', file_unique_id: 'u', width: 2, height: 2, file_size: 11 * 1024 * 1024 }],
      },
      deps,
    );
    assert.equal(failed.screen.meta.screen, 'wizStep3');
    assert.match(JSON.stringify(failed.screen), /Unsupported media type/);
  });

  test('by_count fallbackAt stays anchored to the step-7 timestamp', async () => {
    let now = NOW;
    const deps = memoryWizardDeps({ now: () => now });
    await startCreateWizard(user, deps);
    await handleWizardCallback(user, { action: 'pick', id: '1' }, deps);
    await handleWizardCallback(user, { action: 'next' }, deps);
    await handleWizardText(
      user,
      { caption: 'Win', photo: [{ file_id: 'f', file_unique_id: 'u', width: 2, height: 2 }] },
      deps,
    );
    await handleWizardCallback(user, { action: 'winners', id: '10' }, deps);
    await handleWizardCallback(user, { action: 'start', id: 'now' }, deps);
    await handleWizardCallback(user, { action: 'join', id: 'Claim' }, deps);
    await handleWizardCallback(user, { action: 'color', id: 'green' }, deps);
    await handleWizardCallback(user, { action: 'end', id: 'count' }, deps);
    await handleWizardCallback(user, { action: 'count', id: '100' }, deps);
    now = NOW + 3600;
    await handleWizardCallback(user, { action: 'ric', id: 'separate_post' }, deps);
    assert.equal(deps.giveaways[0].fallbackAt, fallbackAtFrom(NOW));
    assert.equal(deps.giveaways[0].createdAt, NOW);
  });

  test('launch confirm persists giveawayId and confirm uses the draft row', async () => {
    const deps = memoryWizardDeps();
    await completeToReview(deps);
    const confirm = await showLaunchConfirm(user, 1024, deps);
    assert.equal(confirm.screen.meta.giveawayId, 1024);
    const stored = await deps.fsm.getState(user.tgId);
    assert.equal(stored.data.giveawayId, 1024);
    const launched = await handleWizardCallback(user, { action: 'confirmLaunch' }, deps);
    assert.equal(launched.launched, true);
    assert.equal(deps.giveaways[0].status, 'running');
    assert.equal(deps.giveaways[0].version, 1);
  });

  test('second confirm cannot relaunch a running giveaway', async () => {
    const deps = memoryWizardDeps();
    await completeToReview(deps);
    await showLaunchConfirm(user, 1024, deps);
    await handleWizardCallback(user, { action: 'confirmLaunch' }, deps);
    const queued = deps.enqueued.length;
    await deps.fsm.saveState(user.tgId, {
      step: 'review',
      history: [],
      updatedAt: NOW,
      data: { giveawayId: 1024 },
    });
    const again = await handleWizardCallback(user, { action: 'confirmLaunch' }, deps);
    assert.equal(again.launched, undefined);
    assert.equal(again.reason, 'not_draft');
    assert.equal(deps.enqueued.length, queued);
    assert.equal(deps.giveaways[0].status, 'running');
  });

  test('scheduled launch uses the stored row schedule, not stale FSM startMode', async () => {
    const deps = memoryWizardDeps();
    await completeToReview(deps);
    deps.giveaways[0].scheduledAt = NOW + 7200;
    const stored = await deps.fsm.getState(user.tgId);
    stored.data.startMode = 'now';
    stored.data.scheduledAt = null;
    await deps.fsm.saveState(user.tgId, stored);
    await showLaunchConfirm(user, 1024, deps);
    const launched = await handleWizardCallback(user, { action: 'confirmLaunch' }, deps);
    assert.equal(launched.status, 'scheduled');
    assert.equal(launched.enqueuePublish, false);
    assert.equal(deps.giveaways[0].status, 'scheduled');
    assert.equal(
      deps.enqueued.some((item) => item.name === 'publishGiveaway'),
      false,
    );
  });

  test('launch confirm rejects a giveaway owned by someone else', async () => {
    const deps = memoryWizardDeps();
    await completeToReview(deps);
    deps.giveaways[0].ownerId = 99;
    const confirm = await showLaunchConfirm(user, 1024, deps);
    assert.equal(confirm.denied, true);
    assert.match(JSON.stringify(confirm.screen), /doesn't belong to you/);
  });
});
