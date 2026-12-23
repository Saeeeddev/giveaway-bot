// Admin console screens (session S7; spec §11.2). Six registered screens.

import { formatDate, t } from '../../i18n/t.js';
import { toUnixSeconds } from '../../time/tz.js';
import { headingBlock } from '../banner.js';
import { insideRows, outsideRows, pack } from '../buttons.js';
import { keyValueTable } from '../table.js';
import { SCREEN_LANGS, registerScreen } from './catalog.js';
import { paragraph, screenInput, screenSpec } from './_blocks.js';

function fixtureUser(lang) {
  return { lang, tgId: 7, role: 'super' };
}

function fixtures(name, data = {}) {
  return SCREEN_LANGS.map((lang) => ({
    name: `${name}-${lang}`,
    lang,
    user: fixtureUser(lang),
    data,
  }));
}

function nav(lang, extra = []) {
  return outsideRows([
    ...extra,
    [{ label: t(lang, 'common.back'), callback: pack('adm', 'home') }],
  ]);
}

function menuButtons(lang) {
  return insideRows([
    [
      { label: t(lang, 'adm.menu.overview'), callback: pack('adm', 'open', 'over') },
      { label: t(lang, 'adm.menu.broadcast'), callback: pack('adm', 'open', 'bcast') },
    ],
    [
      { label: t(lang, 'adm.menu.giveaways'), callback: pack('adm', 'open', 'gw') },
      { label: t(lang, 'adm.menu.users'), callback: pack('adm', 'open', 'users') },
    ],
    [
      { label: t(lang, 'adm.menu.admins'), callback: pack('adm', 'open', 'adms') },
      { label: t(lang, 'adm.menu.audit'), callback: pack('adm', 'open', 'audit') },
    ],
  ]);
}

export function renderAdminHome(first, second) {
  const { user } = screenInput(first, second);
  const lang = user.lang;
  return screenSpec(
    'adminHome',
    lang,
    [headingBlock(t(lang, 'adm.title')), menuButtons(lang)],
    outsideRows([[{ label: t(lang, 'common.menu'), callback: pack('menu', 'main') }]]),
  );
}

export function renderAdminDenied(first, second) {
  const { user } = screenInput(first, second);
  const lang = user.lang;
  return screenSpec(
    'adminDenied',
    lang,
    [paragraph(t(lang, 'adm.denied'))],
    outsideRows([[{ label: t(lang, 'common.menu'), callback: pack('menu', 'main') }]]),
  );
}

export function renderAdminOverview(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const c = data.counters || { mau: 0, activeGiveaways: 0, participantsToday: 0, queueDepth: 0 };
  const blocks = [
    headingBlock(t(lang, 'adm.overview.title')),
    paragraph(t(lang, 'adm.overview.mau', { n: c.mau })),
    paragraph(t(lang, 'adm.overview.activeGiveaways', { n: c.activeGiveaways })),
    paragraph(t(lang, 'adm.overview.participantsToday', { n: c.participantsToday })),
    paragraph(t(lang, 'adm.overview.queueDepth', { n: c.queueDepth })),
  ];
  return screenSpec('adminOverview', lang, blocks, nav(lang));
}

export function renderAdminBroadcast(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const jobs = Array.isArray(data.jobs) ? data.jobs : [];
  const blocks = [headingBlock(t(lang, 'adm.broadcast.title')), paragraph(t(lang, 'adm.broadcast.compose'))];
  if (data.errorKey) {
    blocks.push(paragraph(t(lang, data.errorKey)));
  }
  if (data.preview) {
    blocks.push(paragraph(t(lang, 'adm.broadcast.preview')));
    blocks.push(paragraph(String(data.preview)));
    blocks.push(
      insideRows([
        [{ label: t(lang, 'adm.broadcast.send'), callback: pack('adm', 'send', 'go'), color: 'green' }],
      ]),
    );
  }
  if (jobs.length === 0) {
    blocks.push(paragraph(t(lang, 'adm.broadcast.none')));
  } else {
    blocks.push(paragraph(t(lang, 'adm.broadcast.jobs')));
    for (const job of jobs.slice(0, 5)) {
      blocks.push(
        paragraph(
          `${job.id} · ${t(lang, 'adm.broadcast.sent', { sent: job.sent || 0 })} · ${t(lang, 'adm.broadcast.failed', { failed: job.failed || 0 })}`,
        ),
      );
      blocks.push(
        insideRows([
          [{ label: t(lang, 'adm.broadcast.cancel'), callback: pack('adm', 'cancel', job.id), color: 'red' }],
        ]),
      );
    }
  }
  return screenSpec('adminBroadcast', lang, blocks, nav(lang));
}

export function renderAdminGiveaways(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const rows = Array.isArray(data.items) ? data.items : [];
  const blocks = [
    headingBlock(t(lang, 'adm.giveaways.title')),
    paragraph(t(lang, 'adm.giveaways.searchPrompt')),
  ];
  if (rows.length === 0) {
    blocks.push(paragraph(t(lang, 'adm.giveaways.notFound')));
  } else {
    for (const row of rows.slice(0, 5)) {
      blocks.push(paragraph(`#${row.id} · ${row.status || ''}`));
      blocks.push(
        insideRows([
          [
            { label: t(lang, 'adm.giveaways.forceDraw'), callback: pack('adm', 'fdraw', row.id) },
            { label: t(lang, 'adm.giveaways.forceCancel'), callback: pack('adm', 'fcncl', row.id), color: 'red' },
          ],
        ]),
      );
    }
  }
  return screenSpec('adminGiveaways', lang, blocks, nav(lang));
}

export function renderAdminUsers(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const found = data.user || null;
  const blocks = [headingBlock(t(lang, 'adm.users.title')), paragraph(t(lang, 'adm.users.searchPrompt'))];
  if (!found) {
    blocks.push(paragraph(t(lang, 'adm.users.notFound')));
  } else {
    blocks.push(
      keyValueTable(
        [
          [t(lang, 'adm.users.tokens'), String(found.tokens ?? 0)],
          [t(lang, 'adm.users.wins'), String(found.wins ?? 0)],
          [t(lang, 'adm.users.participations'), String(found.participations ?? 0)],
        ],
        { header: [t(lang, 'adm.users.title'), t(lang, 'review.value')] },
      ),
    );
    blocks.push(
      insideRows([
        [
          { label: t(lang, 'adm.users.block'), callback: pack('adm', 'block', found.id), color: 'red' },
          { label: t(lang, 'adm.users.unblock'), callback: pack('adm', 'unblk', found.id) },
        ],
      ]),
    );
  }
  return screenSpec('adminUsers', lang, blocks, nav(lang));
}

export function renderAdminAdmins(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const role = data.role || user.role;
  const blocks = [headingBlock(t(lang, 'adm.admins.title'))];
  if (role !== 'super') {
    blocks.push(paragraph(t(lang, 'adm.admins.superOnly')));
    return screenSpec('adminAdmins', lang, blocks, nav(lang));
  }
  blocks.push(paragraph(t(lang, 'adm.admins.prompt')));
  const list = Array.isArray(data.admins) ? data.admins : [];
  for (const row of list.slice(0, 8)) {
    const roleKey =
      row.role === 'super'
        ? 'adm.admins.roleSuper'
        : row.role === 'support'
          ? 'adm.admins.roleSupport'
          : 'adm.admins.roleOperator';
    blocks.push(paragraph(`${row.tgId} · ${t(lang, roleKey)}`));
    blocks.push(
      insideRows([
        [{ label: t(lang, 'adm.admins.remove'), callback: pack('adm', 'rmadm', row.tgId), color: 'red' }],
      ]),
    );
  }
  return screenSpec('adminAdmins', lang, blocks, nav(lang));
}

export function renderAdminAudit(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const rows = Array.isArray(data.entries) ? data.entries : [];
  const blocks = [headingBlock(t(lang, 'adm.audit.title'))];
  if (rows.length === 0) {
    blocks.push(paragraph(t(lang, 'adm.audit.empty')));
  } else {
    for (const row of rows.slice(0, 50)) {
      const ts = toUnixSeconds(row.createdAt);
      const time = ts !== null ? formatDate(ts, user.tzOffsetMin ?? 0, lang) : String(row.createdAt ?? '');
      blocks.push(
        paragraph(
          t(lang, 'adm.audit.entry', {
            admin: row.adminTgId,
            action: row.action,
            time,
          }),
        ),
      );
    }
  }
  return screenSpec('adminAudit', lang, blocks, nav(lang));
}

registerScreen({ id: 'adminHome', render: renderAdminHome, fixtures: fixtures('home') });
registerScreen({ id: 'adminDenied', render: renderAdminDenied, fixtures: fixtures('denied') });
registerScreen({
  id: 'adminOverview',
  render: renderAdminOverview,
  fixtures: fixtures('overview', { counters: { mau: 10, activeGiveaways: 2, participantsToday: 4, queueDepth: 1 } }),
});
registerScreen({
  id: 'adminBroadcast',
  render: renderAdminBroadcast,
  fixtures: fixtures('broadcast', { jobs: [{ id: 'j1', sent: 2, failed: 0 }] }),
});
registerScreen({
  id: 'adminGiveaways',
  render: renderAdminGiveaways,
  fixtures: fixtures('giveaways', { items: [{ id: 9, status: 'running' }] }),
});
registerScreen({
  id: 'adminUsers',
  render: renderAdminUsers,
  fixtures: fixtures('users', { user: { id: 3, tokens: 1, wins: 0, participations: 2 } }),
});
registerScreen({
  id: 'adminAdmins',
  render: renderAdminAdmins,
  fixtures: fixtures('admins', { role: 'super', admins: [{ tgId: 7, role: 'super' }] }),
});
registerScreen({
  id: 'adminAudit',
  render: renderAdminAudit,
  fixtures: fixtures('audit', { entries: [{ adminTgId: 7, action: 'broadcast_sent', createdAt: 1 }] }),
});
