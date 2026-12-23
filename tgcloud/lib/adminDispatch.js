// Admin console session (session S7; spec §11). Injected deps; no sdk.

import { adminGate } from './security/guards.js';
import { KEYS, TTL } from './config.js';
import {
  audit,
  AUDIT_ACTIONS,
  ensureBootstrapSupers,
  isSuperAdminTgId,
  lastAuditPage,
  overviewCounters,
  resolveAdminRole,
  searchGiveaways,
} from './admin.js';
import { freshJobState, jobLockKey, jobStateKey } from './broadcast.js';
import { trackEnqueue } from './queues.js';
import {
  renderAdminAdmins,
  renderAdminAudit,
  renderAdminBroadcast,
  renderAdminDenied,
  renderAdminGiveaways,
  renderAdminHome,
  renderAdminOverview,
  renderAdminUsers,
} from './render/screens/admin.js';

const COMPOSE_KEY = (tgId) => KEYS.sentKey('admCompose', tgId);
const SEARCH_KEY = (tgId) => KEYS.sentKey('admSearch', tgId);
const DENY_KEY = (tgId) => KEYS.sentKey('admDeny', tgId);

async function clearKey(kv, key) {
  if (!kv) return;
  if (typeof kv.delete === 'function') {
    await kv.delete(key);
  } else if (typeof kv.set === 'function') {
    await kv.set(key, '', { ttl: 1 });
  }
}

export async function clearAdminTextState(tgId, deps) {
  if (!deps || !deps.kv || tgId == null) return;
  await clearKey(deps.kv, COMPOSE_KEY(tgId));
  await clearKey(deps.kv, SEARCH_KEY(tgId));
}

function nowOf(deps) {
  if (typeof deps.now === 'function') return deps.now();
  return Math.floor(Date.now() / 1000);
}

function superIds(deps) {
  return deps && Array.isArray(deps.superAdminTgIds) ? deps.superAdminTgIds : undefined;
}

async function loadRole(deps, tgId) {
  const ids = superIds(deps);
  if (isSuperAdminTgId(tgId, ids)) return 'super';
  if (typeof deps.getAdmin !== 'function') return resolveAdminRole(tgId, null, ids);
  const row = await deps.getAdmin(tgId);
  return resolveAdminRole(tgId, row && row.role, ids);
}

async function requireAction(user, action, deps) {
  const role = await loadRole(deps, user.tgId);
  if (!role || !adminGate(role, action)) {
    await audit(deps, user.tgId, AUDIT_ACTIONS.DENIED, { action });
    return { ok: false, role, screen: renderAdminDenied(user) };
  }
  return { ok: true, role };
}

async function requireAdmin(user, deps) {
  const role = await loadRole(deps, user.tgId);
  if (!role || !['super', 'operator', 'support'].includes(role)) {
    const key = DENY_KEY(user.tgId);
    let first = true;
    if (deps.kv && typeof deps.kv.add === 'function') {
      first = await deps.kv.add(key, 1, { ttl: 60 });
    }
    if (first !== false) {
      await audit(deps, user.tgId, AUDIT_ACTIONS.DENIED, { action: 'console' });
    }
    return { ok: false, screen: renderAdminDenied(user) };
  }
  return { ok: true, role };
}

async function jobsOf(deps) {
  if (typeof deps.listBroadcastJobs === 'function') return (await deps.listBroadcastJobs()) || [];
  return [];
}

async function screenFor(user, page, deps, extra = {}) {
  const role = extra.role || (await loadRole(deps, user.tgId));
  if (page === 'over') {
    const users = typeof deps.listUsers === 'function' ? await deps.listUsers() : [];
    const giveaways = typeof deps.listAllGiveaways === 'function' ? await deps.listAllGiveaways() : [];
    let queueDepth = extra.queueDepth || 0;
    if (!extra.queueDepth && deps.kv && typeof deps.kv.get === 'function') {
      queueDepth = Number(await deps.kv.get(KEYS.qKey('broadcastChunk'))) || 0;
    }
    const counters = extra.counters || overviewCounters({
      users,
      giveaways,
      participantsToday: extra.participantsToday || 0,
      queueDepth,
      nowUnix: nowOf(deps),
    });
    return renderAdminOverview(user, { counters });
  }
  if (page === 'bcast') {
    return renderAdminBroadcast(user, {
      jobs: await jobsOf(deps),
      preview: extra.preview,
      errorKey: extra.errorKey,
    });
  }
  if (page === 'gw') {
    const all = typeof deps.listAllGiveaways === 'function' ? await deps.listAllGiveaways() : [];
    return renderAdminGiveaways(user, { items: searchGiveaways(all, extra.query) });
  }
  if (page === 'users') {
    return renderAdminUsers(user, { user: extra.found || null });
  }
  if (page === 'adms') {
    const admins = typeof deps.listAdmins === 'function' ? await deps.listAdmins() : [];
    return renderAdminAdmins(user, { role, admins });
  }
  if (page === 'audit') {
    const gate = await requireAction(user, 'audit.read', deps);
    if (!gate.ok) return gate.screen;
    await audit(deps, user.tgId, AUDIT_ACTIONS.AUDIT_READ, {});
    const entries = typeof deps.listAudit === 'function' ? lastAuditPage(await deps.listAudit()) : [];
    return renderAdminAudit(user, { entries });
  }
  return renderAdminHome(user);
}

export async function openAdminConsole(user, deps) {
  await ensureBootstrapSupers(deps, superIds(deps));
  const gate = await requireAdmin(user, deps);
  if (!gate.ok) return gate;
  return { ok: true, role: gate.role, screen: renderAdminHome(user) };
}

export async function handleAdminCallback(user, parsed, deps) {
  const gate = await requireAdmin(user, deps);
  if (!gate.ok) return gate;
  const action = parsed.action;
  const id = parsed.id;
  const role = gate.role;

  if (action === 'home') {
    await clearAdminTextState(user.tgId, deps);
    return { ok: true, screen: renderAdminHome(user) };
  }
  if (action === 'open') {
    if (deps.kv) {
      if (id === 'bcast') {
        await clearKey(deps.kv, SEARCH_KEY(user.tgId));
        await deps.kv.set(COMPOSE_KEY(user.tgId), 'compose', { ttl: TTL.sentKey });
      } else if (id === 'gw' || id === 'users' || id === 'adms') {
        await clearKey(deps.kv, COMPOSE_KEY(user.tgId));
        await deps.kv.set(SEARCH_KEY(user.tgId), id, { ttl: TTL.sentKey });
      } else {
        await clearAdminTextState(user.tgId, deps);
      }
    }
    return { ok: true, screen: await screenFor(user, id, deps, { role }) };
  }

  if (action === 'send') {
    const allowed = await requireAction(user, 'broadcast.start', deps);
    if (!allowed.ok) return allowed;
    const composeKey = COMPOSE_KEY(user.tgId);
    const draft = deps.kv ? await deps.kv.get(composeKey, { consistent: true }) : null;
    const text = typeof draft === 'string' && draft !== 'compose' ? draft.trim() : '';
    if (!text) {
      return {
        ok: true,
        screen: await screenFor(user, 'bcast', deps, { role, errorKey: 'adm.broadcast.empty' }),
      };
    }
    await clearKey(deps.kv, composeKey);
    const jobId = typeof deps.newJobId === 'function' ? await deps.newJobId() : String(nowOf(deps));
    const state = freshJobState(text, nowOf(deps));
    await deps.kv.set(jobStateKey(jobId), state);
    if (typeof deps.enqueue === 'function') {
      await deps.enqueue('broadcastChunk', { jobId, text, cursor: 0 });
      await trackEnqueue(deps.kv, 'broadcastChunk');
    }
    await audit(deps, user.tgId, AUDIT_ACTIONS.BROADCAST, { jobId, text, target: 'started' });
    return { ok: true, screen: await screenFor(user, 'bcast', deps, { role }), jobId };
  }

  if (action === 'cancel') {
    const allowed = await requireAction(user, 'broadcast.cancel', deps);
    if (!allowed.ok) return allowed;
    const key = jobStateKey(id);
    const job = deps.kv ? await deps.kv.get(key, { consistent: true }) : null;
    if (job && !job.done) {
      await deps.kv.set(key, { ...job, cancelled: true });
      await clearKey(deps.kv, jobLockKey(id));
    }
    await audit(deps, user.tgId, AUDIT_ACTIONS.BROADCAST_CANCEL, { jobId: id });
    return { ok: true, screen: await screenFor(user, 'bcast', deps, { role }), cancelled: true };
  }

  if (action === 'fdraw') {
    const allowed = await requireAction(user, 'giveaway.forceDraw', deps);
    if (!allowed.ok) return allowed;
    const gid = Number(id);
    if (typeof deps.enqueue === 'function') {
      await deps.enqueue('drawGiveaway', { giveawayId: gid, manual: true });
    }
    await audit(deps, user.tgId, AUDIT_ACTIONS.FORCE_DRAW, { giveawayId: gid });
    return { ok: true, screen: await screenFor(user, 'gw', deps, { role }) };
  }

  if (action === 'fcncl') {
    const allowed = await requireAction(user, 'giveaway.forceCancel', deps);
    if (!allowed.ok) return allowed;
    const gid = Number(id);
    if (typeof deps.forceCancelGiveaway === 'function') {
      await deps.forceCancelGiveaway(gid);
    }
    await audit(deps, user.tgId, AUDIT_ACTIONS.FORCE_CANCEL, { giveawayId: gid });
    return { ok: true, screen: await screenFor(user, 'gw', deps, { role }) };
  }

  if (action === 'block' || action === 'unblk') {
    const act = action === 'block' ? 'user.block' : 'user.unblock';
    const allowed = await requireAction(user, act, deps);
    if (!allowed.ok) return allowed;
    const uid = Number(id);
    if (typeof deps.setUserBlocked === 'function') {
      await deps.setUserBlocked(uid, action === 'block');
    }
    await audit(
      deps,
      user.tgId,
      action === 'block' ? AUDIT_ACTIONS.USER_BLOCK : AUDIT_ACTIONS.USER_UNBLOCK,
      { userId: uid },
    );
    return { ok: true, screen: await screenFor(user, 'users', deps, { role }) };
  }

  if (action === 'rmadm') {
    const allowed = await requireAction(user, 'admins.remove', deps);
    if (!allowed.ok) return allowed;
    const tgId = Number(id);
    if (isSuperAdminTgId(tgId, superIds(deps))) {
      return { ok: true, screen: await screenFor(user, 'adms', deps, { role }) };
    }
    if (typeof deps.removeAdmin === 'function') await deps.removeAdmin(tgId);
    await audit(deps, user.tgId, AUDIT_ACTIONS.ADMIN_REMOVE, { tgId });
    return { ok: true, screen: await screenFor(user, 'adms', deps, { role }) };
  }

  return { ok: true, screen: renderAdminHome(user) };
}

export async function handleAdminText(user, message, deps) {
  if (!deps.kv) return { ok: false };
  const compose = await deps.kv.get(COMPOSE_KEY(user.tgId));
  const search = await deps.kv.get(SEARCH_KEY(user.tgId));
  const hasCompose = typeof compose === 'string' && compose.length > 0;
  const hasSearch = typeof search === 'string' && search.length > 0;
  if (!hasCompose && !hasSearch) return { ok: false };
  const gate = await requireAdmin(user, deps);
  if (!gate.ok) return gate;
  const text = message && typeof message.text === 'string' ? message.text.trim() : '';
  if (!text || text.startsWith('/')) return { ok: false };

  if (hasCompose) {
    const allowed = await requireAction(user, 'broadcast.start', deps);
    if (!allowed.ok) return allowed;
    await deps.kv.set(COMPOSE_KEY(user.tgId), text, { ttl: TTL.sentKey });
    return { ok: true, screen: await screenFor(user, 'bcast', deps, { role: gate.role, preview: text }) };
  }

  if (search === 'gw') {
    return { ok: true, screen: await screenFor(user, 'gw', deps, { role: gate.role, query: text }) };
  }
  if (search === 'users') {
    const tgId = Number(text);
    const found = typeof deps.findUserByTgId === 'function' ? await deps.findUserByTgId(tgId) : null;
    return { ok: true, screen: await screenFor(user, 'users', deps, { role: gate.role, found }) };
  }
  if (search === 'adms') {
    const allowed = await requireAction(user, 'admins.add', deps);
    if (!allowed.ok) return allowed;
    const parts = text.split(/\s+/);
    const tgId = Number(parts[0]);
    let role = parts[1] === 'support' ? 'support' : 'operator';
    if (isSuperAdminTgId(tgId, superIds(deps))) role = 'super';
    if (Number.isInteger(tgId) && typeof deps.addAdmin === 'function') {
      await deps.addAdmin({ tgId, role, addedBy: user.id });
      await audit(deps, user.tgId, AUDIT_ACTIONS.ADMIN_ADD, { tgId, role });
    }
    return { ok: true, screen: await screenFor(user, 'adms', deps, { role: gate.role }) };
  }
  return { ok: false };
}
