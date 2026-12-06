// Lancer : node --test web/src/stale.test.mjs (Node >= 22.18)
import test from 'node:test';
import assert from 'node:assert/strict';
import { isStale, staleLabel } from './stale.ts';

const now = new Date('2026-12-06T16:00:00');
test('seuil strict', () => {
  assert.equal(isStale('2026-12-06T14:00:00', now, 2), false);
  assert.equal(isStale('2026-12-06T13:59:00', now, 2), true);
  assert.equal(isStale('2026-12-05T14:00:00', now, 26), false);
  assert.equal(isStale('2026-12-05T13:59:00', now, 26), true);
});
test('date illisible : jamais périmé', () => assert.equal(isStale('nimporte', now, 2), false));
test('format court', () => assert.equal(staleLabel('2026-12-06T14:05:00'), 'DONNÉES DU 06/12 14:05'));
