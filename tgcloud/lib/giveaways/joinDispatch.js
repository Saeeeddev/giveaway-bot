// Join session controller + Mini App handlers (session S5). Injected deps; no sdk.

import { KEYS, LIMITS, TTL } from '../config.js';
import { t } from '../i18n/t.js';
import { secureSeed, sha256Hex } from '../security/draw.js';
import { checkConditions, advisoryFingerprint } from './entry.js';
import { boostChatId, readAccountLevel, readBoostCount } from './liveFilters.js';
import { membershipMemoKey, membershipStatus, invalidateMembershipMemo } from '../channels/membership.js';
import { applyGrant, grantDailyToken, grantJoinToken } from '../wallet/tokens.js';
import { renderConditionsScreen } from '../render/screens/conditions.js';
import {
  JOIN_CODES,
  captchaStoreKeys,
  countKey,
  evaluateCaptcha,
  joinEligibility,
  joinError,
  newCaptchaChallenge,
  parseTaskKey,
  publicGiveaway,
  taskChecklist,
} from './join.js';
import { postUrl } from './list.js';

function clientIp(ctx) {
  if (!ctx || typeof ctx !== 'object') return '';
  const direct = ctx.ip || ctx.clientIp || ctx.remoteAddress;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();
  const headers = ctx.headers || (ctx.request && ctx.request.headers);
  if (headers && typeof headers === 'object') {
    const forwarded = headers['x-forwarded-for'] || headers['X-Forwarded-For'];
    if (typeof forwarded === 'string' && forwarded.trim()) return forwarded.split(',')[0].trim();
  }
  return '';
}

async function claimJoinIdentity(giveawayId, userId, raw, keyFor, deps) {
  if (!raw || !deps.kv || typeof deps.kv.add !== 'function') return;
  const hash = sha256Hex(String(raw)).slice(0, 32);
  const key = keyFor(giveawayId, hash);
  const claimed = await deps.kv.add(key, userId, { ttl: TTL.spamDeviceKey });
  if (claimed) return;
  if (typeof deps.kv.get !== 'function') throw joinError(JOIN_CODES.DUPLICATE_ENTRY);
  const owner = await deps.kv.get(key);
  if (String(owner) !== String(userId)) throw joinError(JOIN_CODES.DUPLICATE_ENTRY);
}

async function noteFakeEntry(giveaway, deps) {
  const next = (Number.isInteger(giveaway.fakeEntriesCount) ? giveaway.fakeEntriesCount : 0) + 1;
  giveaway.fakeEntriesCount = next;
  if (typeof deps.updateGiveaway !== 'function') return;
  try {
    await deps.updateGiveaway(giveaway.id, { fakeEntriesCount: next });
  } catch {
    if (deps.kv && typeof deps.kv.incr === 'function') {
      await deps.kv.incr(KEYS.errKey('fake-entry'), 1);
    }
  }
}

async function notifyParticipant(user, giveaway, deps) {
  const chatId = Number.isFinite(user.tgId) ? user.tgId : user.id;
  if (!chatId || !deps.api || typeof deps.api.sendMessage !== 'function') return;
  const claim = KEYS.sentKey('join-notice', `${giveaway.id}:${user.id}`);
  if (deps.kv && typeof deps.kv.add === 'function') {
    const claimed = await deps.kv.add(claim, 1, { ttl: TTL.sentKey });
    if (!claimed) return;
  }
  try {
    await deps.api.sendMessage({
      chat_id: chatId,
      text: t(user.lang || 'en', 'join.participantNotice', { id: giveaway.id }),
    });
  } catch {
    if (deps.kv && typeof deps.kv.delete === 'function') await deps.kv.delete(claim);
    if (deps.kv && typeof deps.kv.incr === 'function') {
      await deps.kv.incr(KEYS.errKey('join-notice'), 1);
    }
  }
}

function nowOf(deps) {
  if (typeof deps.now === 'function') return deps.now();
  return Math.floor(Date.now() / 1000);
}

async function requiredChannels(giveaway, deps) {
  if (Array.isArray(giveaway.requiredChannels) && giveaway.requiredChannels.length) {
    return giveaway.requiredChannels;
  }
  if (typeof deps.listRequiredChannels === 'function') {
    return (await deps.listRequiredChannels(giveaway.id)) || [];
  }
  return [];
}

async function withChannels(giveaway, deps) {
  const required = await requiredChannels(giveaway, deps);
  const host =
    giveaway.channel && typeof giveaway.channel === 'object'
      ? giveaway.channel
      : typeof deps.getChannel === 'function'
        ? await deps.getChannel(giveaway.channel)
        : null;
  return { ...giveaway, requiredChannels: required, channel: host || giveaway.channel };
}

async function captchaMet(giveaway, user, deps) {
  const keys = captchaStoreKeys(giveaway.id, user.id);
  if (!deps.kv || typeof deps.kv.get !== 'function') return { met: false };
  const done = await deps.kv.get(keys.done);
  return { met: done === true || done === 1 || done === 'done' };
}

function freshCaptchaSeed(deps) {
  if (typeof deps.secureSeed === 'function') return deps.secureSeed();
  return secureSeed(deps.crypto);
}

async function membershipLive(channel, user, deps) {
  const botIsAdmin = Boolean(channel && channel.isBotAdmin === true);
  if (!botIsAdmin) return { unverifiable: true, met: false };
  const chatId = channel.tgChatId ?? channel.id;
  const uid = user.tgId ?? user.id;
  const key = membershipMemoKey(uid, chatId);
  if (deps.cache && typeof deps.cache.get === 'function') {
    const memo = await deps.cache.get(key);
    if (memo != null) return memo;
  }
  if (!deps.api || typeof deps.api.getChatMember !== 'function') {
    return { unverifiable: true, met: false };
  }
  try {
    const member = await deps.api.getChatMember({ chat_id: chatId, user_id: uid });
    const decided = membershipStatus(member, { botIsAdmin });
    const live = { met: decided.met, status: decided.status };
    if (deps.cache && typeof deps.cache.set === 'function') {
      await deps.cache.set(key, live, { ttl: TTL.subsKey });
    }
    return live;
  } catch {
    return { unverifiable: true, met: false };
  }
}

async function withLiveLevel(giveaway, user, deps) {
  const minLevel = giveaway && Number.isInteger(giveaway.minAccountLevel) ? giveaway.minAccountLevel : 0;
  if (minLevel <= 0) return user;
  const accountLevel = await readAccountLevel(user, deps.api);
  return { ...user, accountLevel };
}

async function conditionsFor(giveaway, user, deps) {
  const required = await requiredChannels(giveaway, deps);
  const resolved = { ...giveaway, requiredChannels: required };
  const checkedUser = await withLiveLevel(giveaway, user, deps);
  const rows = await checkConditions(resolved, checkedUser, {
    requiredChannels: required,
    membership: (channel, u) => membershipLive(channel, u, deps),
    captcha: (g, u) => captchaMet(g, u, deps),
    boosts: async () => {
      const chatId = await boostChatId(resolved, deps);
      const count = await readBoostCount(deps.api, chatId, checkedUser.tgId ?? checkedUser.id);
      return { count };
    },
  });
  return rows.map((row) => {
    if (row.key !== 'subscription') return row;
    const ch = (resolved.requiredChannels || []).find(
      (c) => String(c.id ?? c.tgChatId) === String(row.channelId),
    );
    return { ...row, channel: ch || { id: row.channelId, title: row.detail } };
  });
}

export async function showConditions(user, giveawayId, deps, { invalidate } = {}) {
  const row = typeof deps.loadGiveaway === 'function' ? await deps.loadGiveaway(Number(giveawayId)) : null;
  if (!row) {
    return {
      ok: true,
      screen: {
        blocks: [{ type: 'paragraph', text: t(user.lang, 'errors.notFound') }],
        replyMarkup: null,
        meta: { screen: 'error', lang: user.lang },
      },
    };
  }
  const giveaway = await withChannels(row, deps);
  if (invalidate && Array.isArray(giveaway.requiredChannels)) {
    for (const ch of giveaway.requiredChannels) {
      const chatId = ch.tgChatId ?? ch.id;
      if (deps.cache && typeof deps.cache.delete === 'function') {
        await invalidateMembershipMemo(deps.cache, user.tgId ?? user.id, chatId);
      }
    }
  }
  const already =
    typeof deps.getParticipant === 'function'
      ? Boolean(await deps.getParticipant(giveaway.id, user.id))
      : false;
  const conditions = await conditionsFor(giveaway, user, deps);
  const screen = renderConditionsScreen(user, {
    giveaway,
    conditions,
    alreadyJoined: already,
    appId: deps.appId,
    postUrl: postUrl(giveaway.channel, giveaway.publishedMessageId),
  });
  return { ok: true, screen };
}

export async function handleJoinCallback(user, parsed, deps) {
  if (parsed.area !== 'gw' || parsed.action !== 'check') return null;
  return showConditions(user, parsed.id, deps, { invalidate: true });
}

function throwJoin(eligibility, lang) {
  if (eligibility.ok) return;
  const code = eligibility.code;
  let message = code;
  if (code === JOIN_CODES.NOT_ELIGIBLE) message = lang ? undefined : code;
  const err = joinError(code, {
    conditionKey: eligibility.conditionKey ?? null,
    reason: eligibility.reason ?? null,
  });
  if (lang) {
    if (code === JOIN_CODES.NOT_ELIGIBLE) err.message = t(lang, 'errors.notEligible');
    else if (code === JOIN_CODES.ALREADY_JOINED) err.message = t(lang, 'errors.alreadyJoined');
    else if (code === JOIN_CODES.GIVEAWAY_ENDED) err.message = t(lang, 'errors.finished');
    else if (code === JOIN_CODES.CAPTCHA_LOCKED) err.message = t(lang, 'errors.captchaLocked');
  }
  throw err;
}

async function actorUser(initUser, deps) {
  const tgId = initUser && initUser.id;
  if (!Number.isFinite(tgId)) throw joinError(JOIN_CODES.NOT_ELIGIBLE);
  if (typeof deps.upsertUser === 'function') {
    const row = await deps.upsertUser(initUser, {
      nowUnix: nowOf(deps),
      onStart: false,
      referredBy: null,
    });
    return {
      ...row,
      tgId: row.tgId ?? tgId,
      username: initUser.username || row.username || null,
      isPremium: Boolean(initUser.is_premium || row.isPremium),
    };
  }
  return { id: tgId, tgId, lang: 'en', isPremium: Boolean(initUser.is_premium) };
}

export async function handleGetGiveaway(input, ctx, deps) {
  const giveawayId = Number(input && input.giveawayId != null ? input.giveawayId : input && input.gw);
  const fromStart =
    ctx && ctx.initData && typeof ctx.initData.start_param === 'string' && ctx.initData.start_param.startsWith('gw_')
      ? Number(ctx.initData.start_param.slice(3))
      : null;
  const id = Number.isInteger(giveawayId) && giveawayId > 0 ? giveawayId : fromStart;
  const user = await actorUser(ctx.initData && ctx.initData.user, deps);
  const row = await deps.loadGiveaway(id);
  if (!row) throw joinError('NOT_FOUND');
  const giveaway = await withChannels(row, deps);
  const conditions = await conditionsFor(giveaway, user, deps);
  const already = deps.getParticipant ? Boolean(await deps.getParticipant(id, user.id)) : false;
  const keys = captchaStoreKeys(id, user.id);
  let challenge = null;
  if (giveaway.captchaOn && deps.kv) {
    challenge = newCaptchaChallenge(freshCaptchaSeed(deps));
    await deps.kv.set(keys.question, challenge.expected, { ttl: TTL.sentKey });
  }
  return {
    giveaway: publicGiveaway(giveaway),
    conditions,
    tasks: taskChecklist(conditions),
    alreadyJoined: already,
    captcha: challenge ? { prompt: challenge.prompt } : null,
    joinUrl: `/?gw=${id}`,
    lang: user.lang || 'en',
  };
}

export async function handleVerifyTask(input, ctx, deps) {
  const giveawayId = Number(input.giveawayId);
  const taskKey = input.taskKey;
  const user = await actorUser(ctx.initData && ctx.initData.user, deps);
  const row = await deps.loadGiveaway(giveawayId);
  if (!row) throw joinError('NOT_FOUND');
  const giveaway = await withChannels(row, deps);
  const parsed = parseTaskKey(taskKey);
  const nowUnix = nowOf(deps);

  if (parsed.kind === 'captcha') {
    const keys = captchaStoreKeys(giveawayId, user.id);
    const lock = deps.kv ? await deps.kv.get(keys.lock) : null;
    if (lock != null) throw joinError(JOIN_CODES.CAPTCHA_LOCKED);
    const expected = deps.kv ? await deps.kv.get(keys.question) : null;
    const attempts = deps.kv ? Number(await deps.kv.get(keys.attempts)) || 0 : 0;
    const result = evaluateCaptcha({ expected, answer: input.answer, attempts, nowUnix });
    if (result.code === JOIN_CODES.CAPTCHA_LOCKED) {
      if (deps.kv && typeof deps.kv.set === 'function') {
        await deps.kv.set(keys.lock, result.lockedUntil, { ttl: LIMITS.CAPTCHA_COOLDOWN_SEC });
        await deps.kv.set(keys.attempts, result.attempts, { ttl: TTL.sentKey });
      }
      throw joinError(JOIN_CODES.CAPTCHA_LOCKED, { lockedUntil: result.lockedUntil });
    }
    if (!result.ok) {
      if (deps.kv) await deps.kv.set(keys.attempts, result.attempts, { ttl: TTL.sentKey });
      return { met: false, attempts: result.attempts, taskKey };
    }
    if (deps.kv) {
      await deps.kv.set(keys.done, 'done', { ttl: TTL.sentKey });
      await deps.kv.set(keys.attempts, 0, { ttl: TTL.sentKey });
    }
    return { met: true, taskKey };
  }

  if (parsed.kind === 'subscription') {
    const ch = (giveaway.requiredChannels || []).find(
      (c) => String(c.id ?? c.tgChatId) === String(parsed.channelId),
    );
    if (ch && deps.cache) {
      await invalidateMembershipMemo(deps.cache, user.tgId, ch.tgChatId ?? ch.id);
    }
    const live = ch ? await membershipLive(ch, user, deps) : { met: false };
    return { met: live.met === true, taskKey, idempotent: live.met === true };
  }

  return { met: false, taskKey };
}

export async function handleJoinGiveaway(input, ctx, deps) {
  const giveawayId = Number(input.giveawayId);
  const user = await actorUser(ctx.initData && ctx.initData.user, deps);
  const row = await deps.loadGiveaway(giveawayId);
  if (!row) throw joinError('NOT_FOUND');
  const giveaway = await withChannels(row, deps);
  const already = deps.getParticipant ? Boolean(await deps.getParticipant(giveawayId, user.id)) : false;
  const conditions = await conditionsFor(giveaway, user, deps);
  const eligibility = joinEligibility(giveaway, { alreadyJoined: already, conditions });
  throwJoin(eligibility, user.lang);

  const deviceId = typeof input.deviceId === 'string' ? input.deviceId.trim().slice(0, 80) : '';
  try {
    await claimJoinIdentity(giveawayId, user.id, deviceId, KEYS.spamDeviceKey, deps);
    await claimJoinIdentity(giveawayId, user.id, clientIp(ctx), KEYS.spamIpKey, deps);
  } catch (error) {
    if (error && error.code === JOIN_CODES.DUPLICATE_ENTRY) {
      await noteFakeEntry(giveaway, deps);
    }
    throw error;
  }

  const lockKey = KEYS.lockJoinKey(giveawayId, user.id);
  let lockHeld = false;
  if (deps.cache && typeof deps.cache.add === 'function') {
    const claimed = await deps.cache.add(lockKey, 1, { ttl: TTL.lockJoinKey });
    if (!claimed) throw joinError(JOIN_CODES.ALREADY_JOINED);
    lockHeld = true;
  }

  try {
    const fp = advisoryFingerprint({
      platform: input.platform,
      tgwVersion: input.tgw_version || input.version,
      userId: user.id,
    });
    if (deps.kv && typeof deps.kv.add === 'function') {
      await deps.kv.add(fp.key, 1, { ttl: TTL.devKey });
    }

    const insert = deps.insertParticipant
      ? await deps.insertParticipant({
          giveawayId,
          userId: user.id,
          deviceFp: fp.fp,
          tasks: { captcha: giveaway.captchaOn ? 'done' : undefined },
        })
      : { inserted: true };

    if (insert && insert.inserted === false) {
      throw joinError(JOIN_CODES.ALREADY_JOINED);
    }

    const grant = grantJoinToken({ userId: user.id, giveawayId });
    if (deps.kv && deps.tokenLedger) {
      await applyGrant(
        { kv: deps.kv, tokenLedger: deps.tokenLedger },
        { ledger: grant, userId: user.id },
      );
    }

    const prevCount = Number.isInteger(giveaway.participantsCount) ? giveaway.participantsCount : 0;
    let count = prevCount + 1;
    if (deps.kv && typeof deps.kv.incr === 'function') {
      const next = await deps.kv.incr(countKey(giveawayId), 1);
      if (next === 1 && prevCount > 0 && typeof deps.kv.set === 'function') {
        count = prevCount + 1;
        await deps.kv.set(countKey(giveawayId), count);
      } else {
        count = next;
      }
    }
    if (typeof deps.updateGiveaway === 'function') {
      await deps.updateGiveaway(giveawayId, { participantsCount: count });
    }
    await notifyParticipant(user, giveaway, deps);
    if (typeof deps.enqueue === 'function') {
      await deps.enqueue('updateParticipantCount', { giveawayId });
      if (
        giveaway.endCondition === 'by_count' &&
        Number.isInteger(giveaway.targetCount) &&
        count >= giveaway.targetCount
      ) {
        await deps.enqueue('drawGiveaway', { giveawayId });
      }
    }
    return { joined: true, participantsCount: count, token: 1 };
  } finally {
    if (lockHeld && deps.cache && typeof deps.cache.delete === 'function') {
      await deps.cache.delete(lockKey);
    }
  }
}

export async function handleGetMyStatus(input, ctx, deps) {
  const giveawayId = Number(input.giveawayId);
  const user = await actorUser(ctx.initData && ctx.initData.user, deps);
  const participant = deps.getParticipant ? await deps.getParticipant(giveawayId, user.id) : null;
  const tokens = deps.kv && typeof deps.kv.get === 'function' ? Number(await deps.kv.get(KEYS.tokbalKey(user.id))) || 0 : 0;
  const bot = deps.botUsername || 'bot';
  const code = user.referralCode;
  return {
    joined: Boolean(participant),
    tokens,
    inviteLink: code ? `https://t.me/${bot}?start=ref_${code}` : '',
  };
}

export async function handleClaimDailyToken(input, ctx, deps) {
  const giveawayId = Number(input.giveawayId);
  const user = await actorUser(ctx.initData && ctx.initData.user, deps);
  const row = await deps.loadGiveaway(giveawayId);
  if (!row || row.status !== 'running') throw joinError(JOIN_CODES.GIVEAWAY_ENDED);
  if (typeof deps.getParticipant === 'function') {
    const joined = await deps.getParticipant(giveawayId, user.id);
    if (!joined) {
      const err = joinError(JOIN_CODES.NOT_ELIGIBLE);
      err.message = t(user.lang || 'en', 'errors.notEligible');
      throw err;
    }
  }
  if (row.dailyTokenOn === false) return { applied: false, reason: 'disabled' };
  const plan = grantDailyToken({
    userId: user.id,
    giveawayId,
    nowUnix: nowOf(deps),
    tzOffsetMin: user.tzOffsetMin ?? 0,
    existingClaim: null,
  });
  const applied = await applyGrant(
    { kv: deps.kv, tokenLedger: deps.tokenLedger },
    { claimKey: plan.key, claimTtl: plan.ttl, ledger: plan.ledger, userId: user.id },
  );
  return { applied: applied.applied === true, localDate: plan.localDate };
}
