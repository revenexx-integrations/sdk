import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runMarket } from './run.js';

test('a run for a market names it [@spec:run-market:AC-1]', () => {
  assert.equal(runMarket({ run: { market: 'se' } }), 'se');
  // Whitespace around the code is not part of it.
  assert.equal(runMarket({ run: { market: ' de ' } }), 'de');
});

test('a global run, and an engine that does not say, name no market [@spec:run-market:AC-2]', () => {
  assert.equal(runMarket({ run: { market: null } }), null);
  assert.equal(runMarket({}), null);
  assert.equal(runMarket({ run: { market: '  ' } }), null);
});
