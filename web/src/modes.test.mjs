// Lancer : node --test web/src/modes.test.mjs (Node >= 22.18, types retirés automatiquement)
import test from 'node:test';
import assert from 'node:assert/strict';
import { modeFor, forcedMode } from './modes.ts';

test('bornes des modes', () => {
  const at = (h, m) => modeFor(new Date(2026, 11, 7, h, m).getHours());
  assert.equal(at(4, 59), 'soir');
  assert.equal(at(5, 0), 'matin');
  assert.equal(at(11, 59), 'matin');
  assert.equal(at(12, 0), 'journee');
  assert.equal(at(17, 59), 'journee');
  assert.equal(at(18, 0), 'soir');
  assert.equal(modeFor(0), 'soir');
});
test('heures personnalisées, repli si incohérentes', () => {
  const h = { matin: 6, journee: 13, soir: 20 };
  assert.equal(modeFor(5, h), 'soir');
  assert.equal(modeFor(6, h), 'matin');
  assert.equal(modeFor(13, h), 'journee');
  assert.equal(modeFor(19, h), 'journee');
  assert.equal(modeFor(20, h), 'soir');
  assert.equal(modeFor(5, { matin: 12, journee: 5, soir: 18 }), 'matin'); // incohérent : constantes
  assert.equal(modeFor(5, null), 'matin');
});
test('?mode= force le mode, le reste est ignoré', () => {
  assert.equal(forcedMode('?mode=soir'), 'soir');
  assert.equal(forcedMode('?x=1&mode=journee'), 'journee');
  assert.equal(forcedMode('?mode=nuit'), null);
  assert.equal(forcedMode(''), null);
});
