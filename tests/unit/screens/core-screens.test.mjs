// Catalog battery for S2 core screens (feature §3, §4.3–§4.7).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { URLS } from '../../../tgcloud/lib/config.js';
import { t } from '../../../tgcloud/lib/i18n/t.js';
import { validateScreen, listScreenIds } from '../../../tgcloud/lib/render/screens/catalog.js';
import { renderMainMenu } from '../../../tgcloud/lib/render/screens/mainMenu.js';
import { renderGiveawaysHub } from '../../../tgcloud/lib/render/screens/hub.js';
import { renderProfile } from '../../../tgcloud/lib/render/screens/profile.js';
import { renderStars } from '../../../tgcloud/lib/render/screens/stars.js';
import { renderStats } from '../../../tgcloud/lib/render/screens/stats.js';
import { renderReferrals } from '../../../tgcloud/lib/render/screens/referrals.js';
import { renderCommands } from '../../../tgcloud/lib/render/screens/commands.js';
import { renderLanguageSelector } from '../../../tgcloud/lib/render/screens/language.js';
import { renderComingSoon } from '../../../tgcloud/lib/render/screens/comingSoon.js';
import { SCREEN_LANGS, getScreen, listScreens } from '../../../tgcloud/lib/render/screens/catalog.js';

function labels(keyboard) {
  return (keyboard?.inline_keyboard ?? []).map((row) => row.map((b) => b.text));
}

function collectText(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((item) => collectText(item, out));
  else if (value && typeof value === 'object') {
    for (const child of Object.values(value)) collectText(child, out);
  }
  return out.join('\n');
}

describe('core screens catalog', () => {
  test('every S2 screen is registered and fixtures validate in en/fa/ru', () => {
    const ids = listScreenIds();
    for (const id of [
      'mainMenu',
      'giveawaysHub',
      'profile',
      'stars',
      'stats',
      'referrals',
      'commands',
      'language',
      'comingSoon',
    ]) {
      assert.ok(ids.includes(id), id);
    }
    for (const entry of listScreens()) {
      for (const fixture of entry.fixtures) {
        const screen = entry.render(fixture);
        assert.equal(validateScreen(screen), screen);
        assert.ok(SCREEN_LANGS.includes(fixture.lang));
        const blob = collectText(screen);
        if (fixture.lang !== 'en') {
          assert.equal(blob.includes('Main Menu') && fixture.lang === 'fa', false);
        }
      }
    }
    assert.equal(getScreen('mainMenu').id, 'mainMenu');
  });

  test('H-01 / F-01 main menu: banner + 7 rows, exclusions, web_app, links', () => {
    const screen = renderMainMenu({ lang: 'en', tgId: 1 }, { appId: 9201387978 });
    assert.equal(screen.blocks[0].type, 'photo');
    assert.match(screen.blocks[0].photo.file_id, /startbanner\.jpg$/);
    const rows = screen.replyMarkup.inline_keyboard;
    assert.ok(rows[0][0].icon_custom_emoji_id);
    assert.equal(rows.length, 7);
    assert.equal(rows[0].length, 1);
    assert.equal(rows[0][0].text, t('en', 'menu.createGame'));
    assert.deepEqual(rows[0][0].disabled, {});
    assert.equal(rows[1][0].callback_data, 'menu:giveaways');
    assert.equal(rows[2][0].web_app.url, 'https://app9201387978.tgcloud.ai/browse');
    assert.equal(rows[3].length, 2);
    assert.equal(rows[4][0].callback_data, 'menu:commands');
    assert.equal(rows[5][0].url, URLS.NEWS_CHANNEL_URL);
    assert.equal(rows[5][1].url, URLS.SUPPORT_GROUP_URL);
    assert.equal(rows[6][0].callback_data, 'menu:language');
    const all = collectText(screen);
    assert.equal(all.includes('Subscription'), false);
    assert.equal(all.includes('Top chats'), false);
  });

  test('hub has inside create/my giveaways and outside Menu red', () => {
    const screen = renderGiveawaysHub({ lang: 'en' });
    const blob = collectText(screen);
    assert.match(blob, /Channel giveaways/);
    assert.equal(screen.blocks[0].type, 'heading');
    assert.equal(screen.blocks[0].text[0].type, 'custom_emoji');
    assert.equal(screen.blocks[1].text, t('en', 'hub.description'));
    assert.equal(screen.blocks[2].type, 'blockquote');
    assert.equal(screen.blocks[2].text, t('en', 'hub.blockquote'));
    assert.match(t('en', 'hub.description'), /You set the prize and the conditions/);
    assert.match(t('en', 'hub.blockquote'), /posts in your channel/);
    assert.match(t('en', 'hub.blockquote'), /gives them a token/);
    assert.match(t('en', 'hub.blockquote'), /picks the winners at the set time/);
    const inside = screen.blocks.filter((b) => b.type === 'buttons');
    assert.equal(inside.length, 2);
    assert.equal(inside[0].rows[0][0].style, 'success');
    assert.equal(inside[0].rows[0][0].callback_data, 'gw:create');
    assert.equal(inside[1].rows[0][0].style, 'primary');
    assert.equal(inside[1].rows[0][0].callback_data, 'gw:mine');
    assert.equal(screen.replyMarkup.inline_keyboard[0][0].style, 'danger');
    assert.equal(screen.replyMarkup.inline_keyboard[0][0].callback_data, 'menu:main');
    assert.equal(blob.includes('My APIs'), false);
    assert.equal(JSON.stringify(screen).includes('My APIs'), false);
  });

  test('profile / stars / stats F-12 layout', () => {
    const profile = renderProfile({ lang: 'en', starsBalance: 0 });
    const blob = collectText(profile);
    assert.match(blob, /PROFILE/);
    assert.match(blob, /Stars: 0/);
    const keys = labels(profile.replyMarkup);
    assert.equal(keys[0].length, 2);
    assert.equal(keys[1][0], t('en', 'common.menu'));
    const stars = renderStars({ lang: 'en', starsBalance: 0 });
    assert.match(collectText(stars), /Balance: 0/);
    const stats = renderStats({ lang: 'en' }, { giveaways: 1, wins: 0, participants: 4 });
    assert.match(collectText(stats), /Giveaways: 1/);
  });

  test('language selector flags only (no icons) and Main menu label', () => {
    const en = renderLanguageSelector({ lang: 'en' });
    const ru = renderLanguageSelector({ lang: 'ru' });
    const fa = renderLanguageSelector({ lang: 'fa' });
    const enRow = en.replyMarkup.inline_keyboard[0];
    assert.equal(enRow.length, 3);
    assert.equal(enRow[0].text, '🇬🇧 ✅');
    assert.equal(enRow[1].text, '🇮🇷');
    assert.equal(enRow[2].text, '🇷🇺');
    assert.equal('icon_custom_emoji_id' in enRow[0], false);
    assert.equal('icon_custom_emoji_id' in enRow[1], false);
    assert.equal('icon_custom_emoji_id' in enRow[2], false);
    assert.equal(ru.replyMarkup.inline_keyboard[0][2].text, '🇷🇺 ✅');
    assert.equal(fa.replyMarkup.inline_keyboard[0][1].text, '🇮🇷 ✅');
    assert.equal(ru.replyMarkup.inline_keyboard[1][0].text, t('ru', 'lang.mainMenu'));
    assert.equal(fa.replyMarkup.inline_keyboard[1][0].text, t('fa', 'lang.mainMenu'));
  });

  test('commands lists the six commands; coming soon copy', () => {
    const screen = renderCommands({ lang: 'en' });
    const blob = collectText(screen);
    for (const cmd of ['/start', '/menu', '/giveaways', '/profile', '/language', '/help']) {
      assert.match(blob, new RegExp(cmd.replace('/', '\\/')));
    }
    const soon = renderComingSoon({ lang: 'en' }, { titleKey: 'menu.createGame' });
    assert.match(collectText(soon), /Coming soon/);
  });

  test('referrals shows link and count', () => {
    const screen = renderReferrals(
      { lang: 'en' },
      { invited: 3, link: 'https://t.me/bot?start=ref_xyz' },
    );
    assert.match(collectText(screen), /ref_xyz/);
    assert.match(collectText(screen), /Invited users: 3/);
  });
});
