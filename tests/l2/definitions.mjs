// L2 module-run test definitions (QA §2.2), keyed by QA test ID.
//
// Real definitions are added per phase (H-01 … H-10, E-01 … E-10, K-01 … K-12)
// and use the shape documented at the top of scripts/tgr.mjs.
//
// The two DEMO entries below prove the harness itself. They are marked
// `demo: true`, so scripts/tgr.mjs skips them automatically as soon as any
// non-demo definition exists.

export default {
  'H-01': {
    title: '/start fresh user returns Main Menu 7-row keyboard',
    module: 'handlers/message',
    payload: {
      message_id: 1,
      chat: { id: 901, type: 'private' },
      from: { id: 901, is_bot: false, first_name: 'A', language_code: 'en' },
      date: 1800000000,
      text: '/start',
    },
    assert: [
      { op: 'equals', path: 'result.screen', expected: 'mainMenu' },
      { op: 'equals', path: 'result.blocks.0.type', expected: 'photo' },
      { op: 'length', path: 'result.replyMarkup.inline_keyboard', expected: 7 },
      { op: 'equals', path: 'result.replyMarkup.inline_keyboard.1.0.callback_data', expected: 'menu:giveaways' },
    ],
  },
  'H-03': {
    title: '/start ref_<code> attributes once (see unit H-03; live needs seeded referrer)',
    module: 'handlers/message',
    payload: {
      message_id: 2,
      chat: { id: 902, type: 'private' },
      from: { id: 902, is_bot: false, first_name: 'B', language_code: 'en' },
      date: 1800000000,
      text: '/start ref_missing',
    },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'DEMO-01': {
    demo: true,
    title: 'trivially true assertion',
    assert: [{ op: 'equals', actual: true, expected: true }],
  },
  'DEMO-02': {
    demo: true,
    title: 'marker-file assertion',
    assert: [
      {
        op: 'marker',
        path: 'tests/l2/fixtures/demo-marker.txt',
        contains: 'tgr-demo-marker',
      },
    ],
  },
};
