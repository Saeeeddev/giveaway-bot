// L1 suite for channel resolve / adminCheck / membership (session S1;
// spec §6.4, §8.10, L10). Pure Node: no SDK imports (T-BOUND).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { KEYS, LIMITS } from '../../../tgcloud/lib/config.js';
import { PARSE_ERROR_KEYS, parseChannelRef } from '../../../tgcloud/lib/text/parse.js';
import {
  ADMIN_REASONS,
  adminCheck,
  adminErrorKey,
  schemaChatType,
} from '../../../tgcloud/lib/channels/adminCheck.js';
import {
  MEMBERSHIP_MEMO_TTL_SEC,
  MEMBERSHIP_REASONS,
  invalidateMembershipMemo,
  membershipMemoKey,
  membershipStatus,
} from '../../../tgcloud/lib/channels/membership.js';
import {
  internalIdToChatId,
  planResolve,
  resolveChannel,
} from '../../../tgcloud/lib/channels/resolve.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

describe('source purity', () => {
  test('channel modules never import sdk', () => {
    for (const rel of [
      'tgcloud/lib/channels/adminCheck.js',
      'tgcloud/lib/channels/membership.js',
      'tgcloud/lib/channels/resolve.js',
    ]) {
      const source = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      assert.doesNotMatch(source, /from\s+['"]sdk/);
    }
  });
});

describe('adminCheck L10 matrix', () => {
  test('creator always ok for channel and group', () => {
    assert.equal(adminCheck({ status: 'creator' }, 'channel').ok, true);
    assert.equal(adminCheck({ status: 'creator' }, 'supergroup').ok, true);
  });

  test('channel admin needs can_post_messages', () => {
    assert.deepEqual(adminCheck({ status: 'administrator', can_post_messages: true }, 'channel').ok, true);
    const denied = adminCheck({ status: 'administrator', can_post_messages: false }, 'channel');
    assert.equal(denied.ok, false);
    assert.equal(denied.reason, ADMIN_REASONS.CANNOT_POST);
    assert.equal(adminErrorKey(denied), 'wiz.step1.errCannotPost');
  });

  test('group/supergroup admin needs can_send_messages', () => {
    assert.equal(
      adminCheck({ status: 'administrator', can_send_messages: true }, 'group').ok,
      true,
    );
    const denied = adminCheck({ status: 'administrator', can_send_messages: false }, 'supergroup');
    assert.equal(denied.ok, false);
    assert.equal(denied.reason, ADMIN_REASONS.CANNOT_SEND);
  });

  test('member / missing result is not admin', () => {
    assert.equal(adminCheck({ status: 'member' }, 'channel').reason, ADMIN_REASONS.BOT_NOT_ADMIN);
    assert.equal(adminCheck(null, 'channel').reason, ADMIN_REASONS.UNVERIFIABLE);
  });

  test('schemaChatType maps Bot API types', () => {
    assert.equal(schemaChatType('channel'), 'channel');
    assert.equal(schemaChatType('group'), 'chat');
    assert.equal(schemaChatType('supergroup'), 'chat');
    assert.equal(schemaChatType('private'), null);
  });
});

describe('membership status table', () => {
  test('member/administrator/creator/restricted = met', () => {
    for (const status of ['member', 'administrator', 'creator', 'restricted']) {
      const d = membershipStatus({ status });
      assert.equal(d.met, true, status);
      assert.equal(d.reason, MEMBERSHIP_REASONS.MET);
    }
  });

  test('left/kicked = unmet', () => {
    assert.equal(membershipStatus({ status: 'left' }).met, false);
    assert.equal(membershipStatus({ status: 'kicked' }).reason, MEMBERSHIP_REASONS.UNMET);
  });

  test('bot-not-admin is unverifiable even if a member payload is present', () => {
    const d = membershipStatus({ status: 'member' }, { botIsAdmin: false });
    assert.equal(d.met, false);
    assert.equal(d.reason, MEMBERSHIP_REASONS.UNVERIFIABLE);
  });

  test('memo key + TTL match config; invalidate deletes that key', async () => {
    assert.equal(membershipMemoKey(1, -100), KEYS.subsKey(1, -100));
    assert.equal(MEMBERSHIP_MEMO_TTL_SEC, LIMITS.SUBS_MEMO_TTL_SEC);
    const deleted = [];
    await invalidateMembershipMemo(
      { delete: async (key) => deleted.push(key) },
      9,
      -100555,
    );
    assert.deepEqual(deleted, [KEYS.subsKey(9, -100555)]);
  });
});

describe('resolve decision table', () => {
  const cases = [
    ['@NewsChan', 'username', '@NewsChan'],
    ['-1001234567890', 'tg_id', -1001234567890],
    ['https://t.me/NewsChan', 'link', '@NewsChan'],
    ['https://t.me/c/1234567890/42', 'link', internalIdToChatId('1234567890')],
  ];

  for (const [input, kind, chatRef] of cases) {
    test(`${kind} ${input} → getChat + getChatMember`, () => {
      const parsed = parseChannelRef(input);
      const plan = planResolve(parsed);
      assert.equal(plan.ok, true);
      assert.equal(plan.kind, kind);
      assert.equal(plan.chatRef, chatRef);
      assert.deepEqual(plan.calls, ['getChat', 'getChatMember']);
    });
  }

  test('invite link rejected with wiz.step1.errInviteLink (Bot API getChat unsupported)', () => {
    const parsed = parseChannelRef('https://t.me/+AbCdEf');
    const plan = planResolve(parsed);
    assert.equal(plan.ok, false);
    assert.equal(plan.errorKey, 'wiz.step1.errInviteLink');
    assert.deepEqual(plan.calls, []);
  });

  test('forward_origin.chat resolves tgChatId (Bot API 7.0+)', () => {
    const parsed = parseChannelRef({
      forward_origin: { type: 'channel', chat: { id: -10077, title: 'FO', type: 'channel' } },
    });
    const plan = planResolve(parsed);
    assert.equal(plan.ok, true);
    assert.equal(plan.chatRef, -10077);
  });

  test('forward payload uses tgChatId', () => {
    const parsed = parseChannelRef({
      chat: { id: -10099, title: 'X', type: 'channel' },
    });
    const plan = planResolve(parsed);
    assert.equal(plan.ok, true);
    assert.equal(plan.chatRef, -10099);
  });

  test('bad ref re-asks', () => {
    const plan = planResolve(parseChannelRef('not-a-channel'));
    assert.equal(plan.ok, false);
    assert.equal(plan.errorKey, PARSE_ERROR_KEYS.channelRef);
  });

  test('resolveChannel succeeds when bot can post; stores channels + user_channels', async () => {
    const api = {
      getChat: async (params) => {
        assert.deepEqual(params, { chat_id: '@NewsChan' });
        return { id: -1001, title: 'News', username: 'NewsChan', type: 'channel' };
      },
      getChatMember: async (params) => {
        assert.deepEqual(params, { chat_id: -1001, user_id: 99 });
        return { status: 'administrator', can_post_messages: true };
      },
    };
    const result = await resolveChannel('@NewsChan', api, {
      botId: 99,
      userId: 7,
      nowUnix: 1_800_000_000,
    });
    assert.equal(result.ok, true);
    assert.equal(result.store.channels.conflictTarget, 'tgChatId');
    assert.equal(result.store.channels.insert.tgChatId, -1001);
    assert.equal(result.store.channels.insert.isBotAdmin, true);
    assert.equal(result.store.userChannels.unique, 'uq_user_channel');
    assert.equal(result.store.userChannels.insert.userId, 7);
  });

  test('bot not admin → re-ask, no store', async () => {
    const api = {
      getChat: async () => ({ id: -1001, title: 'News', type: 'channel' }),
      getChatMember: async () => ({ status: 'left' }),
    };
    const result = await resolveChannel(-1001, api, {
      botId: 1,
      userId: 2,
      nowUnix: 10,
    });
    assert.equal(result.ok, false);
    assert.equal(result.errorKey, 'wiz.step1.errNotAdmin');
    assert.equal(result.reason, ADMIN_REASONS.BOT_NOT_ADMIN);
  });

  test('group without can_send_messages → re-ask', async () => {
    const api = {
      getChat: async () => ({ id: -10050, title: 'Chat', type: 'supergroup' }),
      getChatMember: async () => ({ status: 'administrator', can_send_messages: false }),
    };
    const result = await resolveChannel(-10050, api, { botId: 1, userId: 2, nowUnix: 10 });
    assert.equal(result.ok, false);
    assert.equal(result.reason, ADMIN_REASONS.CANNOT_SEND);
  });

  test('getChat failure preserves API error details', async () => {
    const api = {
      getChat: async () => {
        const error = new Error('Bad Request: chat not found');
        error.code = 400;
        error.description = 'Bad Request: chat not found';
        error.method = 'getChat';
        throw error;
      },
      getChatMember: async () => ({ status: 'administrator', can_post_messages: true }),
    };
    const result = await resolveChannel('@Missing', api, { botId: 99, userId: 7, nowUnix: 10 });
    assert.equal(result.ok, false);
    assert.equal(result.errorKey, 'wiz.step1.errRef');
    assert.equal(result.reason, 'api_get_chat_failed');
    assert.deepEqual(result.apiError, {
      code: 400,
      description: 'Bad Request: chat not found',
      method: 'getChat',
    });
  });

  test('getChatMember failure preserves API error details as unverifiable', async () => {
    const api = {
      getChat: async () => ({ id: -1001, title: 'News', type: 'channel' }),
      getChatMember: async () => {
        const error = new Error('Forbidden: bot is not a member of the channel chat');
        error.code = 403;
        error.description = 'Forbidden: bot is not a member of the channel chat';
        error.method = 'getChatMember';
        throw error;
      },
    };
    const result = await resolveChannel('@NewsChan', api, { botId: 99, userId: 7, nowUnix: 10 });
    assert.equal(result.ok, false);
    assert.equal(result.errorKey, 'wiz.step1.errUnverifiable');
    assert.equal(result.reason, ADMIN_REASONS.UNVERIFIABLE);
    assert.deepEqual(result.apiError, {
      code: 403,
      description: 'Forbidden: bot is not a member of the channel chat',
      method: 'getChatMember',
    });
  });
});
