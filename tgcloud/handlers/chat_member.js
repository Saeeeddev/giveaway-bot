// handlers/chat_member.js — invalidate subs: memo only (spec §6.4).

import { planMembershipInvalidation } from '../lib/bot/chatMembers.js';
import { createPlatformDeps } from '../lib/bot/platform.js';

export default async function chatMemberHandler(update) {
  const plan = planMembershipInvalidation(update);
  if (!plan) return { ok: true, ignored: true };
  const deps = await createPlatformDeps();
  await deps.invalidateSubs(plan.userId, plan.chatId);
  return { ok: true, invalidated: plan.key };
}
