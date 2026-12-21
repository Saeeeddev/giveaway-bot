// QA §3 callback-grammar row (session S2; spec §6.2).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { pack } from '../../tgcloud/lib/render/buttons.js';
import { unpack } from '../../tgcloud/lib/callbacks/grammar.js';

describe('callback grammar pack/unpack', () => {
  test('roundtrip area:action, with id, with arg', () => {
    assert.deepEqual(unpack(pack('menu', 'giveaways')), {
      ok: true,
      area: 'menu',
      action: 'giveaways',
      id: null,
      arg: null,
    });
    assert.deepEqual(unpack(pack('gw', 'launch', 1024)), {
      ok: true,
      area: 'gw',
      action: 'launch',
      id: '1024',
      arg: null,
    });
    assert.deepEqual(unpack(pack('gw', 'edit', 1024, 'filters')), {
      ok: true,
      area: 'gw',
      action: 'edit',
      id: '1024',
      arg: 'filters',
    });
  });

  test('unknown / malformed data is a safe no-op parse', () => {
    assert.equal(unpack('not-a-callback').ok, false);
    assert.equal(unpack('').ok, false);
    assert.equal(unpack(null).ok, false);
    assert.equal(unpack('foo:bar').ok, false);
  });
});
