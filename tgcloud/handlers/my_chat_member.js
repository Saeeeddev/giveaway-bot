// handlers/my_chat_member.js — bot promoted/kicked (spec §6.4).

import { api } from 'sdk';
import { planBotMembership } from '../lib/bot/chatMembers.js';
import { createPlatformDeps } from '../lib/bot/platform.js';
import { applyBotMembershipPlan } from '../lib/giveaways/ownerDispatch.js';

export default async function myChatMemberHandler(update) {
  const me = await api.getMe();
  const plan = planBotMembership(update, me && me.id);
  if (!plan) return { ok: true, ignored: true };
  const deps = await createPlatformDeps();
  const inviter = plan.inviterId
    ? await deps.upsertUser(
        update.from || { id: plan.inviterId },
        { nowUnix: plan.nowUnix ?? Math.floor(Date.now() / 1000), onStart: false },
      )
    : null;
  await deps.upsertChannelFromBotMembership(plan, inviter);
  const ladder = await applyBotMembershipPlan(plan, deps);
  return { ok: true, isBotAdmin: plan.isBotAdmin, ...ladder };
}
