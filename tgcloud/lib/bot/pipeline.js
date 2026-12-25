// Inbound bot pipeline (session S2; spec §6.1–§6.2). Pure with injected deps.

import { KEYS, PHASE } from '../config.js';
import { unpack } from '../callbacks/grammar.js';
import { resolveLangSources, setLang as persistLang } from '../users/language.js';
import { applyGrant, grantReferralBonus } from '../wallet/tokens.js';
import { parseCommand } from './startPayload.js';
import { newReferralCode } from './referralCode.js';
import * as screens from './screens.js';
import {
  handleWizardCallback,
  handleWizardText,
  rerenderWizard,
  showLaunchConfirm,
  startCreateWizard,
} from '../giveaways/wizardDispatch.js';
import { handleOwnerCallback } from '../giveaways/ownerDispatch.js';
import { handleJoinCallback, showConditions } from '../giveaways/joinDispatch.js';
import {
  clearAdminTextState,
  handleAdminCallback,
  handleAdminText,
  openAdminConsole,
} from '../adminDispatch.js';

function nowUnix(deps) {
  if (typeof deps.now === 'function') return deps.now();
  return Math.floor(Date.now() / 1000);
}

async function shouldLoadChannelsForMessage(deps, user, parsed) {
  if (typeof deps.listUserChannels !== 'function') return false;
  if (parsed.payload && (parsed.payload.kind === 'addchannel' || parsed.payload.kind === 'addgroup')) {
    return true;
  }
  if ((parsed.type === 'text' || parsed.type === 'unknown') && deps.fsm && typeof deps.fsm.getState === 'function') {
    const state = await deps.fsm.getState(user.tgId);
    return Boolean(state && (state.step === 'step1' || state.step === 'step2'));
  }
  return false;
}

async function shouldLoadChannelsForCallback(deps, parsed) {
  if (typeof deps.listUserChannels !== 'function') return false;
  if (!parsed.ok) return false;
  if (parsed.area === 'gw' && parsed.action === 'create') return true;
  return parsed.area === 'wiz' && ['back', 'replace', 'keep', 'pick', 'remove', 'refresh'].includes(parsed.action);
}

function langOf(user, from, cacheGet) {
  return resolveLangSources({
    cacheGet,
    dbLang: user && user.lang,
    languageCode: from && from.language_code,
  }).lang;
}

async function withLang(deps, user, from) {
  const cached =
    deps.cache && typeof deps.cache.get === 'function'
      ? await deps.cache.get(KEYS.langKey(user.tgId))
      : null;
  const lang = langOf({ ...user, lang: user.lang }, from, cached);
  return { ...user, lang };
}

async function ensureReferralCode(deps, user) {
  if (user.referralCode) return user;
  if (typeof deps.saveReferralCode !== 'function') return user;
  for (let i = 0; i < 5; i += 1) {
    const code = newReferralCode();
    try {
      await deps.saveReferralCode(user.id, code);
      return { ...user, referralCode: code };
    } catch (error) {
      const dup = error && (error.code === 'UNIQUE' || error.code === 'uq');
      if (!dup) throw error;
    }
  }
  return user;
}

function referralLink(deps, code) {
  const username = deps.botUsername;
  if (!username || !code) return '';
  return `https://t.me/${username}?start=ref_${code}`;
}

async function deliver(deps, ctx, screen) {
  if (deps.send && ctx.chatId != null) {
    if (ctx.edit && ctx.messageId != null) {
      let edited;
      try {
        edited = await deps.send.edit(ctx.chatId, ctx.messageId, screen);
      } catch {
        edited = { ok: false, action: 'fresh' };
      }
      if (edited && edited.ok === false && edited.action === 'fresh') {
        const sent = await deps.send.send(ctx.chatId, screen);
        if ((!sent || sent.ok !== false) && typeof deps.deleteMessage === 'function') {
          try {
            await deps.deleteMessage(ctx.chatId, ctx.messageId);
          } catch {
            // previous bubble may already be gone
          }
        }
      }
    } else {
      await deps.send.send(ctx.chatId, screen);
    }
  }
  return {
    ok: true,
    screen: screen.meta.screen,
    blocks: screen.blocks,
    replyMarkup: screen.replyMarkup,
    meta: screen.meta,
  };
}

async function statsData(deps, user) {
  const giveaways = deps.countGiveaways ? await deps.countGiveaways(user.id) : 0;
  const wins = deps.countWins ? await deps.countWins(user.id) : 0;
  const participants = deps.countParticipants ? await deps.countParticipants(user.id) : 0;
  return { giveaways, wins, participants };
}

async function referralsData(deps, user) {
  const invited = deps.countReferrals ? await deps.countReferrals(user.id) : 0;
  return { invited, link: referralLink(deps, user.referralCode) };
}

async function show(deps, ctx, user, name) {
  switch (name) {
    case 'mainMenu':
      return deliver(deps, ctx, screens.mainMenu(user, deps));
    case 'giveawaysHub':
      return deliver(deps, ctx, screens.giveawaysHub(user));
    case 'profile':
      return deliver(deps, ctx, screens.profile(user));
    case 'stars':
      return deliver(deps, ctx, screens.stars(user));
    case 'stats':
      return deliver(deps, ctx, screens.stats(user, await statsData(deps, user)));
    case 'referrals':
      return deliver(deps, ctx, screens.referrals(user, await referralsData(deps, user)));
    case 'commands':
      return deliver(deps, ctx, screens.commands(user));
    case 'language':
      return deliver(deps, ctx, screens.language(user));
    case 'comingSoon':
      return deliver(deps, ctx, screens.comingSoon(user, 'menu.createGame'));
    case 'createGiveaway': {
      await clearAdminTextState(user.tgId, deps);
      if (typeof deps.listUserChannels === 'function' && !user.connected) {
        user = { ...user, connected: await deps.listUserChannels(user.id) };
      }
      const started = await startCreateWizard(user, deps);
      return deliver(deps, ctx, started.screen);
    }
    case 'myGiveaways': {
      const rows = typeof deps.listGiveawaysByOwner === 'function' ? await deps.listGiveawaysByOwner(user.id) : [];
      return deliver(deps, ctx, screens.myGiveaways(user, { items: rows, page: 1 }));
    }
    default:
      return deliver(deps, ctx, screens.genericError(user));
  }
}

async function attributeReferral(deps, from, code) {
  if (!code || typeof deps.findUserByReferralCode !== 'function') return null;
  const referrer = await deps.findUserByReferralCode(code);
  if (!referrer || referrer.tgId === from.id) return null;
  const claimed = deps.claimReferral ? await deps.claimReferral(from.id) : true;
  if (!claimed) return null;
  return referrer;
}

async function finalizeReferral(deps, referrer, invited) {
  if (!referrer || typeof deps.insertReferral !== 'function') return;
  const result = await deps.insertReferral({
    referrerId: referrer.id,
    invitedId: invited.id,
  });
  if (!result || result.inserted === false) return;
  const count = deps.countReferrals ? await deps.countReferrals(referrer.id) : 1;
  const bonus = grantReferralBonus({ referrerId: referrer.id, count, invitedId: invited.id });
  if (!bonus.ledger || !deps.tokenLedger || !deps.kv) return;
  await applyGrant(
    { kv: deps.kv, tokenLedger: deps.tokenLedger },
    { ledger: bonus.ledger, userId: referrer.id },
  );
}

async function registerFrom(deps, from, { onStart, referredBy }) {
  const user = await deps.upsertUser(from, {
    nowUnix: nowUnix(deps),
    onStart,
    referredBy,
  });
  return ensureReferralCode(deps, user);
}

/**
 * Process a private Message update.
 */
export async function processMessage(message, deps) {
  const from = message && message.from;
  if (!from || !Number.isFinite(from.id)) {
    return { ok: false, reason: 'no_from' };
  }
  const chatId = message.chat && message.chat.id;
  const ctx = { chatId, messageId: message.message_id, edit: false };
  const parsed = parseCommand(message.text);

  if (parsed.type === 'harness') {
    const stage = deps.stage ?? PHASE.STAGE;
    if (stage !== 'staging') {
      return { ok: false, reason: 'harness_disabled' };
    }
    return processHarness(parsed.harness, message, deps);
  }

  if (deps.floodCmd) {
    const flood = await deps.floodCmd(from.id);
    if (flood && flood.blocked) {
      const user = { lang: langOf(null, from, null), tgId: from.id };
      const screen = screens.floodNotice(user);
      await deliver(deps, ctx, screen);
      return { ok: false, reason: 'flood', screen: screen.meta.screen, blocks: screen.blocks, meta: screen.meta };
    }
  }

  const onStart = parsed.type === 'start';
  let referrer = null;
  if (onStart && parsed.payload && parsed.payload.kind === 'ref') {
    referrer = await attributeReferral(deps, from, parsed.payload.code);
  }

  let user = await registerFrom(deps, from, {
    onStart,
    referredBy: referrer ? referrer.id : null,
  });
  user = await withLang(deps, user, from);
  if (typeof deps.syncChatCommands === 'function') {
    try {
      await deps.syncChatCommands(user);
    } catch {
      // command menu sync must not block the screen
    }
  }
  if (await shouldLoadChannelsForMessage(deps, user, parsed)) {
    user = { ...user, connected: await deps.listUserChannels(user.id) };
  }

  if (referrer) {
    await finalizeReferral(deps, referrer, user);
    user = { ...user, referredBy: user.referredBy ?? referrer.id };
  }

  try {
    if (parsed.type === 'start') {
      await clearAdminTextState(user.tgId, deps);
      const kind = parsed.payload.kind;
      if (kind === 'gw') {
        const shown = await showConditions(user, parsed.payload.giveawayId, deps);
        return deliver(deps, ctx, shown.screen);
      }
      if (kind === 'addchannel' || kind === 'addgroup') {
        const resumed = await rerenderWizard(user, deps);
        if (resumed && resumed.screen) return deliver(deps, ctx, resumed.screen);
        return show(deps, ctx, user, 'giveawaysHub');
      }
      return show(deps, ctx, user, 'mainMenu');
    }
    if (parsed.type === 'menu') {
      await clearAdminTextState(user.tgId, deps);
      return show(deps, ctx, user, 'mainMenu');
    }
    if (parsed.type === 'giveaways') {
      await clearAdminTextState(user.tgId, deps);
      return show(deps, ctx, user, 'giveawaysHub');
    }
    if (parsed.type === 'profile') {
      await clearAdminTextState(user.tgId, deps);
      return show(deps, ctx, user, 'profile');
    }
    if (parsed.type === 'language') {
      await clearAdminTextState(user.tgId, deps);
      return show(deps, ctx, user, 'language');
    }
    if (parsed.type === 'help') {
      await clearAdminTextState(user.tgId, deps);
      return show(deps, ctx, user, 'commands');
    }
    if (parsed.type === 'admin') {
      const opened = await openAdminConsole(user, deps);
      return deliver(deps, ctx, opened.screen);
    }
    if (parsed.type === 'unknown_command') {
      return deliver(deps, ctx, screens.unknownCommand(user));
    }
    if (parsed.type === 'text' || parsed.type === 'unknown') {
      const adminText = await handleAdminText(user, message, deps);
      if (adminText && adminText.screen) return deliver(deps, ctx, adminText.screen);
      const handled = await handleWizardText(user, message, deps);
      if (handled && handled.screen) return deliver(deps, ctx, handled.screen);
    }
    return show(deps, ctx, user, 'mainMenu');
  } catch {
    return deliver(deps, ctx, screens.genericError(user));
  }
}

async function processHarness(raw, message, deps) {
  let script;
  try {
    script = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'harness_json' };
  }
  if (script && script.action === 'callback') {
    return processCallback(
      {
        id: 'q',
        from: message.from,
        message: { chat: message.chat, message_id: message.message_id },
        data: script.data,
      },
      deps,
    );
  }
  const text = script && script.text ? script.text : '';
  return processMessage({ ...message, text }, { ...deps, stage: 'off' });
}

/**
 * Process a CallbackQuery. Always answerCallbackQuery via deps.answerCb.
 */
export async function processCallback(query, deps) {
  const from = query && query.from;
  const chat =
    (query.message && query.message.chat) ||
    (query.message && query.message.chat_id);
  const chatId = chat && typeof chat === 'object' ? chat.id : chat;
  const messageId = query.message && query.message.message_id;
  const ctx = { chatId, messageId, edit: true };

  const answer = async (text) => {
    if (typeof deps.answerCb === 'function' && query.id != null) {
      await deps.answerCb({ callback_query_id: query.id, text });
    }
  };

  try {
    if (!from || !Number.isFinite(from.id)) {
      await answer();
      return { ok: false, reason: 'no_from' };
    }

    if (deps.floodCb) {
      const flood = await deps.floodCb(from.id);
      if (flood && flood.blocked) {
        await answer();
        const user = { lang: langOf(null, from, null), tgId: from.id };
        const screen = screens.floodNotice(user);
        return { ok: false, reason: 'flood', screen: screen.meta.screen, blocks: screen.blocks, meta: screen.meta };
      }
    }

    let user = await registerFrom(deps, from, { onStart: false, referredBy: null });
    user = await withLang(deps, user, from);
    if (typeof deps.syncChatCommands === 'function') {
      try {
        await deps.syncChatCommands(user);
      } catch {
        // command menu sync must not block the screen
      }
    }
    const parsed = unpack(query.data);
    if (query.id != null && deps.kv && typeof deps.kv.add === 'function') {
      const claimed = await deps.kv.add(`cbq:${query.id}`, 1, { ttl: 60 });
      if (!claimed) {
        await answer();
        return { ok: true, noop: true, duplicate: true };
      }
    }
    if (await shouldLoadChannelsForCallback(deps, parsed)) {
      user = { ...user, connected: await deps.listUserChannels(user.id) };
    }
    if (!parsed.ok) {
      await answer();
      return { ok: true, noop: true };
    }

    const { area, action, id } = parsed;
    let result;

    if (area !== 'adm') {
      await clearAdminTextState(user.tgId, deps);
    }

    if (area === 'lang' && action === 'set') {
      const next = id === 'fa' || id === 'en' || id === 'ru' ? id : user.lang;
      if (typeof deps.saveUserLang === 'function' && deps.cache) {
        await persistLang({
          cache: deps.cache,
          saveUserLang: deps.saveUserLang,
          tgId: user.tgId,
          lang: next,
        });
      } else {
        user = { ...user, lang: next };
      }
      user = { ...user, lang: next };
      result = await show(deps, ctx, user, 'language');
      await answer();
      return result;
    }

    if (area === 'menu') {
      const map = {
        main: 'mainMenu',
        giveaways: 'giveawaysHub',
        profile: 'profile',
        stars: 'stars',
        stats: 'stats',
        referrals: 'referrals',
        commands: 'commands',
        language: 'language',
        game: 'comingSoon',
      };
      result = await show(deps, ctx, user, map[action] ?? 'mainMenu');
      await answer();
      return result;
    }

    if (area === 'gw' && action === 'create') {
      const started = await startCreateWizard(user, deps);
      result = await deliver(deps, ctx, started.screen);
      await answer();
      return result;
    }
    if (area === 'gw' && action === 'launch') {
      const confirm = await showLaunchConfirm(user, id, deps);
      result = await deliver(deps, ctx, confirm.screen);
      await answer();
      return { ...result, status: 'draft' };
    }
    if (area === 'gw' && action === 'mine') {
      result = await show(deps, ctx, user, 'myGiveaways');
      await answer();
      return result;
    }
    if ((area === 'gw' && action !== 'create' && action !== 'launch') || (area === 'nav' && action === 'page')) {
      const join = await handleJoinCallback(user, parsed, deps);
      if (join && join.screen) {
        result = await deliver(deps, ctx, join.screen);
        await answer();
        return result;
      }
      const handled = await handleOwnerCallback(user, parsed, deps);
      if (handled && handled.screen) {
        result = await deliver(deps, ctx, handled.screen);
        await answer();
        return { ...result, cancelled: handled.cancelled, denied: handled.denied, audit: handled.audit };
      }
    }
    if (area === 'adm') {
      const handled = await handleAdminCallback(user, parsed, deps);
      if (handled && handled.screen) {
        result = await deliver(deps, ctx, handled.screen);
        await answer();
        return result;
      }
    }

    if (area === 'wiz') {
      const handled = await handleWizardCallback(user, parsed, deps);
      if (handled && handled.screen) {
        result = await deliver(deps, ctx, handled.screen);
        await answer();
        return { ...result, ...(handled.status ? { status: handled.status } : {}), launched: handled.launched };
      }
      await answer();
      return { ok: true, noop: !handled };
    }

    await answer();
    return { ok: true, noop: true };
  } catch {
    try {
      await answer();
    } catch {
      // answerCallbackQuery must be attempted even on failure
    }
    const fallback = { lang: 'en', tgId: from ? from.id : 0 };
    return deliver(deps, ctx, screens.genericError(fallback));
  }
}

export { parseCommand };
