// Thin sweep planners (session S3; spec §9.4, §6.3; L4). No I/O.

import { isExpired, WIZARD_TTL_SEC } from '../fsm/wizard.js';
import { toUnixSeconds } from '../time/tz.js';

const VERIFY_GRACE_SEC = 600;
const SWEEP_TASK = Object.freeze({
  publish: 'publishGiveaway',
  draw: 'drawGiveaway',
});

function due(rowTime, now) {
  return Number.isInteger(rowTime) && rowTime <= now;
}

/**
 * Four indexed scans from §9.4 → enqueue list. Never draws.
 * @param {{ scheduled?: object[], runningEnd?: object[], fallback?: object[], verifying?: object[] }} groups
 * @param {number} nowUnix
 */
export function planDueGiveaways(groups, nowUnix) {
  const enqueues = [];
  const seen = new Set();
  function push(task, giveawayId) {
    if (!Number.isInteger(giveawayId) || seen.has(`${task}:${giveawayId}`)) return;
    seen.add(`${task}:${giveawayId}`);
    enqueues.push({ task, input: { giveawayId } });
  }

  for (const row of groups.scheduled ?? []) {
    if (row.status === 'scheduled' && due(row.scheduledAt, nowUnix)) {
      push(SWEEP_TASK.publish, row.id);
    }
  }
  for (const row of groups.runningEnd ?? []) {
    if (row.status === 'running' && due(row.endAt, nowUnix)) {
      push(SWEEP_TASK.draw, row.id);
    }
  }
  for (const row of groups.fallback ?? []) {
    if (row.status === 'running' && due(row.fallbackAt, nowUnix)) {
      push(SWEEP_TASK.draw, row.id);
    }
  }
  for (const row of groups.verifying ?? []) {
    if (row.status !== 'verifying') continue;
    if (!Number.isInteger(row.drawRetryAt)) continue;
    if (row.drawRetryAt <= nowUnix - VERIFY_GRACE_SEC) {
      push(SWEEP_TASK.draw, row.id);
    }
  }
  return { enqueues, heavyWork: false };
}

/**
 * Drop FSM states older than 24 h (and matching drafts).
 * @param {Array<{ tgId: number|string, state: object }>} states
 * @param {number} nowUnix
 */
export function planStaleWizards(states, nowUnix, ttlSec = WIZARD_TTL_SEC) {
  const drop = [];
  for (const item of states ?? []) {
    if (isExpired(item.state, nowUnix, ttlSec)) {
      drop.push({ tgId: item.tgId, userId: item.userId ?? null });
    }
  }
  return { drop };
}

/**
 * Nightly orphan plan: stale drafts + giveaway_channels whose giveaway is gone.
 */
export function planOrphans({
  drafts = [],
  giveawayIds = [],
  links = [],
  participants = [],
  userIds = [],
  ledger = [],
  nowUnix,
  draftMaxAgeSec = WIZARD_TTL_SEC,
}) {
  const idSet = new Set(giveawayIds);
  const deleteDrafts = [];
  for (const draft of drafts) {
    const updated = toUnixSeconds(draft && draft.updatedAt);
    if (updated !== null && nowUnix - updated > draftMaxAgeSec) {
      deleteDrafts.push(draft.id ?? draft.userId);
    }
  }
  const deleteLinks = [];
  for (const link of links) {
    if (!idSet.has(link.giveawayId)) deleteLinks.push(link.id);
  }
  const deleteParticipants = [];
  for (const row of participants) {
    if (!idSet.has(row.giveawayId)) deleteParticipants.push(row.id);
  }
  const userSet = new Set(userIds);
  const deleteLedger = [];
  for (const row of ledger) {
    if (!userSet.has(row.userId)) deleteLedger.push(row.id);
  }
  return { deleteDrafts, deleteLinks, deleteParticipants, deleteLedger };
}
