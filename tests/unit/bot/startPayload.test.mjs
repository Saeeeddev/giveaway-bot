import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { parseCommand, parseStartPayload } from '../../../tgcloud/lib/bot/startPayload.js';

describe('start payload', () => {
  test('plain /start, ref_, gw_, addchannel', () => {
    assert.deepEqual(parseStartPayload('/start'), { kind: 'plain' });
    assert.deepEqual(parseStartPayload('/start@mybot'), { kind: 'plain' });
    assert.equal(parseStartPayload('/start ref_abc12').kind, 'ref');
    assert.equal(parseStartPayload('/start ref_abc12').code, 'abc12');
    assert.deepEqual(parseStartPayload('/start gw_42'), { kind: 'gw', giveawayId: 42, raw: 'gw_42' });
    assert.equal(parseStartPayload('/start addchannel').kind, 'addchannel');
    assert.equal(parseStartPayload('/menu'), null);
  });

  test('command router', () => {
    assert.equal(parseCommand('/menu').type, 'menu');
    assert.equal(parseCommand('/giveaways').type, 'giveaways');
    assert.equal(parseCommand('/profile').type, 'profile');
    assert.equal(parseCommand('/language').type, 'language');
    assert.equal(parseCommand('/help').type, 'help');
    assert.equal(parseCommand('/admin').type, 'admin');
    assert.equal(parseCommand('/q {"action":"send","text":"/start"}').type, 'harness');
    assert.equal(parseCommand('/nope').type, 'unknown_command');
    assert.equal(parseCommand('hello').type, 'text');
  });
});
