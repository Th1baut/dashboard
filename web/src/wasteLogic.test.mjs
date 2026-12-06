// Lancer : node --test web/src/wasteLogic.test.mjs (Node >= 22.18, types retirés automatiquement)
import test from 'node:test';
import assert from 'node:assert/strict';
import { wasteState, wasteAlertText } from './wasteLogic.ts';

const d = (date, kind = 'ordures') => ({ kind, date, from: '05:00', to: '13:00' });
const data = { updatedAt: '2026-12-06T08:00:00Z', sector: 'Aytré', knownUntil: '2026-12-31', pickups: [d('2026-12-08'), d('2026-12-09', 'emballages'), d('2026-12-15')] };
const at = (s) => new Date(s); // heure locale (sans Z)

test('veille avant 17 h : « ce soir » sans alerte bandeau', () => {
  const s = wasteState(data, at('2026-12-07T10:00:00'));
  assert.equal(s.mode, 'tonight'); assert.equal(s.alert, false);
});
test('veille à 17 h : alerte', () => {
  assert.equal(wasteAlertText(data, at('2026-12-07T17:00:00'))?.text, 'Sortir le bac noir');
  assert.equal(wasteAlertText(data, at('2026-12-07T17:00:00'))?.id, 'dechets-2026-12-08-ordures');
  assert.equal(wasteAlertText(data, at('2026-12-07T16:59:00')), null);
});
test('00 h 30 le jour J : « passage dès 5 h »', () => assert.equal(wasteAlertText(data, at('2026-12-08T00:30:00'))?.text, 'Passage dès 5 h : le bac noir'));
test('jour J avant 13 h : ce matin, alerte', () => {
  assert.equal(wasteState(data, at('2026-12-08T07:00:00')).mode, 'morning');
  assert.equal(wasteAlertText(data, at('2026-12-08T07:00:00'))?.head, 'CE MATIN');
});
test('jour J après 13 h : prochain, plus d’alerte (la veille du bac jaune, lui, s’allume)', () => {
  const s = wasteState(data, at('2026-12-08T14:00:00'));
  assert.equal(s.mode, 'tonight'); assert.deepEqual(s.kinds, ['emballages']);
});
test('rien de prévu : prochain', () => assert.equal(wasteState(data, at('2026-12-10T10:00:00')).mode, 'next'));
test('au-delà de knownUntil : inconnu 2027', () => {
  const s = wasteState(data, at('2026-12-31T20:00:00'));
  assert.equal(s.mode, 'unknown'); assert.equal(s.year, 2027);
});

const pm = { ...data, pickups: [{ kind: 'emballages', date: '2026-12-10', from: '13:00', to: '19:00' }] };
test('jeudi 9 h, créneau 13 h – 19 h : cet après-midi, pas « ce matin »', () => {
  const s = wasteState(pm, at('2026-12-10T09:00:00'));
  assert.equal(s.mode, 'morning'); assert.equal(s.pm, true);
  assert.deepEqual(wasteAlertText(pm, at('2026-12-10T09:00:00')), { id: 'dechets-2026-12-10-emballages', head: "AUJOURD'HUI", text: 'Passage 13 h – 19 h : le bac jaune' });
});
test('jeudi 19 h 30 : plus rien', () => {
  assert.equal(wasteState(pm, at('2026-12-10T19:30:00')).mode, 'next');
  assert.equal(wasteAlertText(pm, at('2026-12-10T19:30:00')), null);
});
