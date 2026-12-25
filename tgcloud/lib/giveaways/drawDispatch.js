// Injected-adapter draw / verify / publish / notify (session S6). No sdk.

import { KEYS, LIMITS, TTL } from '../config.js';
import { checkConditions } from './entry.js';
import { readAccountLevel } from './liveFilters.js';
import { canClaimDraw, claimDrawPatch, pageParticipantIds, planDrawSelection } from './draw.js';
import {
  isWinnerVerified,
  pendingWinners,
  planRedraw,
  planVerifyBatch,
  removalReason,
  winnerEligible,
} from './verify.js';
import { planPublishMode, renderResults, renderWinnerDm, resultsClaimKey } from './results.js';
import { secureSeed } from '../security/draw.js';
import { SEND_ACTIONS } from '../telegram/send.js';

const MAX_RESULT_RETRIES = 8;

function nowOf(deps) {
  if (typeof deps.now === 'function') return deps.now();
  return Math.floor(Date.now() / 1000);
}

function truthyAdd(value) {
  return value === true;
}

export async function runDrawGiveaway(input, deps) {
  const giveawayId = Number(input.giveawayId);
  if (!Number.isInteger(giveawayId)) return { ok: false, reason: 'bad_id' };
  const nowUnix = nowOf(deps);
  const lockKey = KEYS.lockDrawKey(giveawayId);
  const locked =
    deps.cache && typeof deps.cache.add === 'function'
      ? await deps.cache.add(lockKey, 1, { ttl: TTL.lockDrawKey })
      : true;
  if (locked === false) {
    return { ok: true, skipped: true, reason: 'locked' };
  }

  try {
    const giveaway = await deps.loadGiveaway(giveawayId);
    if (!canClaimDraw(giveaway, nowUnix)) {
      return { ok: true, skipped: true, reason: 'not_claimed' };
    }
    const claimed = await deps.claimDraw(giveawayId, claimDrawPatch(nowUnix), nowUnix);
    if (!claimed) return { ok: true, skipped: true, reason: 'not_claimed' };
    // Step 0 after a successful claim so a losing double-trigger cannot
    // DELETE the in-flight unverified winner set (K-04). Crash-retry still
    // clears leftover verified=0 rows once the grace-clause UPDATE wins.
    if (typeof deps.deleteUnverifiedWinners === 'function') {
      await deps.deleteUnverifiedWinners(giveawayId);
    }

    const existing = typeof deps.listWinners === 'function' ? await deps.listWinners(giveawayId) : [];
    const verified = (existing || []).filter((row) => isWinnerVerified(row));
    if (verified.length > 0) {
      if (typeof deps.enqueue === 'function') {
        await deps.enqueue('verifyWinners', { giveawayId, cursor: 0 });
      }
      return { ok: true, resumed: true, winners: verified.length };
    }

    const ids = [];
    if (typeof deps.pageParticipants === 'function') {
      let cursor = 0;
      for (;;) {
        const page = await deps.pageParticipants(giveawayId, cursor, LIMITS.DRAW_PAGE_SIZE);
        ids.push(...(page.ids || []));
        if (page.nextCursor == null) break;
        cursor = page.nextCursor;
      }
    } else {
      const rows = typeof deps.listParticipants === 'function' ? await deps.listParticipants(giveawayId) : [];
      let cursor = 0;
      for (;;) {
        const page = pageParticipantIds(rows, cursor, LIMITS.DRAW_PAGE_SIZE);
        ids.push(...page.ids);
        if (page.nextCursor == null) break;
        cursor = page.nextCursor;
      }
    }

    const seed =
      deps.seed ||
      (typeof deps.secureSeed === 'function' ? deps.secureSeed() : secureSeed(deps.crypto));
    const plan = planDrawSelection(ids, giveaway.winnerCount, seed, giveawayId, nowUnix);
    await deps.saveDrawState(giveawayId, plan.committed);
    await deps.insertWinners(giveawayId, plan.winners, nowUnix);
    await deps.saveDrawState(giveawayId, plan.revealed);
    if (typeof deps.enqueue === 'function') {
      await deps.enqueue('verifyWinners', { giveawayId, cursor: 0 });
    }
    return {
      ok: true,
      n: plan.n,
      k: plan.k,
      winners: plan.winners.length,
      fewerParticipants: plan.fewerParticipants,
      drawState: plan.revealed,
    };
  } finally {
    if (deps.cache && typeof deps.cache.delete === 'function') {
      await deps.cache.delete(lockKey);
    }
  }
}

async function conditionsFor(giveaway, user, deps) {
  let required = Array.isArray(giveaway && giveaway.requiredChannels)
    ? giveaway.requiredChannels
    : null;
  if (
    (!required || required.length === 0) &&
    giveaway &&
    giveaway.id != null &&
    typeof deps.listRequiredChannels === 'function'
  ) {
    required = (await deps.listRequiredChannels(giveaway.id)) || [];
  }
  const channels = required || [];
  const minLevel = giveaway && Number.isInteger(giveaway.minAccountLevel) ? giveaway.minAccountLevel : 0;
  const checkedUser =
    minLevel > 0 && user
      ? { ...user, accountLevel: await readAccountLevel(user, deps.api) }
      : user;
  return checkConditions({ ...giveaway, requiredChannels: channels }, checkedUser, {
    ...(deps.conditionChecks || {}),
    requiredChannels: channels,
  });
}

export async function runVerifyWinners(input, deps) {
  const giveawayId = Number(input.giveawayId);
  if (!Number.isInteger(giveawayId)) return { ok: false, reason: 'bad_id' };
  const giveaway = await deps.loadGiveaway(giveawayId);
  if (!giveaway) return { ok: false, reason: 'missing' };
  if (giveaway.status === 'finished') {
    if (typeof deps.enqueue === 'function') {
      await deps.enqueue('publishResults', { giveawayId });
    }
    return { ok: true, skipped: true, reason: 'finished' };
  }
  if (giveaway.status !== 'verifying') {
    return { ok: true, skipped: true, reason: 'not_verifying' };
  }

  const winners = await deps.listWinners(giveawayId);
  const batch = planVerifyBatch(winners, 0);
  const required =
    typeof deps.listRequiredChannels === 'function'
      ? await deps.listRequiredChannels(giveawayId)
      : giveaway.requiredChannels || [];
  const withChannels = { ...giveaway, requiredChannels: required };
  const verifyDeps = { ...deps, listRequiredChannels: undefined };

  for (const row of batch.slice) {
    const user = await deps.loadUser(row.userId);
    const rows = await conditionsFor(withChannels, user, verifyDeps);
    if (winnerEligible(rows)) {
      await deps.markVerified(giveawayId, row.userId);
    } else {
      await deps.markRemoved(giveawayId, row.userId, removalReason(rows));
    }
  }

  let latest = await deps.listWinners(giveawayId);
  let pending = pendingWinners(latest);
  const k = Math.min(
    giveaway.winnerCount,
    Number.isInteger(giveaway.drawState && giveaway.drawState.n)
      ? giveaway.drawState.n
      : giveaway.winnerCount,
  );

  if (pending.length === 0) {
    const ids =
      typeof deps.listParticipants === 'function'
        ? (await deps.listParticipants(giveawayId)).map((row) => row.userId)
        : [];
    const drawState = giveaway.drawState && typeof giveaway.drawState === 'object' ? giveaway.drawState : {};
    const seed = drawState.seed;
    const redraw = planRedraw(ids, latest, seed, k);
    if (redraw.replacements.length > 0) {
      await deps.insertWinners(giveawayId, redraw.replacements, nowOf(deps));
      const redrawn = (drawState.redrawn || 0) + redraw.redrawn;
      await deps.saveDrawState(giveawayId, { ...drawState, redrawn });
      if (redraw.replacements.length > LIMITS.VERIFY_WINNERS_BATCH) {
        if (typeof deps.enqueue === 'function') {
          await deps.enqueue('verifyWinners', { giveawayId, cursor: 0 });
        }
        return { ok: true, chained: true, nextCursor: 0, redrawn: redraw.redrawn };
      }
      for (const row of redraw.replacements) {
        const user = await deps.loadUser(row.userId);
        const rows = await conditionsFor(withChannels, user, verifyDeps);
        if (winnerEligible(rows)) {
          await deps.markVerified(giveawayId, row.userId);
        } else {
          await deps.markRemoved(giveawayId, row.userId, removalReason(rows));
        }
      }
      latest = await deps.listWinners(giveawayId);
      pending = pendingWinners(latest);
      if (pending.length > 0) {
        if (typeof deps.enqueue === 'function') {
          await deps.enqueue('verifyWinners', { giveawayId, cursor: 0 });
        }
        return { ok: true, chained: true, nextCursor: 0, redrawn: redraw.redrawn };
      }
    }
  } else if (batch.nextCursor != null) {
    if (typeof deps.enqueue === 'function') {
      await deps.enqueue('verifyWinners', { giveawayId, cursor: batch.nextCursor });
    }
    return { ok: true, chained: true, nextCursor: batch.nextCursor };
  }

  const flipped = await deps.finishGiveaway(giveawayId);
  if (typeof deps.enqueue === 'function') {
    await deps.enqueue('publishResults', { giveawayId });
  }
  return { ok: true, finished: true, flipped: Boolean(flipped), chained: false };
}

export async function runPublishResults(input, deps) {
  const giveawayId = Number(input.giveawayId);
  const attempt = Number.isInteger(input.attempt) ? input.attempt : 0;
  if (!Number.isInteger(giveawayId)) return { ok: false, reason: 'bad_id' };
  const kv = deps.kv;
  const claimKey = resultsClaimKey(giveawayId);
  if (kv && typeof kv.add === 'function') {
    const claimed = await kv.add(claimKey, 1, { ttl: TTL.sentKey });
    if (!truthyAdd(claimed)) return { ok: true, skipped: true, reason: 'already_sent' };
  }
  const giveaway = await deps.loadGiveaway(giveawayId);
  if (!giveaway) {
    if (kv && typeof kv.delete === 'function') await kv.delete(claimKey);
    return { ok: false, reason: 'missing' };
  }
  const channel = typeof deps.getChannel === 'function' ? await deps.getChannel(giveaway.channel) : giveaway.channel;
  const owner = typeof deps.loadUser === 'function' ? await deps.loadUser(giveaway.ownerId) : null;
  const winners = await deps.listWinners(giveawayId);
  const usersById = {};
  for (const row of winners) {
    usersById[row.userId] = await deps.loadUser(row.userId);
  }
  const winnersWithUsers = winners.map((row) => ({ ...row, user: usersById[row.userId] }));
  const lang = owner && owner.lang ? owner.lang : 'en';
  const data = {
    ...giveaway,
    id: giveaway.id,
    channel,
    winners: winnersWithUsers,
    drawState: giveaway.drawState || {},
    variant: 'channel',
    postMedia: giveaway.postMedia,
  };
  const mode = planPublishMode(giveaway);
  if (mode.includeStoredMedia) data.variant = 'edit';
  const screen = renderResults({ lang, tgId: owner && owner.tgId }, data);
  if (typeof deps.publishChannel === 'function') {
    let published;
    try {
      published = await deps.publishChannel({
        chatId: channel && channel.tgChatId,
        screen,
        mode,
        giveaway,
      });
    } catch (error) {
      if (kv && typeof kv.delete === 'function') await kv.delete(claimKey);
      throw error;
    }
    if (published && published.ok === false) {
      if (kv && typeof kv.delete === 'function') await kv.delete(claimKey);
      if (published.action === SEND_ACTIONS.RETRY && attempt < MAX_RESULT_RETRIES && typeof deps.enqueue === 'function') {
        const delay = Number.isInteger(published.retryAfter) && published.retryAfter > 0 ? published.retryAfter + 1 : 1;
        await deps.enqueue('publishResults', { giveawayId, attempt: attempt + 1 }, { delay });
        return { ok: true, retry: true, delay };
      }
      return { ok: false, action: published.action || 'send_failed' };
    }
  }
  if (owner && owner.tgId && typeof deps.sendDm === 'function') {
    const ownerScreen = renderResults(owner, { ...data, variant: 'owner' });
    await deps.sendDm(owner.tgId, ownerScreen, { kind: 'owner' });
  }
  if (typeof deps.enqueue === 'function') {
    await deps.enqueue('notifyWinners', { giveawayId, cursor: 0 });
  }
  return { ok: true, published: true, mode: mode.mode, screen };
}

export async function runNotifyWinners(input, deps) {
  const giveawayId = Number(input.giveawayId);
  const cursor = Number.isInteger(input.cursor) ? input.cursor : 0;
  const attempt = Number.isInteger(input.attempt) ? input.attempt : 0;
  if (!Number.isInteger(giveawayId)) return { ok: false, reason: 'bad_id' };
  const giveaway = await deps.loadGiveaway(giveawayId);
  if (!giveaway) return { ok: false, reason: 'missing' };
  const channel = typeof deps.getChannel === 'function' ? await deps.getChannel(giveaway.channel) : giveaway.channel;
  const winners = (await deps.listWinners(giveawayId))
    .filter((row) => isWinnerVerified(row) && !row.removedReason)
    .sort((a, b) => a.rank - b.rank);
  const batch = winners.slice(cursor, cursor + LIMITS.BROADCAST_BATCH);
  for (const row of batch) {
    const user = await deps.loadUser(row.userId);
    if (!user || !user.tgId || user.blocked || user.started === false) continue;
    const key = KEYS.sentKey('winnerDm', `${giveawayId}:${user.tgId}`);
    if (deps.kv && typeof deps.kv.add === 'function') {
      const once = await deps.kv.add(key, 1, { ttl: TTL.sentKey });
      if (!truthyAdd(once)) continue;
    }
    if (typeof deps.sendDm === 'function') {
      const res = await deps.sendDm(user.tgId, renderWinnerDm(user, { ...giveaway, channel, id: giveaway.id }), {
        kind: 'winner',
      });
      if (res && res.ok === false && res.action === SEND_ACTIONS.RETRY && attempt < MAX_RESULT_RETRIES) {
        if (deps.kv && typeof deps.kv.delete === 'function') await deps.kv.delete(key);
        if (typeof deps.enqueue === 'function') {
          const delay = Number.isInteger(res.retryAfter) && res.retryAfter > 0 ? res.retryAfter + 1 : 1;
          await deps.enqueue('notifyWinners', { giveawayId, cursor, attempt: attempt + 1 }, { delay });
          return { ok: true, retry: true, cursor, delay };
        }
      }
    }
  }
  const next = cursor + batch.length;
  if (next < winners.length && typeof deps.enqueue === 'function') {
    await deps.enqueue('notifyWinners', { giveawayId, cursor: next });
    return { ok: true, chained: true, nextCursor: next };
  }
  return { ok: true, done: true, sent: batch.length };
}

export { planPublishMode, resultsClaimKey };
