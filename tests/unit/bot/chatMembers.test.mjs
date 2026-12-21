import { test } from 'node:test';
import assert from 'node:assert/strict';

import { KEYS } from '../../../tgcloud/lib/config.js';
import {
  planBotMembership,
  planMembershipInvalidation,
} from '../../../tgcloud/lib/bot/chatMembers.js';

test('my_chat_member: bot promoted in a channel', () => {
  const plan = planBotMembership(
    {
      chat: { id: -1001, title: 'News', type: 'channel', username: 'news' },
      from: { id: 7 },
      date: 100,
      new_chat_member: {
        status: 'administrator',
        can_post_messages: true,
        user: { id: 99, is_bot: true },
      },
    },
    99,
  );
  assert.equal(plan.isBotAdmin, true);
  assert.equal(plan.schemaType, 'channel');
  assert.equal(plan.inviterId, 7);
});

test('my_chat_member ignores other users', () => {
  assert.equal(
    planBotMembership(
      {
        chat: { id: 1, type: 'channel' },
        new_chat_member: { status: 'member', user: { id: 5, is_bot: false } },
      },
      99,
    ),
    null,
  );
});

test('chat_member invalidates subs memo only', () => {
  const plan = planMembershipInvalidation({
    chat: { id: -1005 },
    new_chat_member: { status: 'member', user: { id: 44, is_bot: false } },
  });
  assert.equal(plan.key, KEYS.subsKey(44, -1005));
});
