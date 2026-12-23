// Admin audit writer + health planner (session S7; spec §11.4, §17). Pure: no sdk.

import { SUPER_ADMIN_TG_IDS, isSuperAdminTgId } from './config.js';
import { WIZARD_TTL_SEC } from './fsm/wizard.js';
import { t } from './i18n/t.js';
import { reconciliationPredicate, sumLedger } from './wallet/ledger.js';

export { SUPER_ADMIN_TG_IDS, isSuperAdminTgId };

/**
 * Effective admin role: bootstrap ids are always `super`. A DB `super` row
 * for anyone else is treated as `operator` so only the allowlist holds
 * super-user power. Operator/support rows still work for extra staff.
 * @param {string|number} tgId
 * @param {string|null|undefined} dbRole
 * @param {readonly number[]} [ids]
 * @returns {'super'|'operator'|'support'|null}
 */
export function resolveAdminRole(tgId, dbRole, ids = SUPER_ADMIN_TG_IDS) {
  if (isSuperAdminTgId(tgId, ids)) return 'super';
  if (dbRole === 'operator' || dbRole === 'support') return dbRole;
  if (dbRole === 'super') return 'operator';
  return null;
}

/**
 * Insert missing bootstrap supers into the admins table (idempotent).
 * @param {{ getAdmin?: Function, addAdmin?: Function, updateAdminRole?: Function }} deps
 * @param {readonly number[]} [ids]
 */
export async function ensureBootstrapSupers(deps, ids = SUPER_ADMIN_TG_IDS) {
  if (!deps || typeof deps.addAdmin !== 'function') return;
  const list = Array.isArray(ids) ? ids : SUPER_ADMIN_TG_IDS;
  for (const tgId of list) {
    const existing = typeof deps.getAdmin === 'function' ? await deps.getAdmin(tgId) : null;
    if (existing && existing.role === 'super') continue;
    if (existing && typeof deps.updateAdminRole === 'function') {
      await deps.updateAdminRole(tgId, 'super');
      continue;
    }
    try {
      await deps.addAdmin({ tgId, role: 'super', addedBy: 0 });
    } catch {
      // unique already present
    }
  }
}

export const STUCK_VERIFYING_SEC = 2 * 60 * 60;
export const AUDIT_PAGE = 50;
export const MAU_WINDOW_SEC = 30 * 24 * 60 * 60;

export const AUDIT_ACTIONS = Object.freeze({
  DENIED: 'admin_denied',
  BROADCAST: 'broadcast_sent',
  BROADCAST_CANCEL: 'broadcast_cancel',
  FORCE_CANCEL: 'giveaway_cancel',
  FORCE_DRAW: 'giveaway_draw',
  USER_BLOCK: 'user_block',
  USER_UNBLOCK: 'user_unblock',
  ADMIN_ADD: 'admins_add',
  ADMIN_REMOVE: 'admins_remove',
  AUDIT_READ: 'audit_read',
});

/**
 * Append-only audit row. Never update/delete. Failures must not throw.
 */
export async function audit(deps, adminTgId, action, payload) {
  try {
    if (!deps || typeof deps.insertAudit !== 'function') return false;
    await deps.insertAudit({
      adminTgId,
      action,
      payload: payload && typeof payload === 'object' ? payload : {},
    });
    return true;
  } catch (error) {
    if (typeof console !== 'undefined' && console.error) {
      console.error('admin audit failed', error && error.message);
    }
    return false;
  }
}

export function overviewCounters({
  users = [],
  giveaways = [],
  participantsToday = 0,
  queueDepth = 0,
  nowUnix,
} = {}) {
  const since = nowUnix - MAU_WINDOW_SEC;
  const mau = users.filter((user) => Number.isInteger(user.lastSeen) && user.lastSeen >= since).length;
  const active = giveaways.filter((row) =>
    row && (row.status === 'running' || row.status === 'scheduled' || row.status === 'verifying'),
  ).length;
  return {
    mau,
    activeGiveaways: active,
    participantsToday: Number.isInteger(participantsToday) ? participantsToday : 0,
    queueDepth: Number.isInteger(queueDepth) ? queueDepth : 0,
  };
}

export function searchGiveaways(rows, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return rows.slice(0, 10);
  return (rows || [])
    .filter((row) => {
      const id = String(row.id ?? '');
      const owner = String(row.ownerId ?? '');
      const channel = String(
        (row.channel && (row.channel.username || row.channel.title || row.channel.id)) || row.channel || '',
      ).toLowerCase();
      return id === q || owner === q || channel.includes(q);
    })
    .slice(0, 10);
}

export function lastAuditPage(rows, limit = AUDIT_PAGE) {
  const list = Array.isArray(rows) ? rows.slice() : [];
  list.sort((a, b) => (b.id || b.createdAt || 0) - (a.id || a.createdAt || 0));
  return list.slice(0, limit);
}

/**
 * Daily health plan (spec §17): ledger drift, stuck verifying >2 h, stale drafts.
 */
export function planHealth({
  users = [],
  ledger = [],
  kvBalances = {},
  giveaways = [],
  drafts = [],
  nowUnix,
} = {}) {
  const byUser = new Map();
  for (const row of ledger) {
    const list = byUser.get(row.userId) || [];
    list.push(row);
    byUser.set(row.userId, list);
  }
  const drifts = [];
  for (const user of users) {
    const sum = sumLedger(byUser.get(user.id) || []);
    const kvBal = Number.isInteger(kvBalances[user.id]) ? kvBalances[user.id] : 0;
    const pred = reconciliationPredicate(kvBal, sum);
    if (!pred.reconciled) {
      drifts.push({ userId: user.id, drift: pred.drift, kv: kvBal, ledger: sum });
    }
  }
  const stuck = (giveaways || []).filter((row) => {
    if (!row || row.status !== 'verifying') return false;
    const at = Number.isInteger(row.drawRetryAt) ? row.drawRetryAt : 0;
    return nowUnix - at >= STUCK_VERIFYING_SEC;
  });
  const staleDrafts = (drafts || []).filter((row) => {
    const updated = row.updatedAt;
    return Number.isInteger(updated) && nowUnix - updated > WIZARD_TTL_SEC;
  });
  return {
    drifts,
    stuckVerifying: stuck.map((row) => row.id),
    staleDrafts: staleDrafts.map((row) => row.id ?? row.userId),
    alert: drifts.length > 0 || stuck.length > 0,
  };
}

/**
 * Localized daily health alert for super-admins.
 */
export function healthAlertText(lang, plan) {
  const safe = plan && typeof plan === 'object' ? plan : {};
  return t(lang || 'en', 'admin.healthAlert', {
    drift: Array.isArray(safe.drifts) ? safe.drifts.length : 0,
    stuck: Array.isArray(safe.stuckVerifying) ? safe.stuckVerifying.length : 0,
    drafts: Array.isArray(safe.staleDrafts) ? safe.staleDrafts.length : 0,
  });
}
