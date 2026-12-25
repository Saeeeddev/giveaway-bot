// Unit tests for tgcloud/lib/telegram/send.js (task 1.3; spec §7.1 R1/R2,
// §15.1, L18). Pure Node: the api client is dependency-injected, no SDK import.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  SEND_ACTIONS,
  KEYBOARD_ONLY_TEXT,
  classifyApiError,
  buildRichMessageParams,
  toInputRichBlocks,
  photoOnlyMedia,
  withoutPhotoBlocks,
  extractPhotoFileId,
  createSendLayer,
  send,
  edit,
} from '../../../tgcloud/lib/telegram/send.js';
import { insideButtonRow, outsideButtonRow, pack } from '../../../tgcloud/lib/render/buttons.js';
import { table } from '../../../tgcloud/lib/render/table.js';

function screen() {
  return {
    blocks: [
      table([['Winners', 10]], { header: ['Setting', 'Value'] }),
      insideButtonRow([
        { label: 'My giveaways', callback: pack('menu', 'mygiveaways'), color: 'blue' },
      ]),
    ],
    replyMarkup: outsideButtonRow([
      { label: 'Menu', callback: pack('menu', 'main'), color: 'red' },
    ]),
    meta: { screen: 'fixture' },
  };
}

test('classifyApiError maps the spec §15.1 cases', () => {
  const retry = classifyApiError({
    code: 429,
    description: 'Too Many Requests: retry after 7',
    parameters: { retry_after: 7 },
  });
  assert.equal(retry.action, SEND_ACTIONS.RETRY);
  assert.equal(retry.retryAfter, 7);

  const retryDefault = classifyApiError({ code: 429, parameters: {} });
  assert.equal(retryDefault.retryAfter, 1);
  assert.equal(classifyApiError({ code: 429, parameters: { retry_after: -2 } }).retryAfter, 1);

  assert.equal(classifyApiError({ code: 403, description: 'Forbidden' }).action, 'blocked');
  assert.equal(
    classifyApiError({ code: 400, description: 'Bad Request: message is not modified' }).action,
    'ignore',
  );
  assert.equal(
    classifyApiError({ code: 400, description: 'Bad Request: message to edit not found' }).action,
    'fresh',
  );
  assert.equal(
    classifyApiError({
      code: 400,
      description: 'Bad Request: there is no text in the message to edit',
    }).action,
    'fresh',
  );
  assert.equal(
    classifyApiError({ code: 400, description: "Bad Request: message can't be edited" }).action,
    'fresh',
  );
  assert.equal(
    classifyApiError({ code: 400, description: 'Bad Request: chat not found' }).action,
    'rethrow',
  );
  assert.equal(classifyApiError(null).action, 'rethrow');
  assert.equal(classifyApiError(new Error('boom')).action, 'rethrow');
});

test('buildRichMessageParams turns a screen into sendRichMessage params', () => {
  const s = screen();
  const params = buildRichMessageParams(s, { chatId: 42 });
  assert.equal(params.chat_id, 42);
  assert.deepEqual(params.rich_message, { blocks: toInputRichBlocks(s.blocks) });
  assert.equal(params.rich_message.blocks[0].cells !== undefined, true);
  assert.equal(params.rich_message.blocks[1].buttons !== undefined, true);
  assert.deepEqual(params.reply_markup, s.replyMarkup);
  assert.equal('message_id' in params, false);

  const edited = buildRichMessageParams(s, { chatId: '42', messageId: 9 });
  assert.equal(edited.message_id, 9);
});

test('buildRichMessageParams can override or omit the outside keyboard', () => {
  const s = screen();
  const custom = { inline_keyboard: [[{ text: 'X', callback_data: 'menu:main' }]] };
  assert.deepEqual(buildRichMessageParams(s, { chatId: 1, replyMarkup: custom }).reply_markup, custom);
  assert.equal('reply_markup' in buildRichMessageParams(s, { chatId: 1, replyMarkup: null }), false);
  assert.throws(() => buildRichMessageParams(s, {}), TypeError);
  assert.throws(() => buildRichMessageParams(s, { chatId: '' }), TypeError);
  assert.throws(() => buildRichMessageParams(s, { chatId: 1, messageId: {} }), TypeError);
  assert.throws(() => buildRichMessageParams({ blocks: [] }, { chatId: 1 }), TypeError);
});

test('createSendLayer sends and edits through the injected client', async () => {
  const calls = [];
  const api = {
    async sendRichMessage(params) {
      calls.push(['send', params]);
      return { message_id: 11 };
    },
    async editMessageText(params) {
      calls.push(['edit', params]);
      return true;
    },
    async editMessageReplyMarkup(params) {
      calls.push(['markup', params]);
      return true;
    },
  };
  const layer = createSendLayer(api);
  const s = screen();

  assert.deepEqual(await layer.send(5, s), { ok: true, result: { message_id: 11 } });
  assert.equal(calls[0][0], 'send');
  assert.equal(calls[0][1].chat_id, 5);

  assert.deepEqual(await layer.edit(5, 11, s), { ok: true, result: true });
  assert.equal(calls[1][0], 'edit');
  assert.equal(calls[1][1].message_id, 11);

  const markup = outsideButtonRow([{ label: 'Menu', callback: 'menu:main' }]);
  assert.deepEqual(await layer.editReplyMarkup(5, 11, markup), { ok: true, result: true });
  assert.equal(calls[2][0], 'markup');
});

test('send layer swallows "message is not modified" and signals fresh renders', async () => {
  const api = {
    async editMessageText() {
      throw { code: 400, description: 'Bad Request: message is not modified' };
    },
  };
  const layer = createSendLayer(api);
  const ignored = await layer.edit(1, 2, screen());
  assert.equal(ignored.ok, true);
  assert.equal(ignored.ignored, true);

  const freshApi = {
    async editMessageText() {
      throw { code: 400, description: 'Bad Request: message to edit not found' };
    },
  };
  const fresh = await createSendLayer(freshApi).edit(1, 2, screen());
  assert.equal(fresh.ok, false);
  assert.equal(fresh.action, 'fresh');
});

test('send layer surfaces 429 retry_after and 403 blocked with the hook', async () => {
  const api = {
    async sendRichMessage() {
      throw { code: 429, description: 'Too Many Requests', parameters: { retry_after: 4 } };
    },
  };
  const limited = await createSendLayer(api).send(1, screen());
  assert.equal(limited.ok, false);
  assert.equal(limited.action, 'retry');
  assert.equal(limited.retryAfter, 4);

  const blockedErrors = [];
  const blockedApi = {
    async sendRichMessage() {
      throw { code: 403, description: 'Forbidden: bot was blocked by the user' };
    },
  };
  const blocked = await createSendLayer(blockedApi, {
    onBlocked: (error) => blockedErrors.push(error.description),
  }).send(1, screen());
  assert.equal(blocked.action, 'blocked');
  assert.deepEqual(blockedErrors, ['Forbidden: bot was blocked by the user']);
});

test('send layer rethrows unexpected failures', async () => {
  const api = {
    async sendRichMessage() {
      throw { code: 500, description: 'Internal Server Error' };
    },
  };
  await assert.rejects(() => createSendLayer(api).send(1, screen()), (error) => error.code === 500);
});

test('send layer rejects a bad client and missing methods', async () => {
  assert.throws(() => createSendLayer(null), TypeError);
  await assert.rejects(() => createSendLayer({}).send(1, screen()), TypeError);
  await assert.rejects(
    () => createSendLayer({}).editReplyMarkup(1, 2, { inline_keyboard: [] }),
    TypeError,
  );
  assert.throws(() => createSendLayer({}).editReplyMarkup(1, 2, null), TypeError);
  assert.throws(
    () => createSendLayer({}).editReplyMarkup(1, {}, { inline_keyboard: [] }),
    TypeError,
  );
});

test('photo-only Main Menu uses sendPhoto so Telegram overlays the post time', async () => {
  const calls = [];
  const photos = [];
  const api = {
    async sendPhoto(params) {
      calls.push(params);
      return {
        message_id: 3,
        photo: [{ file_id: 'AgAC-small' }, { file_id: 'AgAC-banner' }],
      };
    },
    async sendRichMessage() {
      throw new Error('must not send rich for photo-only');
    },
  };
  const banner = {
    blocks: [{ type: 'photo', photo: { file_id: 'https://app1.tgcloud.ai/startbanner.jpg' } }],
    replyMarkup: outsideButtonRow([{ label: 'Giveaways', callback: pack('menu', 'giveaways') }]),
    meta: { screen: 'mainMenu', lang: 'en' },
  };
  assert.equal(photoOnlyMedia(banner), 'https://app1.tgcloud.ai/startbanner.jpg');
  assert.equal(photoOnlyMedia(screen()), null);
  assert.equal(extractPhotoFileId({ photo: [{ file_id: 'a' }, { file_id: 'b' }] }), 'b');

  const sent = await createSendLayer(api, {
    onSentPhoto: (id) => photos.push(id),
  }).send(9, banner);
  assert.equal(sent.via, 'sendPhoto');
  assert.equal(calls[0].photo, 'https://app1.tgcloud.ai/startbanner.jpg');
  assert.equal(calls[0].chat_id, 9);
  assert.equal(calls[0].reply_markup.inline_keyboard[0][0].callback_data, 'menu:giveaways');
  assert.equal('caption' in calls[0], false);
  assert.deepEqual(photos, ['AgAC-banner']);
});

test('photo-only send never falls back to errors.generic; edit of banner is always fresh', async () => {
  const texts = [];
  const banner = {
    blocks: [{ type: 'photo', photo: { file_id: 'https://app1.tgcloud.ai/startbanner.jpg' } }],
    replyMarkup: outsideButtonRow([{ label: 'Giveaways', callback: pack('menu', 'giveaways') }]),
    meta: { screen: 'mainMenu', lang: 'en' },
  };
  assert.equal(withoutPhotoBlocks(banner).blocks[0].text, KEYBOARD_ONLY_TEXT);

  const api = {
    async sendPhoto() {
      throw { code: 400, description: 'Bad Request: failed to get HTTP URL content' };
    },
    async sendRichMessage() {
      throw { code: 400, description: 'Bad Request: message text is empty' };
    },
    async sendMessage(params) {
      texts.push(params);
      return { message_id: 4 };
    },
  };
  const sent = await createSendLayer(api).send(9, banner);
  assert.equal(sent.fallback, 'sendMessage');
  assert.equal(texts[0].text, KEYBOARD_ONLY_TEXT);
  assert.equal(texts[0].text.includes('Something went wrong'), false);
  assert.equal(texts[0].reply_markup.inline_keyboard[0][0].callback_data, 'menu:giveaways');

  const fresh = await createSendLayer({
    async editMessageText() {
      throw new Error('must not edit a photo banner in place');
    },
  }).edit(9, 3, banner);
  assert.equal(fresh.action, 'fresh');
});

test('one-shot send/edit helpers bind a layer', async () => {
  const calls = [];
  const api = {
    async sendRichMessage(params) {
      calls.push(['send', params.chat_id]);
      return 1;
    },
    async editMessageText(params) {
      calls.push(['edit', params.message_id]);
      return 2;
    },
  };
  assert.deepEqual(await send(api, 7, screen()), { ok: true, result: 1 });
  assert.deepEqual(await edit(api, 7, 3, screen()), { ok: true, result: 2 });
  assert.deepEqual(calls, [['send', 7], ['edit', 3]]);
});

test('toInputRichBlocks maps screen spec to Bot API 10.2 InputRichBlock', () => {
  const mapped = toInputRichBlocks([
    { type: 'photo', photo: { file_id: 'startbanner.jpg' } },
    { type: 'heading', text: 'Menu', level: 1 },
    { type: 'blockquote', text: 'Hello' },
    { type: 'table', rows: [[{ text: 'A' }]] },
    { type: 'buttons', align: 'center', rows: [[{ text: { type: 'text', text: 'Go' }, callback_data: 'menu:main' }]] },
  ]);
  assert.equal(mapped.some((block) => block.type === 'photo'), false);
  assert.deepEqual(mapped[0], { type: 'heading', text: 'Menu', size: 1 });
  assert.deepEqual(
    toInputRichBlocks([
      {
        type: 'heading',
        text: [
          { type: 'custom_emoji', custom_emoji_id: '5773677501825945508', alternative_text: '🎁' },
          { type: 'text', text: ' Channel giveaways' },
        ],
        level: 1,
      },
    ])[0],
    {
      type: 'heading',
      text: [
        { type: 'custom_emoji', custom_emoji_id: '5773677501825945508', alternative_text: '🎁' },
        ' Channel giveaways',
      ],
      size: 1,
    },
  );
  assert.deepEqual(mapped[1], { type: 'blockquote', blocks: [{ type: 'paragraph', text: 'Hello' }] });
  assert.deepEqual(mapped[2].cells, [[{ text: 'A' }]]);
  assert.equal(mapped[3].type, 'buttons');
  assert.equal('align' in mapped[3], false);
  assert.deepEqual(mapped[3].buttons[0].text, 'Go');
  const multi = toInputRichBlocks([
    {
      type: 'buttons',
      align: 'center',
      rows: [[
        { text: '1', callback_data: 'wiz:winners:1' },
        { text: '3', callback_data: 'wiz:winners:3' },
      ]],
    },
  ]);
  assert.equal('align' in multi[0], false);
  assert.equal(multi[0].buttons.length, 2);
  assert.deepEqual(
    toInputRichBlocks([{ type: 'photo', photo: { file_id: 'AgACAgQAAxUAAW' } }]),
    [{ type: 'photo', photo: { type: 'photo', media: 'AgACAgQAAxUAAW' } }],
  );
});
