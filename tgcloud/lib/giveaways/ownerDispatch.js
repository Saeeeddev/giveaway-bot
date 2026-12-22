// Owner callback controller (session S4). Injected stores; no sdk imports.

import { t } from '../i18n/t.js';
import { renderManageCard } from '../render/screens/wizard.js';
import {
  renderCancelConfirm,
  renderDrawConfirm,
  renderEditGiveaway,
  renderLinkTrackers,
  renderMyGiveaways,
  renderNotYourGiveaway,
  renderOwnerNotice,
} from '../render/screens/owner.js';
import { viewFromGiveaway } from './list.js';
import { applyEditRows, isBotLostAdminError, planInPlaceChannelEdit, planOptimisticEdit } from './edit.js';
import { aggregateLinkTrackers, authorizeOwner, planCancel, planLostAdminOnKick } from './owner.js';
import { KEYS } from '../config.js';

function nowOf(deps) {
  if (typeof deps.now === 'function') return deps.now();
  return Math.floor(Date.now() / 1000);
}

function actorId(user) {
  return user.id ?? user.tgId;
}

function notYours(user) {
  return { ok: true, screen: renderNotYourGiveaway(user), denied: true, audit: false };
}

async function loadOwned(user, giveawayId, deps) {
  if (typeof deps.loadGiveaway !== 'function') return { error: notYours(user) };
  const row = await deps.loadGiveaway(Number(giveawayId));
  if (!row) {
    return {
      error: {
        ok: true,
        screen: renderOwnerNotice(user, { text: t(user.lang, 'errors.notFound') }),
      },
    };
  }
  const auth = authorizeOwner(row, actorId(user));
  if (!auth.ok) return { error: notYours(user) };
  const channel =
    typeof deps.getChannel === 'function' ? await deps.getChannel(row.channel) : row.channel;
  return { giveaway: viewFromGiveaway(row, channel), channel };
}

function manageScreen(user, view) {
  return renderManageCard(user, view);
}

async function listScreen(user, deps, page) {
  const rows = typeof deps.listGiveawaysByOwner === 'function' ? await deps.listGiveawaysByOwner(user.id) : [];
  return renderMyGiveaways(user, { items: rows, page });
}

async function applyPatch(user, giveaway, patch, deps) {
  const planned = planOptimisticEdit(giveaway, {
    ...patch,
    version: giveaway.version,
    nowUnix: nowOf(deps),
  });
  if (!planned.ok) {
    return {
      ok: true,
      screen: renderEditGiveaway(user, { ...giveaway, errorKey: planned.errors[0] && planned.errors[0].errorKey }),
    };
  }
  let rowsAffected = 1;
  if (typeof deps.updateGiveawayWhere === 'function') {
    const result = await deps.updateGiveawayWhere(planned.update.set, planned.update.where);
    rowsAffected = result && result.rowsAffected != null ? result.rowsAffected : 1;
  } else if (typeof deps.updateGiveaway === 'function') {
    await deps.updateGiveaway(giveaway.id, planned.update.set);
  }
  const applied = applyEditRows(rowsAffected);
  if (applied.conflict) {
    const fresh = typeof deps.loadGiveaway === 'function' ? await deps.loadGiveaway(giveaway.id) : giveaway;
    const channel = giveaway.channel;
    return {
      ok: true,
      screen: renderEditGiveaway(user, { ...viewFromGiveaway(fresh, channel), conflict: true }),
    };
  }
  const merged = { ...giveaway, ...planned.update.set };
  const post = planInPlaceChannelEdit(merged, giveaway.channel, { botUsername: deps.botUsername });
  if (post.inPlace && deps.send && typeof deps.send.edit === 'function') {
    try {
      const edited = await deps.send.edit(post.chatId, post.messageId, {
        blocks: post.blocks,
        replyMarkup: post.replyMarkup,
        meta: { screen: 'channelPost', lang: user.lang },
      });
      if (edited && edited.ok === false && isBotLostAdminError(edited.error || edited)) {
        await startLostAdmin(deps, merged, user, giveaway.channel);
      }
    } catch (error) {
      if (isBotLostAdminError(error)) await startLostAdmin(deps, merged, user, giveaway.channel);
      else throw error;
    }
  }
  return { ok: true, screen: renderEditGiveaway(user, { ...merged, saved: true }), edited: true };
}

async function startLostAdmin(deps, giveaway, user, channel) {
  const nowUnix = nowOf(deps);
  const plan = planLostAdminOnKick({ giveaways: [giveaway], nowUnix });
  for (const action of plan.actions) {
    if (deps.kv && typeof deps.kv.set === 'function') {
      await deps.kv.set(KEYS.lostAdminKey(action.giveawayId), action.kvSet);
    }
    if (action.dm && deps.send && user.tgId) {
      const title = channel && (channel.title || channel.username) ? channel.title || channel.username : '';
      await deps.send.send(user.tgId, {
        blocks: [{ type: 'paragraph', text: t(user.lang, 'errors.botLostAdmin', { channel: title }) }],
        replyMarkup: null,
        meta: { screen: 'ownerNotice', lang: user.lang },
      });
    }
    if (action.enqueueRetry && typeof deps.enqueue === 'function') {
      await deps.enqueue(action.enqueueRetry.task, action.enqueueRetry.input, { delay: action.enqueueRetry.delay });
    }
  }
}

async function trackersScreen(user, giveaway, deps) {
  const participants = typeof deps.listParticipants === 'function' ? await deps.listParticipants(giveaway.id) : [];
  const usersById = {};
  if (typeof deps.loadUser === 'function') {
    for (const p of participants) {
      const u = await deps.loadUser(p.userId);
      if (u) usersById[u.id] = u;
      if (u && u.referredBy != null) {
        const ref = await deps.loadUser(u.referredBy);
        if (ref) usersById[ref.id] = ref;
      }
    }
  }
  const stats = aggregateLinkTrackers(participants, usersById);
  return renderLinkTrackers(user, { giveawayId: giveaway.id, stats });
}

/**
 * Owner-area callbacks: gw:open/edit/trackers/cancel/draw/daily/btn/style + nav:page.
 */
export async function handleOwnerCallback(user, parsed, deps) {
  const { area, action, id, arg } = parsed;
  if (area === 'nav' && action === 'page') {
    return { ok: true, screen: await listScreen(user, deps, id) };
  }
  if (area !== 'gw') return null;

  if (action === 'mine') {
    return { ok: true, screen: await listScreen(user, deps, 1) };
  }

  if (action === 'open') {
    const loaded = await loadOwned(user, id, deps);
    if (loaded.error) return loaded.error;
    return { ok: true, screen: manageScreen(user, loaded.giveaway) };
  }

  if (action === 'trackers') {
    const loaded = await loadOwned(user, id, deps);
    if (loaded.error) return loaded.error;
    return { ok: true, screen: await trackersScreen(user, loaded.giveaway, deps) };
  }

  if (action === 'edit') {
    const loaded = await loadOwned(user, id, deps);
    if (loaded.error) return loaded.error;
    return { ok: true, screen: renderEditGiveaway(user, loaded.giveaway) };
  }

  if (action === 'cancel') {
    const loaded = await loadOwned(user, id, deps);
    if (loaded.error) return loaded.error;
    return { ok: true, screen: renderCancelConfirm(user, loaded.giveaway) };
  }

  if (action === 'draw') {
    const loaded = await loadOwned(user, id, deps);
    if (loaded.error) return loaded.error;
    return { ok: true, screen: renderDrawConfirm(user, loaded.giveaway) };
  }

  if (action === 'confirmDraw') {
    const loaded = await loadOwned(user, id, deps);
    if (loaded.error) return loaded.error;
    if (typeof deps.enqueue === 'function') {
      await deps.enqueue('drawGiveaway', { giveawayId: loaded.giveaway.id, manual: true });
    }
    return { ok: true, screen: manageScreen(user, loaded.giveaway), enqueuedDraw: true };
  }

  if (action === 'confirmCancel') {
    const loaded = await loadOwned(user, id, deps);
    if (loaded.error) return loaded.error;
    const nowUnix = nowOf(deps);
    const plan = planCancel(loaded.giveaway, nowUnix);
    if (!plan.ok) return { ok: true, screen: manageScreen(user, loaded.giveaway) };
    let rowsAffected = 1;
    if (typeof deps.updateGiveawayWhere === 'function') {
      const result = await deps.updateGiveawayWhere(plan.set, plan.where);
      rowsAffected = result && result.rowsAffected != null ? result.rowsAffected : 0;
    } else if (typeof deps.updateGiveaway === 'function') {
      await deps.updateGiveaway(loaded.giveaway.id, plan.set);
    }
    if (rowsAffected === 0) return { ok: true, screen: manageScreen(user, loaded.giveaway) };
    const cancelled = { ...loaded.giveaway, status: 'cancelled' };
    const post = planInPlaceChannelEdit(cancelled, loaded.channel, {
      botUsername: deps.botUsername,
      cancelled: true,
      lang: user.lang,
    });
    if (post.inPlace && deps.send && typeof deps.send.edit === 'function') {
      await deps.send.edit(post.chatId, post.messageId, {
        blocks: post.blocks,
        replyMarkup: post.replyMarkup,
        meta: { screen: 'channelPost', lang: user.lang },
      });
    }
    if (plan.enqueueNotify && typeof deps.enqueue === 'function') {
      await deps.enqueue('notifyCancelled', { giveawayId: cancelled.id, cursor: 0 });
    }
    return { ok: true, screen: manageScreen(user, cancelled), cancelled: true };
  }

  if (action === 'daily' || action === 'btn' || action === 'style' || action === 'filt' || action === 'ric') {
    const loaded = await loadOwned(user, id, deps);
    if (loaded.error) return loaded.error;
    const g = loaded.giveaway;
    const patch = {};
    if (action === 'daily') patch.dailyTokenOn = !g.dailyTokenOn;
    if (action === 'btn' && arg) patch.joinBtnText = arg;
    if (action === 'style' && arg) patch.joinBtnStyle = arg;
    if (action === 'filt' && arg === 'captcha') patch.captchaOn = !g.captchaOn;
    if (action === 'ric' && arg) patch.resultsInChannel = arg;
    return applyPatch(user, g, patch, deps);
  }

  return null;
}

export { startLostAdmin };

export async function applyBotMembershipPlan(plan, deps) {
  if (!plan || !plan.chat) return { ok: true, ignored: true };
  const channel =
    typeof deps.getChannelByTgChatId === 'function' ? await deps.getChannelByTgChatId(plan.chat.id) : null;
  if (!channel) return { ok: true, noChannel: true };
  const rows = typeof deps.listGiveawaysByChannel === 'function' ? await deps.listGiveawaysByChannel(channel.id) : [];
  if (plan.isBotAdmin) {
    for (const row of rows) {
      if (deps.kv && typeof deps.kv.delete === 'function') {
        await deps.kv.delete(KEYS.lostAdminKey(row.id));
      }
    }
    return { ok: true, resumed: true };
  }
  const nowUnix = plan.nowUnix ?? nowOf(deps);
  const kick = planLostAdminOnKick({ giveaways: rows, nowUnix });
  for (const action of kick.actions) {
    if (deps.kv && typeof deps.kv.set === 'function') {
      await deps.kv.set(KEYS.lostAdminKey(action.giveawayId), action.kvSet);
    }
    const owner = typeof deps.loadUser === 'function' ? await deps.loadUser(action.ownerId) : null;
    if (action.dm && owner && owner.tgId && deps.send && typeof deps.send.send === 'function') {
      const title = channel.title || channel.username || String(channel.tgChatId);
      const lang = owner.lang || 'en';
      await deps.send.send(owner.tgId, {
        blocks: [{ type: 'paragraph', text: t(lang, 'errors.botLostAdmin', { channel: title }) }],
        replyMarkup: null,
        meta: { screen: 'ownerNotice', lang },
      });
    }
    if (action.enqueueRetry && typeof deps.enqueue === 'function') {
      await deps.enqueue(action.enqueueRetry.task, action.enqueueRetry.input, {
        delay: action.enqueueRetry.delay,
      });
    }
  }
  return { ok: true, kicked: true, n: kick.actions.length };
}
