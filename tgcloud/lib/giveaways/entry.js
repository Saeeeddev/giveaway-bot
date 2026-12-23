// tgcloud/lib/giveaways/entry.js — checkConditions decision core (session S1;
// spec §8.10, §20 D6/D13). Pure Node: live checks are injected. The SAME
// array feeds the bot conditions screen and the Mini App checklist.

import { KEYS } from '../config.js';
import { t } from '../i18n/t.js';
import { sha256Hex } from '../security/draw.js';
import { membershipMemoKey, membershipStatus } from '../channels/membership.js';

export const CONDITION_KEYS = Object.freeze({
  SUBSCRIPTION: 'subscription',
  CAPTCHA: 'captcha',
  PREMIUM: 'premium',
  ACCOUNT_LEVEL: 'account_level',
  CHANNEL_BOOSTS: 'channel_boosts',
  COUNTRIES: 'countries',
  ONE_DEVICE: 'one_device',
  FRIENDS_ONLY: 'friends_only',
});

/** Feature-file conditions order (subscriptions first, one-device last among filters). */
export const CONDITION_ORDER = Object.freeze([
  CONDITION_KEYS.SUBSCRIPTION,
  CONDITION_KEYS.CAPTCHA,
  CONDITION_KEYS.PREMIUM,
  CONDITION_KEYS.ACCOUNT_LEVEL,
  CONDITION_KEYS.CHANNEL_BOOSTS,
  CONDITION_KEYS.COUNTRIES,
  CONDITION_KEYS.ONE_DEVICE,
  CONDITION_KEYS.FRIENDS_ONLY,
]);

function asChannels(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((channel) => {
      if (channel && typeof channel === 'object') return channel;
      if (typeof channel === 'number' || typeof channel === 'string') return { id: channel };
      return null;
    })
    .filter(Boolean);
}

async function requiredChannelsFor(giveaway, checks) {
  if (checks && typeof checks.requiredChannels === 'function') {
    const resolved = await checks.requiredChannels(giveaway);
    if (Array.isArray(resolved)) return asChannels(resolved);
  } else if (checks && Array.isArray(checks.requiredChannels)) {
    return asChannels(checks.requiredChannels);
  }
  if (checks && typeof checks.listRequiredChannels === 'function') {
    const resolved = await checks.listRequiredChannels(
      giveaway && giveaway.id != null ? giveaway.id : giveaway,
    );
    if (Array.isArray(resolved)) return asChannels(resolved);
  }
  return asChannels(giveaway && giveaway.requiredChannels);
}

function accountLevelOf(user) {
  if (!user || typeof user !== 'object') return 0;
  return Number.isInteger(user.accountLevel) ? user.accountLevel : 0;
}

function countriesList(giveaway) {
  const raw = giveaway && giveaway.countries;
  if (!Array.isArray(raw)) return [];
  return raw.filter((code) => typeof code === 'string' && /^[A-Za-z]{2}$/.test(code));
}

/**
 * Advisory fingerprint (spec §8.10 / D13). Records; NEVER blocks a join.
 * `fp = sha256(platform + tgw_version)` hex.
 *
 * @param {{ platform?: string, tgwVersion?: string, version?: string }} init
 */
export function advisoryFingerprint(init = {}) {
  const platform = typeof init.platform === 'string' ? init.platform : '';
  const version =
    typeof init.tgwVersion === 'string'
      ? init.tgwVersion
      : typeof init.version === 'string'
        ? init.version
        : '';
  const fp = sha256Hex(`${platform}${version}`);
  return {
    fp,
    key: KEYS.devKey(init.userId ?? 0, fp),
    block: false,
  };
}

/** Always false — fingerprint is advisory only (D13). */
export function shouldBlockByFingerprint() {
  return false;
}

function row(key, met, detail, extra = {}) {
  return { key, met, detail, ...extra };
}

/**
 * Ordered `{ key, met, detail }[]` for one (giveaway, user). Injected
 * `checks` supply live membership / captcha / boosts / country hint and the
 * required channels (`requiredChannels`: array or async resolver), so raw
 * giveaway rows without an attached `requiredChannels` array still work.
 *
 * @param {object} giveaway
 * @param {object} user
 * @param {{
 *   membership?: Function,
 *   captcha?: Function,
 *   boosts?: Function,
 *   countryHint?: Function,
 *   requiredChannels?: Function|Array<object>,
 * }} [checks]
 */
export async function checkConditions(giveaway, user, checks = {}) {
  const out = [];
  const lang = (user && user.lang) || 'en';
  const channels = await requiredChannelsFor(giveaway, checks);

  for (const channel of channels) {
    const channelId = channel.id ?? channel.channelId ?? channel.tgChatId;
    const title = channel.title ?? channel.username ?? String(channelId);
    let met = false;
    let detail = t(lang, 'conditions.subscription', { channel: title });
    let unverifiable = false;
    if (typeof checks.membership === 'function') {
      const live = await checks.membership(channel, user);
      if (live && live.unverifiable) {
        unverifiable = true;
        met = false;
        detail = t(lang, 'conditions.subscriptionUnverifiable', { channel: title });
      } else if (live && typeof live.met === 'boolean') {
        met = live.met;
      } else {
        const decided = membershipStatus(live);
        met = decided.met;
        unverifiable = decided.reason === 'unverifiable';
      }
    }
    out.push(
      row(CONDITION_KEYS.SUBSCRIPTION, met, detail, {
        channelId,
        memoKey: membershipMemoKey(user && user.id, channelId),
        unverifiable,
      }),
    );
  }

  if (giveaway && giveaway.captchaOn) {
    let met = false;
    let detail = t(lang, 'conditions.captcha');
    if (typeof checks.captcha === 'function') {
      const live = await checks.captcha(giveaway, user);
      if (live && typeof live.met === 'boolean') met = live.met;
      if (live && typeof live.detail === 'string') detail = live.detail;
    } else if (user && user.tasks && user.tasks.captcha === 'done') {
      met = true;
    }
    out.push(row(CONDITION_KEYS.CAPTCHA, met, detail));
  }

  if (giveaway && giveaway.premiumOnly) {
    const met = Boolean(user && user.isPremium);
    out.push(row(CONDITION_KEYS.PREMIUM, met, t(lang, 'conditions.premium')));
  }

  const minLevel = giveaway && Number.isInteger(giveaway.minAccountLevel) ? giveaway.minAccountLevel : 0;
  if (minLevel > 0) {
    const current = accountLevelOf(user);
    const met = current >= minLevel;
    out.push(
      row(
        CONDITION_KEYS.ACCOUNT_LEVEL,
        met,
        t(lang, 'conditions.accountLevel', { level: minLevel, current }),
      ),
    );
  }

  const boostsRequired =
    giveaway && Number.isInteger(giveaway.channelBoosts) ? giveaway.channelBoosts : 0;
  if (boostsRequired > 0) {
    let have = 0;
    if (typeof checks.boosts === 'function') {
      const live = await checks.boosts(giveaway, user);
      have = live && Number.isInteger(live.count) ? live.count : 0;
    }
    const met = have >= boostsRequired;
    out.push(
      row(
        CONDITION_KEYS.CHANNEL_BOOSTS,
        met,
        t(lang, 'conditions.channelBoostsDetail', { required: boostsRequired, have }),
        { required: boostsRequired, have },
      ),
    );
  }

  const allow = countriesList(giveaway);
  if (allow.length > 0) {
    let hint = null;
    if (typeof checks.countryHint === 'function') {
      hint = await checks.countryHint(user);
    } else if (user && typeof user.country === 'string') {
      hint = user.country;
    }
    const normalized = typeof hint === 'string' ? hint.toUpperCase() : null;
    const determinable = typeof normalized === 'string' && /^[A-Z]{2}$/.test(normalized);
    let met = false;
    const allowed = allow.join(', ');
    let detail;
    if (!determinable) {
      // Heuristic: undeterminable + non-empty allowlist → NOT met (spec §8.10 / D7).
      met = false;
      detail = t(lang, 'conditions.countriesUnknown', { countries: allowed });
    } else {
      met = allow.map((c) => c.toUpperCase()).includes(normalized);
      detail = t(lang, 'conditions.countriesAllowed', { countries: allowed });
    }
    out.push(row(CONDITION_KEYS.COUNTRIES, met, detail, { hint: normalized }));
  }

  // Informational: always met. Never a live check (D13).
  out.push(
    row(
      CONDITION_KEYS.ONE_DEVICE,
      true,
      t(lang, 'conditions.oneDeviceNote'),
    ),
  );

  if (giveaway && giveaway.friendsOnlyOn) {
    const met = user != null && user.referredBy != null;
    out.push(
      row(
        CONDITION_KEYS.FRIENDS_ONLY,
        met,
        t(lang, 'conditions.friendsOnly'),
      ),
    );
  }

  return out;
}

/**
 * True when every row that is a real gate is met. one_device is always met.
 * @param {Array<{ met: boolean }>} rows
 */
export function allConditionsMet(rows) {
  return Array.isArray(rows) && rows.every((row) => row && row.met === true);
}
