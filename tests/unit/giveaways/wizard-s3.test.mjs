import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { extractPost, postBlocks } from '../../../tgcloud/lib/giveaways/post.js';
import { claimPublish, joinDeepLink, launchEnqueuePlan, planChannelPost } from '../../../tgcloud/lib/giveaways/publish.js';
import { planDueGiveaways, planOrphans, planStaleWizards } from '../../../tgcloud/lib/giveaways/sweeps.js';
import { joinButtonLabel, shouldEditParticipantCount } from '../../../tgcloud/lib/giveaways/participantCount.js';
import {
  confirmReplaceWizard,
  handleWizardCallback,
  handleWizardText,
  showLaunchConfirm,
  startCreateWizard,
} from '../../../tgcloud/lib/giveaways/wizardDispatch.js';
import { KEYS } from '../../../tgcloud/lib/config.js';
import { fallbackAtFrom } from '../../../tgcloud/lib/giveaways/validate.js';
import { validateScreen } from '../../../tgcloud/lib/render/screens/catalog.js';
import { renderWizFilters, renderWizStep2 } from '../../../tgcloud/lib/render/screens/wizard.js';
import { readAccountLevel, readBoostCount } from '../../../tgcloud/lib/giveaways/liveFilters.js';
import {
  renderManageCard,
  renderWizLaunchConfirm,
  renderWizPosted,
  renderWizPostEdit,
  renderWizReview,
  renderWizStep1,
  renderWizStep4,
  renderWizStep5,
  renderWizStep6,
  renderWizStep7,
} from '../../../tgcloud/lib/render/screens/wizard.js';
import { WIZARD_TTL_SEC, isExpired } from '../../../tgcloud/lib/fsm/wizard.js';
import { createSendLayer, toInputRichBlocks } from '../../../tgcloud/lib/telegram/send.js';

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
    const winnerRows = step4.blocks
      .filter((b) => b.type === 'buttons')
      .map((b) => b.rows.map((row) => row.map((btn) => btn.text)));
    assert.deepEqual(winnerRows, [[['1', '3', '5', '10']], [['20', '30', '50']]]);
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
    assert.match(blob, /📝 POST/);
    assert.doesNotMatch(blob, /"Value"/);
    assert.match(blob, /your own,/);
    assert.match(blob, /👁 See the post/);
    assert.match(blob, /✅ Launch giveaway/);
    assert.match(blob, /🎁 Daily token: on/);
    assert.match(blob, /👥 Friends only: off/);
    assert.equal(review.replyMarkup.inline_keyboard[0][0].style, 'danger');
    assert.match(review.replyMarkup.inline_keyboard[0][1].text, /Menu/);
    const launch = review.blocks.find((b) => b.type === 'buttons' && JSON.stringify(b).includes('Launch giveaway'));
    assert.equal(launch.rows[0][0].style, 'success');
    const daily = review.blocks.find((b) => b.type === 'buttons' && JSON.stringify(b).includes('Daily token'));
    assert.equal(daily.rows[0][0].style, 'success');
    const friends = review.blocks.find((b) => b.type === 'buttons' && JSON.stringify(b).includes('Friends only'));
    assert.equal(friends.rows[0][0].style, 'danger');
  });

  test('start, schedule, button, and colour screens match the wizard layout', () => {
    const start = renderWizStep5({ lang: 'en' }, {});
    assert.equal(validateScreen(start), start);
    const startBlob = JSON.stringify(start);
    assert.match(startBlob, /right after launch or at a set time/);
    assert.match(startBlob, /🚀 Right away/);
    assert.match(startBlob, /🗓 Schedule/);
    const startButtons = start.blocks.filter((b) => b.type === 'buttons');
    assert.equal(startButtons[0].rows[0][0].style, 'success');
    assert.equal(startButtons[1].rows[0][0].style, 'primary');

    const schedule = renderWizStep5({ lang: 'en' }, { awaitingSchedule: true, tzOffsetMin: 210 });
    assert.equal(validateScreen(schedule), schedule);
    const scheduleBlob = JSON.stringify(schedule);
    assert.match(scheduleBlob, /Posting time/);
    assert.match(scheduleBlob, /18:00/);
    assert.match(scheduleBlob, /25.09 18:00/);
    assert.match(scheduleBlob, /tomorrow 18:00/);
    assert.match(scheduleBlob, /in 2 hours/);
    assert.match(scheduleBlob, /In 1 hour/);
    assert.match(scheduleBlob, /Tomorrow at 18:00/);

    const button = renderWizStep6({ lang: 'en' }, { joinPhase: 'text' });
    assert.equal(validateScreen(button), button);
    const buttonBlob = JSON.stringify(button);
    assert.match(buttonBlob, /up to 40 characters/);
    assert.match(buttonBlob, /number of participants/);
    assert.match(buttonBlob, /Claim the gift/);
    assert.match(buttonBlob, /Custom text/);

    const colour = renderWizStep6({ lang: 'en' }, { joinPhase: 'color' });
    assert.equal(validateScreen(colour), colour);
    const colourBlob = JSON.stringify(colour);
    assert.match(colourBlob, /Button colour/);
    assert.match(colourBlob, /colour the whole button/);
    const colourButtons = colour.blocks.filter((b) => b.type === 'buttons');
    assert.equal(colourButtons[0].rows[0][0].style, 'success');
    assert.equal(colourButtons[1].rows[0][0].style, 'primary');
    assert.equal(colourButtons[2].rows[0][0].style, 'danger');
  });

  test('results, participant count, and results time screens match the wizard layout', () => {
    const results = renderWizStep7({ lang: 'en', tzOffsetMin: 210 }, {});
    assert.equal(validateScreen(results), results);
    const resultsBlob = JSON.stringify(results);
    assert.match(resultsBlob, /When to announce the results/);
    assert.match(resultsBlob, /enough people have joined/);
    assert.match(resultsBlob, /⏱ By time/);
    assert.match(resultsBlob, /👥 By participant count/);
    const resultButtons = results.blocks.filter((b) => b.type === 'buttons');
    assert.equal(resultButtons[0].rows[0][0].style, 'primary');
    assert.equal(resultButtons[1].rows[0][0].style, 'primary');

    const count = renderWizStep7(
      { lang: 'en', tzOffsetMin: 210 },
      { resultsPhase: 'count', nowUnix: NOW },
    );
    assert.equal(validateScreen(count), count);
    const countBlob = JSON.stringify(count);
    assert.match(countBlob, /How many participants are needed/);
    assert.match(countBlob, /as soon as this number is reached/);
    assert.match(countBlob, /results will still come on/);
    assert.match(countBlob, /100/);
    assert.match(countBlob, /5000/);
    const countRows = count.blocks
      .filter((b) => b.type === 'buttons')
      .map((b) => b.rows.map((row) => row.map((btn) => btn.text)));
    assert.deepEqual(countRows, [[['100', '500', '1000', '5000']]]);

    const time = renderWizStep7({ lang: 'en', tzOffsetMin: 210 }, { resultsPhase: 'time' });
    assert.equal(validateScreen(time), time);
    const timeBlob = JSON.stringify(time);
    assert.match(timeBlob, /Results time/);
    assert.match(timeBlob, /Pick an option or send a date and time/);
    assert.match(timeBlob, /30.09 18:00/);
    assert.match(timeBlob, /tomorrow 18:00/);
    assert.match(timeBlob, /in 3 days/);
    assert.match(timeBlob, /In 1 day/);
    assert.match(timeBlob, /In 7 days/);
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

  test('scheduled launch does not enqueue publish or count', () => {
    const plan = launchEnqueuePlan({ scheduledAt: NOW + 3600 }, NOW);
    assert.equal(plan.status, 'scheduled');
    assert.equal(plan.enqueuePublish, false);
    assert.equal(plan.enqueueCount, false);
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

  test('document/video/animation blocks map cleanly and fallback to native media send', async () => {
    const docPost = extractPost({ document: { file_id: 'doc1', file_unique_id: 'u1', file_size: 100 }, caption: 'Rules' });
    assert.equal(docPost.ok, true);
    const blocks = postBlocks(docPost.post);
    assert.equal(blocks[0].type, 'document');
    assert.deepEqual(toInputRichBlocks(blocks)[0], { type: 'document', document: { type: 'document', media: 'doc1' } });
    const vidBlocks = toInputRichBlocks(postBlocks({ type: 'video', file_id: 'vid1', text: 'Hi' }));
    assert.deepEqual(vidBlocks[0], { type: 'video', video: { type: 'video', media: 'vid1' } });
    const review = renderWizReview(
      { lang: 'en' },
      {
        giveawayId: 10,
        channel: { title: 'Ch' },
        post: docPost.post,
        joinBtnText: 'Join',
        joinBtnStyle: 'green',
        winnerCount: 1,
        endCondition: 'by_time',
        resultsInChannel: 'separate_post',
      },
    );
    assert.match(JSON.stringify(review), /Document/);
    let usedMethod = null;
    const layer = createSendLayer({
      async sendRichMessage() {
        const err = new Error('bad');
        err.code = 400;
        err.description = 'unsupported block';
        throw err;
      },
      async sendDocument(params) {
        usedMethod = params;
        return { message_id: 7 };
      },
    });
    const sent = await layer.send(1, { blocks, replyMarkup: null, meta: { screen: 'channelPost', lang: 'en' } });
    assert.equal(sent.fallback, 'sendDocument');
    assert.equal(usedMethod.document, 'doc1');
    assert.equal(usedMethod.caption, 'Rules');
  });

  test('wiz:pick enforces user_channels link and isBotAdmin', async () => {
    const deps = memoryWizardDeps({
      async isUserChannelLinked() {
        return false;
      },
    });
    await startCreateWizard(user, deps);
    const unlinked = await handleWizardCallback(user, { action: 'pick', id: '1' }, deps);
    assert.equal(unlinked.screen.meta.screen, 'wizStep1');
    assert.match(JSON.stringify(unlinked.screen), /Invalid channel/);

    const kickedDeps = memoryWizardDeps({
      async isUserChannelLinked() {
        return true;
      },
      async getChannel() {
        return { id: 1, tgChatId: -1001, title: 'Ch', isBotAdmin: false };
      },
    });
    await startCreateWizard(user, kickedDeps);
    const kicked = await handleWizardCallback(user, { action: 'pick', id: '1' }, kickedDeps);
    assert.equal(kicked.screen.meta.screen, 'wizStep1');
    assert.match(JSON.stringify(kicked.screen), /not an admin/);
  });

  test('cancel, delete, and replace return feedback and clean up draft rows', async () => {
    const deleted = [];
    const deps = memoryWizardDeps({
      async deleteGiveawayDraft(id, ownerId) {
        deleted.push({ id, ownerId });
        const idx = deps.giveaways.findIndex((g) => g.id === id && g.status === 'draft');
        if (idx >= 0) deps.giveaways.splice(idx, 1);
        return true;
      },
    });
    await completeToReview(deps);
    const delRes = await handleWizardCallback(user, { action: 'delete' }, deps);
    assert.ok(delRes.screen);
    assert.equal(deleted.length, 1);
    assert.equal(deps.giveaways.length, 0);

    await completeToReview(deps);
    const rep = await confirmReplaceWizard({ ...user, connected: [{ id: 1, tgChatId: -1001, title: 'C' }] }, deps, true);
    assert.equal(rep.screen.meta.screen, 'wizStep1');
    assert.equal(deleted.length, 2);
    assert.match(JSON.stringify(rep.screen), /connected channels/);

    const can = await handleWizardCallback(user, { action: 'cancel' }, deps);
    assert.ok(can.screen);
    assert.match(JSON.stringify(can.screen), /cancelled/);
  });

  test('draft spill uses user.id, timezone persists, and review/step5 UX fixes', async () => {
    const drafts = new Map();
    const savedTz = [];
    const deps = memoryWizardDeps({
      kv: {
        async get() {
          return null;
        },
        async set() {},
        async add() {
          return true;
        },
        async incr() {
          return 1;
        },
      },
      async saveDraft(id, state) {
        drafts.set(id, state);
      },
      async loadDraft(id) {
        return drafts.get(id) || null;
      },
      async saveUserTz(tgId, offset) {
        savedTz.push({ tgId, offset });
      },
    });
    await deps.fsm.saveState(user.tgId, {
      step: 'timezone',
      history: ['step5'],
      updatedAt: NOW,
      data: { tzOffsetMin: null, awaitingSchedule: true },
    });
    await handleWizardText(user, { text: '14:30' }, deps);
    assert.equal(savedTz.length, 1);
    assert.equal(savedTz[0].tgId, user.tgId);

    const step1 = renderWizStep1({ lang: 'en' }, { botUsername: 'mybot' });
    assert.match(JSON.stringify(step1.replyMarkup), /startchannel/);
    const step5 = renderWizStep5({ lang: 'en' }, { awaitingSchedule: true, tzOffsetMin: 210 });
    assert.match(JSON.stringify(step5), /tomorrow 18:00/);
    assert.match(JSON.stringify(step5), /in 2 hours/);

    const clockUser = { ...user, tzOffsetMin: null };
    const clockDeps = memoryWizardDeps();
    await startCreateWizard(clockUser, clockDeps);
    await handleWizardCallback(clockUser, { action: 'pick', id: '1' }, clockDeps);
    await handleWizardCallback(clockUser, { action: 'next' }, clockDeps);
    await handleWizardText(clockUser, { text: 'Hi' }, clockDeps);
    await handleWizardCallback(clockUser, { action: 'winners', id: '1' }, clockDeps);
    const askClock = await handleWizardCallback(clockUser, { action: 'start', id: 'sched' }, clockDeps);
    assert.equal(askClock.screen.meta.screen, 'wizTimezone');
    const afterClock = await handleWizardText(clockUser, { text: '14:30' }, clockDeps);
    assert.equal(afterClock.screen.meta.screen, 'wizStep5');
    assert.match(JSON.stringify(afterClock.screen), /Posting time/);
    const picked = await handleWizardCallback(clockUser, { action: 'tmr', id: '1800' }, clockDeps);
    assert.equal(picked.screen.meta.screen, 'wizStep6');
    const posted = renderWizPosted({ lang: 'en' }, { giveawayId: 1, channel: { tgChatId: -100999888 }, publishedMessageId: 5 });
    assert.match(JSON.stringify(posted), /t\.me\/c\/999888\/5/);
    const manage = renderManageCard({ lang: 'en', tzOffsetMin: 0 }, { id: 1, channel: { tgChatId: -100999888 }, publishedMessageId: 5, endCondition: 'by_time', endAt: NOW + 3600 });
    assert.match(JSON.stringify(manage), /t\.me\/c\/999888\/5/);
    assert.doesNotMatch(JSON.stringify(manage), new RegExp(String(NOW + 3600)));

    const badLaunch = await showLaunchConfirm(user, 0, memoryWizardDeps());
    assert.equal(badLaunch.ok, false);
    assert.equal(badLaunch.screen.meta.screen, 'wizReview');

    const staleDate = new Date((NOW - WIZARD_TTL_SEC - 10) * 1000);
    assert.equal(isExpired({ updatedAt: staleDate }, NOW), true);
    assert.deepEqual(planOrphans({ drafts: [{ id: 11, updatedAt: staleDate }], giveawayIds: [], links: [], nowUnix: NOW }).deleteDrafts, [11]);
  });

  test('wiz:edit:time and wiz:edit:post return directly to review; step7 rejects endAt <= scheduledAt', async () => {
    const deps = memoryWizardDeps();
    await completeToReview(deps);
    const timeChoice = await handleWizardCallback(user, { action: 'edit', id: 'time' }, deps);
    assert.equal(timeChoice.screen.meta.screen, 'wizStep5');
    assert.equal(timeChoice.state.data.awaitingSchedule, false);
    const timeBlob = JSON.stringify(timeChoice.screen);
    assert.match(timeBlob, /5\/8 - Start/);
    assert.match(timeBlob, /Right away/);
    assert.match(timeBlob, /Schedule/);
    assert.doesNotMatch(timeBlob, /Posting time/);
    const backNow = await handleWizardCallback(user, { action: 'start', id: 'now' }, deps);
    assert.equal(backNow.screen.meta.screen, 'wizReview');
    const beforeResults = await deps.fsm.getState(user.tgId);
    const openedResults = await handleWizardCallback(user, { action: 'edit', id: 'results' }, deps);
    assert.equal(openedResults.state.step, 'step7');
    assert.equal(openedResults.state.data.endCondition, beforeResults.data.endCondition);
    assert.equal(openedResults.state.data.targetCount, beforeResults.data.targetCount);
    const backResults = await handleWizardCallback(user, { action: 'back' }, deps);
    assert.equal(backResults.screen.meta.screen, 'wizReview');
    assert.equal(backResults.state.data.endCondition, beforeResults.data.endCondition);
    assert.equal(backResults.state.data.errorKey, null);
    assert.doesNotMatch(JSON.stringify(backResults.screen), /Choose whether results are drawn/);
    const postEditor = await handleWizardCallback(user, { action: 'edit', id: 'post' }, deps);
    assert.equal(postEditor.screen.meta.screen, 'wizPostEdit');
    await handleWizardCallback(user, { action: 'edit', id: 'body' }, deps);
    const backPost = await handleWizardText(user, { text: 'Updated post' }, deps);
    assert.equal(backPost.screen.meta.screen, 'wizPostEdit');

    const schedDeps = memoryWizardDeps();
    await startCreateWizard(user, schedDeps);
    await handleWizardCallback(user, { action: 'pick', id: '1' }, schedDeps);
    await handleWizardCallback(user, { action: 'next' }, schedDeps);
    await handleWizardText(user, { text: 'Hi' }, schedDeps);
    await handleWizardCallback(user, { action: 'winners', id: '1' }, schedDeps);
    await handleWizardCallback(user, { action: 'start', id: 'sched' }, schedDeps);
    await handleWizardText(user, { text: 'in 5 days' }, schedDeps);
    await handleWizardCallback(user, { action: 'join', id: 'Join' }, schedDeps);
    await handleWizardCallback(user, { action: 'color', id: 'green' }, schedDeps);
    await handleWizardCallback(user, { action: 'end', id: 'time' }, schedDeps);
    const badEnd = await handleWizardCallback(user, { action: 'in', id: '1' }, schedDeps);
    assert.equal(badEnd.screen.meta.screen, 'wizStep7');
    assert.match(JSON.stringify(badEnd.screen), /after the giveaway starts/);
  });
});

describe('wizard navigation, refresh, and step labels', () => {
  test('step screens show n/8 titles and step 1 has Refresh', () => {
    const step1 = renderWizStep1({ lang: 'en' }, { botUsername: 'bot', connected: [] });
    const blob = JSON.stringify(step1);
    assert.match(blob, /1\/8 - Channel or chat/);
    assert.match(blob, /Refresh/);
    assert.match(blob, /wiz:refresh/);
    const step2 = renderWizStep4({ lang: 'en' });
    assert.match(JSON.stringify(step2), /4\/8 - Winners/);
  });

  test('Back from winners returns to the giveaway post step', async () => {
    const deps = memoryWizardDeps();
    await startCreateWizard(user, deps);
    await handleWizardCallback(user, { action: 'pick', id: '1' }, deps);
    await handleWizardCallback(user, { action: 'next' }, deps);
    await handleWizardText(user, { text: 'Win a prize' }, deps);
    const back = await handleWizardCallback(user, { action: 'back' }, deps);
    assert.equal(back.screen.meta.screen, 'wizStep3');
    assert.equal(back.state.step, 'step3');
    assert.deepEqual(back.state.history, ['step1', 'step2']);
  });

  test('returning to the next step starts it from the previous step default', async () => {
    const deps = memoryWizardDeps();
    await startCreateWizard(user, deps);
    await handleWizardCallback(user, { action: 'pick', id: '1' }, deps);
    await handleWizardCallback(user, { action: 'next' }, deps);
    await handleWizardText(user, { text: 'Win a prize' }, deps);
    await handleWizardCallback(user, { action: 'winners', id: '10' }, deps);
    await handleWizardCallback(user, { action: 'back' }, deps);
    await handleWizardCallback(user, { action: 'back' }, deps);
    const again = await handleWizardText(user, { text: 'Second post' }, deps);
    assert.equal(again.screen.meta.screen, 'wizStep4');
    assert.equal(again.state.data.winnerCount, null);
    assert.equal(again.state.data.post.text, 'Second post');
  });

  test('Refresh reloads newly connected channels on step 1', async () => {
    let connected = [];
    const deps = memoryWizardDeps({
      async listUserChannels() {
        return connected;
      },
    });
    await startCreateWizard(user, deps);
    const empty = await handleWizardCallback(user, { action: 'refresh' }, deps);
    assert.equal(empty.screen.meta.screen, 'wizStep1');
    assert.doesNotMatch(JSON.stringify(empty.screen), /@memezone/);
    connected = [{ id: 1, tgChatId: -1001, title: 'Details MemeZone', username: 'memezone', type: 'channel' }];
    const refreshed = await handleWizardCallback(user, { action: 'refresh' }, deps);
    assert.match(JSON.stringify(refreshed.screen), /@memezone/);
  });
});

describe('custom button text and draft post editor', () => {
  test('custom text asks for the button label and accepts it', async () => {
    const deps = memoryWizardDeps();
    await startCreateWizard(user, deps);
    await handleWizardCallback(user, { action: 'pick', id: '1' }, deps);
    await handleWizardCallback(user, { action: 'next' }, deps);
    await handleWizardText(
      user,
      { caption: 'Win', photo: [{ file_id: 'f', file_unique_id: 'u', width: 2, height: 2 }] },
      deps,
    );
    await handleWizardCallback(user, { action: 'winners', id: '3' }, deps);
    await handleWizardCallback(user, { action: 'start', id: 'now' }, deps);
    const custom = await handleWizardCallback(user, { action: 'join', id: 'custom' }, deps);
    assert.match(JSON.stringify(custom.screen), /Send the button text/);
    const named = await handleWizardText(user, { text: 'Lucky one' }, deps);
    assert.match(JSON.stringify(named.screen), /Button colour/);
    const coloured = await handleWizardCallback(user, { action: 'color', id: 'blue' }, deps);
    assert.equal(coloured.screen.meta.screen, 'wizStep7');
    const stored = await deps.fsm.getState(user.tgId);
    assert.equal(stored.data.joinBtnText, 'Lucky one');
  });

  test('post and button editor only offers edit post and post button', async () => {
    const screen = renderWizPostEdit(
      { lang: 'en' },
      { post: { type: 'photo', text: 'Win a prize' }, joinBtnText: 'Claim', joinBtnStyle: 'blue' },
    );
    assert.equal(validateScreen(screen), screen);
    const blob = JSON.stringify(screen);
    assert.match(blob, /Edit post/);
    assert.match(blob, /Post button/);
    assert.doesNotMatch(blob, /Post template/);
    assert.doesNotMatch(blob, /Gift link/);
    assert.doesNotMatch(blob, /"Value"/);
  });
});

describe('entry filters and required channels', () => {
  test('filters screen matches the condition table and green or red captcha', () => {
    const on = renderWizFilters(
      { lang: 'en' },
      {
        requiredChannels: [{ title: 'Star Link', username: 'starlink' }],
        captchaOn: true,
        premiumOnly: false,
        minAccountLevel: 0,
        channelBoosts: 0,
      },
    );
    assert.equal(validateScreen(on), on);
    const blob = JSON.stringify(on);
    assert.match(blob, /Entry filters/);
    assert.match(blob, /Condition/);
    assert.match(blob, /Now/);
    assert.match(blob, /Human check/);
    assert.match(blob, /Premium only/);
    assert.match(blob, /Account level/);
    assert.match(blob, /Boosts/);
    assert.match(blob, /What each condition checks/);
    assert.match(blob, /Captcha: on/);
    assert.match(blob, /Premium: no/);
    assert.doesNotMatch(blob, /Countries/);
    assert.doesNotMatch(blob, /NFT/);
    const captcha = on.blocks
      .filter((block) => block.type === 'buttons')
      .flatMap((block) => block.rows.flat())
      .find((button) => String(button.text).includes('Captcha'));
    assert.equal(captcha.style, 'success');
    const premium = on.blocks
      .filter((block) => block.type === 'buttons')
      .flatMap((block) => block.rows.flat())
      .find((button) => String(button.text).includes('Premium'));
    assert.equal(premium.style, 'danger');

    const off = renderWizFilters({ lang: 'en' }, { captchaOn: false, premiumOnly: true });
    const offBlob = JSON.stringify(off);
    assert.match(offBlob, /Captcha: off/);
    assert.match(offBlob, /Premium: yes/);
    const captchaOff = off.blocks
      .filter((block) => block.type === 'buttons')
      .flatMap((block) => block.rows.flat())
      .find((button) => String(button.text).includes('Captcha'));
    assert.equal(captchaOff.style, 'danger');
  });

  test('subscriptions step keeps more than one required channel', async () => {
    const deps = memoryWizardDeps();
    const chats = {
      '@memezone': { id: -1001, title: 'Details MemeZone', username: 'memezone', type: 'channel' },
      '@alpha': { id: -1002, title: 'Alpha', username: 'alpha', type: 'channel' },
      '@beta': { id: -1003, title: 'Beta', username: 'beta', type: 'channel' },
    };
    let nextId = 1;
    deps.api.getChat = async (params) => {
      const hit = chats[params.chat_id];
      if (!hit) throw new Error('missing');
      return hit;
    };
    deps.api.getChatMember = async () => ({ status: 'administrator', can_post_messages: true });
    deps.storeChannel = async (_store, chat) => ({
      id: nextId++,
      tgChatId: chat.id,
      title: chat.title,
      username: chat.username,
      type: chat.type,
    });
    await startCreateWizard(user, deps);
    await handleWizardText(user, { text: '@memezone' }, deps);
    await handleWizardText(user, { text: '@alpha' }, deps);
    const added = await handleWizardText(user, { text: '@beta' }, deps);
    assert.equal(added.state.step, 'step2');
    assert.equal(added.state.data.requiredChannels.length, 3);
    const screen = renderWizStep2(
      { lang: 'en' },
      {
        requiredChannels: added.state.data.requiredChannels,
        connected: [
          { id: 4, tgChatId: -1004, title: 'Gamma', username: 'gamma' },
        ],
      },
    );
    assert.match(JSON.stringify(screen), /Add «@gamma»/);
  });

  test('draft filters can reopen required channels and keep the extra ones', async () => {
    const deps = memoryWizardDeps();
    await deps.fsm.saveState(user.tgId, {
      step: 'filters',
      history: ['review'],
      updatedAt: NOW,
      data: {
        channel: { id: 1, tgChatId: -1001, title: 'Details MemeZone', username: 'memezone' },
        requiredChannels: [
          { id: 1, tgChatId: -1001, title: 'Details MemeZone', username: 'memezone' },
          { id: 2, tgChatId: -1002, title: 'Alpha', username: 'alpha' },
        ],
        captchaOn: true,
        premiumOnly: false,
        minAccountLevel: 0,
        channelBoosts: 0,
      },
    });
    const opened = await handleWizardCallback(user, { action: 'filt', id: 'channels' }, deps);
    assert.equal(opened.state.step, 'step2');
    assert.equal(opened.state.data.requiredChannels.length, 2);
    const level = await handleWizardCallback(user, { action: 'back' }, deps);
    assert.equal(level.state.step, 'filters');
    const levelScreen = await handleWizardCallback(user, { action: 'filt', id: 'level' }, deps);
    assert.equal(levelScreen.state.data.filterPhase, 'level');
    const levelBlob = JSON.stringify(levelScreen.screen);
    assert.match(levelBlob, /Account level/);
    assert.match(levelBlob, /Don't check/);
    assert.match(levelBlob, /5\+/);
    assert.match(levelBlob, /30\+/);
    assert.match(levelBlob, /Custom amount/);
    const raised = await handleWizardCallback(user, { action: 'filt', id: 'l5' }, deps);
    assert.equal(raised.state.data.minAccountLevel, 5);
    assert.equal(raised.state.data.filterPhase, null);
    const boostScreen = await handleWizardCallback(user, { action: 'filt', id: 'boosts' }, deps);
    assert.equal(boostScreen.state.data.filterPhase, 'boosts');
    const boostBlob = JSON.stringify(boostScreen.screen);
    assert.match(boostBlob, /Channel boosts/);
    assert.match(boostBlob, /Not required/);
    assert.match(boostBlob, /1\+/);
    assert.match(boostBlob, /10\+/);
    assert.match(boostBlob, /Details MemeZone/);
    const boosted = await handleWizardCallback(user, { action: 'filt', id: 'b2' }, deps);
    assert.equal(boosted.state.data.channelBoosts, 2);
    await handleWizardCallback(user, { action: 'filt', id: 'boosts' }, deps);
    await handleWizardCallback(user, { action: 'filt', id: 'bc' }, deps);
    const custom = await handleWizardText(user, { text: '7' }, deps);
    assert.equal(custom.state.data.channelBoosts, 7);
    assert.equal(custom.state.data.filterPhase, null);
    const captcha = await handleWizardCallback(user, { action: 'filt', id: 'captcha' }, deps);
    assert.equal(captcha.state.data.captchaOn, false);
    assert.match(JSON.stringify(captcha.screen), /Captcha: off/);
  });

  test('account level and boost reads use the signals the bot can see', async () => {
    const level = await readAccountLevel(
      { tgId: 7 },
      {
        async getChat() {
          return { rating: { level: 12 } };
        },
      },
    );
    assert.equal(level, 12);
    const missing = await readAccountLevel({ tgId: 7 }, { async getChat() { return {}; } });
    assert.equal(missing, 0);
    const count = await readBoostCount(
      {
        async getUserChatBoosts() {
          return { boosts: [{}, {}] };
        },
      },
      -1001,
      7,
    );
    assert.equal(count, 2);
  });
});
