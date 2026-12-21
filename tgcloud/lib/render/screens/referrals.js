// Referrals (feature §4.4).

import { t } from '../../i18n/t.js';
import { headingBlock } from '../banner.js';
import { outsideRows, pack } from '../buttons.js';
import { SCREEN_LANGS, registerScreen } from './catalog.js';
import { paragraph, screenInput, screenSpec } from './_blocks.js';

export function renderReferrals(first, second) {
  const { user, data } = screenInput(first, second);
  const lang = user.lang;
  const invited = Number.isInteger(data.invited) ? data.invited : 0;
  const link = typeof data.link === 'string' ? data.link : '';
  const blocks = [
    headingBlock(t(lang, 'referrals.title')),
    paragraph(t(lang, 'referrals.description')),
    paragraph(t(lang, 'referrals.yourLink', { link })),
    paragraph(t(lang, 'referrals.invited', { n: invited })),
    paragraph(t(lang, 'referrals.rewardNote')),
  ];
  const rows = [];
  if (link) {
    rows.push([{ label: t(lang, 'referrals.share'), url: link, emoji: 'FRIENDS' }]);
  }
  rows.push([
    { label: t(lang, 'common.menu'), callback: pack('menu', 'main'), color: 'red', emoji: 'MENU' },
  ]);
  return screenSpec('referrals', lang, blocks, outsideRows(rows), { invited, link });
}

registerScreen({
  id: 'referrals',
  render: renderReferrals,
  fixtures: SCREEN_LANGS.map((lang) => ({
    name: `default-${lang}`,
    lang,
    user: { lang, tgId: 1, referralCode: 'abc123' },
    data: { invited: 2, link: 'https://t.me/bot?start=ref_abc123' },
  })),
});
