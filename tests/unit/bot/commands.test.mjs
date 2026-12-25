import { test } from 'node:test';
import assert from 'node:assert/strict';

import { adminMenuCommands, publicMenuCommands } from '../../../tgcloud/lib/bot/commands.js';

test('chat Menu button lists only /menu for users and /admin only for admins', () => {
  assert.deepEqual(
    publicMenuCommands('en').map((row) => row.command),
    ['menu'],
  );
  assert.deepEqual(
    adminMenuCommands('en').map((row) => row.command),
    ['menu', 'admin'],
  );
  assert.equal(publicMenuCommands('fa')[0].command, 'menu');
  assert.equal(adminMenuCommands('ru').some((row) => row.command === 'admin'), true);
});
