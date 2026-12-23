// publishGiveaway decision core (session S3; spec §8.2; L2; QA K-01/K-02).
// Pure: claim sent:publish:<id> before any send.

import { KEYS, TTL, STYLES } from '../config.js';
import { joinButtonLabel } from './participantCount.js';
import { postBlocks } from './post.js';

export function publishClaimKey(giveawayId) {
  return KEYS.sentKey('publish', giveawayId);
}

export function usableBotUsername(botUsername) {
  const bot = typeof botUsername === 'string' ? botUsername.replace(/^@/, '').trim() : '';
  return bot.length > 0 ? bot : null;
}

export function joinDeepLink(botUsername, giveawayId) {
  const bot = usableBotUsername(botUsername) || '';
  return `https://t.me/${bot}?start=gw_${giveawayId}`;
}

function styleFromName(name) {
  return STYLES[name] === undefined ? STYLES.default : STYLES[name];
}

/**
 * Channel post screen: stored blocks + under-post Join URL (not Mini App).
 */
export function planChannelPost(giveaway, channel, { botUsername } = {}) {
  const url = joinDeepLink(botUsername, giveaway.id);
  const label = joinButtonLabel(giveaway.joinBtnText || 'Join', giveaway.participantsCount || 0);
  const style = styleFromName(giveaway.joinBtnStyle);
  const button = { text: label, url };
  if (style) button.style = style;
  return {
    chatId: channel.tgChatId,
    blocks: postBlocks({
      type: giveaway.postMedia && giveaway.postMedia.type ? giveaway.postMedia.type : 'text',
      file_id: giveaway.postMedia && giveaway.postMedia.file_id,
      text: giveaway.postText,
      entities: giveaway.postEntities,
    }),
    replyMarkup: { inline_keyboard: [[button]] },
    joinUrl: url,
  };
}

/**
 * Claim then describe the publish work. Duplicate claim → skip (K-02).
 * @param {{ kvAdd: Function }} kv
 */
export async function claimPublish(kv, giveawayId) {
  if (!kv || typeof kv.add !== 'function') {
    throw new TypeError('claimPublish expects kv.add');
  }
  const key = publishClaimKey(giveawayId);
  const claimed = await kv.add(key, 1, { ttl: TTL.sentKey });
  return { claimed: claimed === true, key };
}

/**
 * Release a publish claim so a failed/429 send can retry (L2 explicit retry).
 */
export async function releasePublish(kv, giveawayId) {
  if (!kv || typeof kv.delete !== 'function') return false;
  const deleted = await kv.delete(publishClaimKey(giveawayId));
  return deleted === true;
}

/**
 * Publish is allowed for due scheduled rows and immediate launches that are
 * already `running` but not yet posted. Cancelled/finished/draft/verifying
 * rows, already-posted rows, and future scheduled rows are refused.
 */
export function canPublishGiveaway(giveaway, nowUnix) {
  if (!giveaway || giveaway.id == null) return { ok: false, reason: 'missing' };
  if (giveaway.publishedMessageId) return { ok: false, reason: 'already_posted' };
  if (giveaway.status === 'running') return { ok: true };
  if (giveaway.status !== 'scheduled') return { ok: false, reason: 'bad_status' };
  if (Number.isInteger(giveaway.scheduledAt) && Number.isInteger(nowUnix) && giveaway.scheduledAt > nowUnix) {
    return { ok: false, reason: 'not_due' };
  }
  return { ok: true };
}

/**
 * Status/row patch after a successful channel post.
 */
export function publishedPatch(giveaway, messageId, nowUnix) {
  return {
    status: 'running',
    publishedAt: nowUnix,
    publishedMessageId: messageId,
    updatedAt: nowUnix,
  };
}

/**
 * Immediate launch enqueues publish; scheduled launch does not (L1/§9.4).
 */
export function launchEnqueuePlan(giveaway, nowUnix) {
  const scheduledAt = giveaway.scheduledAt;
  const immediate = !Number.isInteger(scheduledAt) || scheduledAt <= nowUnix;
  return {
    status: immediate ? 'running' : 'scheduled',
    enqueuePublish: immediate,
    enqueueCount: true,
  };
}
