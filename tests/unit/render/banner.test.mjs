// Unit tests for tgcloud/lib/render/banner.js (task 1.3; spec §7.1, §7.2;
// feature §3). Pure Node: no SDK imports.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { BANNER } from '../../../tgcloud/lib/config.js';
import {
  photoBlock,
  bannerBlock,
  headingBlock,
  sectionHeading,
  bannerPhotoBlock,
} from '../../../tgcloud/lib/render/banner.js';

test('photoBlock builds a RichBlockPhoto for a Telegram file_id', () => {
  assert.deepEqual(photoBlock('AgACAgQAAxUAAW'), {
    type: 'photo',
    photo: { file_id: 'AgACAgQAAxUAAW' },
  });
  assert.deepEqual(photoBlock('id', { caption: 'Giveaway Bot' }), {
    type: 'photo',
    photo: { file_id: 'id' },
    caption: 'Giveaway Bot',
  });
  assert.throws(() => photoBlock(''), TypeError);
  assert.throws(() => photoBlock(null), TypeError);
  assert.throws(() => photoBlock('id', { caption: '' }), TypeError);
});

test('bannerBlock omits the placeholder banner and renders once uploaded', () => {
  assert.equal(BANNER.PATH, 'startbanner.jpg');
  assert.equal(bannerBlock(), null);
  assert.deepEqual(bannerBlock('banner-file-id'), {
    type: 'photo',
    photo: { file_id: 'banner-file-id' },
  });
  assert.equal(bannerPhotoBlock(), null);
});

test('headingBlock builds localized section headings', () => {
  assert.deepEqual(headingBlock('Giveaways'), { type: 'heading', text: 'Giveaways', level: 1 });
  const withEmoji = headingBlock('Channel giveaways', { emoji: 'GIVEAWAYS', emojiFallback: '🎁' });
  assert.equal(withEmoji.type, 'heading');
  assert.equal(withEmoji.level, 1);
  assert.equal(withEmoji.text[0].type, 'custom_emoji');
  assert.equal(withEmoji.text[1].text, ' Channel giveaways');
  assert.deepEqual(headingBlock('Settings', { level: 6 }), {
    type: 'heading',
    text: 'Settings',
    level: 6,
  });
  assert.deepEqual(sectionHeading('Активные'), {
    type: 'heading',
    text: 'Активные',
    level: 2,
  });
  assert.throws(() => headingBlock(''), TypeError);
  assert.throws(() => headingBlock('X', { level: 0 }), RangeError);
  assert.throws(() => headingBlock('X', { level: 7 }), RangeError);
  assert.throws(() => headingBlock('X', { level: 1.5 }), RangeError);
});
