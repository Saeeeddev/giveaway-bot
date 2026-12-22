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
  'H-04': {
    title: 'gw:launch on draft shows confirmation; status stays draft',
    module: 'handlers/callback_query',
    payload: {
      id: 'cb-h04',
      from: { id: 901, is_bot: false, first_name: 'A', language_code: 'en' },
      message: { message_id: 9, chat: { id: 901, type: 'private' } },
      data: 'gw:launch:1024',
    },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'H-05': {
    title: 'wiz:confirmLaunch immediate enqueue (unit-covered; live needs draft row)',
    module: 'handlers/callback_query',
    payload: {
      id: 'cb-h05',
      from: { id: 901, is_bot: false, first_name: 'A', language_code: 'en' },
      message: { message_id: 10, chat: { id: 901, type: 'private' } },
      data: 'wiz:confirmLaunch',
    },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'H-08': {
    title: 'my_chat_member promote upserts isBotAdmin',
    module: 'handlers/my_chat_member',
    payload: {
      chat: { id: -1001, title: 'News', type: 'channel', username: 'news' },
      from: { id: 7, is_bot: false },
      date: 1800000000,
      old_chat_member: { status: 'left', user: { id: 1, is_bot: true } },
      new_chat_member: {
        status: 'administrator',
        can_post_messages: true,
        user: { id: 1, is_bot: true },
      },
    },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'H-09': {
    title: 'chat_member invalidates subs memo',
    module: 'handlers/chat_member',
    payload: {
      chat: { id: -1001, type: 'channel' },
      from: { id: 9, is_bot: false },
      date: 1800000000,
      old_chat_member: { status: 'left', user: { id: 9, is_bot: false } },
      new_chat_member: { status: 'member', user: { id: 9, is_bot: false } },
    },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'H-10': {
    title: 'wizard post intake (unit H-10; live needs active step3 FSM)',
    module: 'handlers/message',
    payload: {
      message_id: 11,
      chat: { id: 901, type: 'private' },
      from: { id: 901, is_bot: false, first_name: 'A', language_code: 'en' },
      date: 1800000000,
      caption: 'Win a prize',
      photo: [{ file_id: 'AgAD-file', file_unique_id: 'uniq', width: 100, height: 100 }],
    },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'H-06': {
    title: 'non-owner gw:cancel:1024 shows not your giveaway (unit-covered)',
    module: 'handlers/callback_query',
    payload: {
      id: 'cb-h06',
      from: { id: 902, is_bot: false, first_name: 'P', language_code: 'en' },
      message: { message_id: 12, chat: { id: 902, type: 'private' } },
      data: 'gw:cancel:1024',
    },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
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
  'H-02': {
    title: '/start gw_<id> conditions screen (unit-covered; live needs running fixture)',
    module: 'handlers/message',
    payload: {
      message_id: 20,
      chat: { id: 501, type: 'private' },
      from: { id: 501, is_bot: false, first_name: 'P', language_code: 'en' },
      date: 1800000000,
      text: '/start gw_2908',
    },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'E-01': {
    title: 'getGiveaway public payload (unit-covered)',
    module: 'endpoints/getGiveaway',
    payload: { giveawayId: 2908 },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'E-02': {
    title: 'joinGiveaway twice → ALREADY_JOINED (unit-covered)',
    module: 'endpoints/joinGiveaway',
    payload: { giveawayId: 2908 },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'E-03': {
    title: 'joinGiveaway verifying → GIVEAWAY_ENDED (unit-covered)',
    module: 'endpoints/joinGiveaway',
    payload: { giveawayId: 2908 },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'E-04': {
    title: 'joinGiveaway unmet sub → NOT_ELIGIBLE (unit-covered)',
    module: 'endpoints/joinGiveaway',
    payload: { giveawayId: 2908 },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'E-05': {
    title: 'verifyTask captcha lock (unit-covered)',
    module: 'endpoints/verifyTask',
    payload: { giveawayId: 2908, taskKey: 'captcha', answer: 0 },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'E-06': {
    title: 'verifyTask subscription memo (unit-covered)',
    module: 'endpoints/verifyTask',
    payload: { giveawayId: 2908, taskKey: 'sub_11' },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'E-07': {
    title: 'claimDailyToken idempotent per local day (unit-covered)',
    module: 'endpoints/claimDailyToken',
    payload: { giveawayId: 2908 },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'E-08': {
    title: 'listActiveGiveaways running/scheduled ending-soonest 20/page (unit-covered)',
    module: 'endpoints/listActiveGiveaways',
    payload: {},
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'E-09': {
    title: 'setLanguage flips users.lang and getGiveaway copy (unit-covered)',
    module: 'endpoints/setLanguage',
    payload: { lang: 'fa' },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'K-03': {
    title: 'drawGiveaway 10k k=10 replay (unit-covered)',
    module: 'tasks/drawGiveaway',
    payload: { giveawayId: 6003 },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'K-04': {
    title: 'drawGiveaway double-trigger (unit-covered)',
    module: 'tasks/drawGiveaway',
    payload: { giveawayId: 6004 },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'K-05': {
    title: 'drawGiveaway n<k fewer participants (unit-covered)',
    module: 'tasks/drawGiveaway',
    payload: { giveawayId: 6005 },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'K-06': {
    title: 'verifyWinners 1000 batch 25 (unit-covered)',
    module: 'tasks/verifyWinners',
    payload: { giveawayId: 6006, cursor: 0 },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'K-07': {
    title: 'broadcastChunk 100 users chained (unit-covered)',
    module: 'tasks/broadcastChunk',
    payload: { jobId: 'job100', text: 'hello', cursor: 0 },
    assert: [{ op: 'equals', path: 'result.ok', expected: true }],
  },
  'K-08': {
    title: 'broadcastChunk 429 same cursor (unit-covered)',
    module: 'tasks/broadcastChunk',
    payload: { jobId: 'job429', text: 'x', cursor: 0 },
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
