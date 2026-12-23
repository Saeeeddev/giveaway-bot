// tgcloud/lib/channels/adminCheck.js — L10 rights decision (session S1).
// Pure: given a getChatMember(bot) result + chat type → { ok, reason }.
// Channel: administrator/creator with can_post_messages.
// Group/supergroup ("chat"): administrator/creator with can_send_messages.
// Creator is always ok (implicit full rights even if flags are omitted).

export const ADMIN_REASONS = Object.freeze({
  OK: null,
  BOT_NOT_ADMIN: 'bot_not_admin',
  CANNOT_POST: 'cannot_post_messages',
  CANNOT_SEND: 'cannot_send_messages',
  UNVERIFIABLE: 'unverifiable',
  UNKNOWN_TYPE: 'unknown_chat_type',
});

const ADMIN_STATUSES = new Set(['administrator', 'creator']);

/**
 * Map Bot API chat.type onto the schema `channels.type` enum.
 * @param {unknown} apiType
 * @returns {'channel'|'chat'|null}
 */
export function schemaChatType(apiType) {
  if (apiType === 'channel') return 'channel';
  if (apiType === 'group' || apiType === 'supergroup' || apiType === 'chat') return 'chat';
  return null;
}

/**
 * @param {{ status?: string, can_post_messages?: boolean, can_send_messages?: boolean }|null} member
 * @param {string} chatType Bot API or schema type
 * @returns {{ ok: boolean, reason: string|null, schemaType: 'channel'|'chat'|null }}
 */
export function adminCheck(member, chatType) {
  const schemaType = schemaChatType(chatType);
  if (!member || typeof member !== 'object') {
    return { ok: false, reason: ADMIN_REASONS.UNVERIFIABLE, schemaType };
  }
  if (!ADMIN_STATUSES.has(member.status)) {
    return { ok: false, reason: ADMIN_REASONS.BOT_NOT_ADMIN, schemaType };
  }
  if (schemaType === null) {
    return { ok: false, reason: ADMIN_REASONS.UNKNOWN_TYPE, schemaType };
  }
  if (member.status === 'creator') {
    return { ok: true, reason: ADMIN_REASONS.OK, schemaType };
  }
  if (schemaType === 'channel') {
    if (member.can_post_messages === true) {
      return { ok: true, reason: ADMIN_REASONS.OK, schemaType };
    }
    return { ok: false, reason: ADMIN_REASONS.CANNOT_POST, schemaType };
  }
  if (member.can_send_messages === true) {
    return { ok: true, reason: ADMIN_REASONS.OK, schemaType };
  }
  return { ok: false, reason: ADMIN_REASONS.CANNOT_SEND, schemaType };
}

/**
 * Wizard re-ask errorKey when L10 fails. Callers re-render step 1.
 * @param {{ ok: boolean, reason: string|null }} decision
 * @returns {string|null}
 */
export function adminErrorKey(decision) {
  if (!decision || decision.ok) return null;
  if (decision.reason === ADMIN_REASONS.BOT_NOT_ADMIN) return 'wiz.step1.errNotAdmin';
  if (decision.reason === ADMIN_REASONS.CANNOT_POST) return 'wiz.step1.errCannotPost';
  if (decision.reason === ADMIN_REASONS.CANNOT_SEND) return 'wiz.step1.errCannotSend';
  if (decision.reason === ADMIN_REASONS.UNVERIFIABLE) return 'wiz.step1.errUnverifiable';
  return 'wiz.step1.errRef';
}
