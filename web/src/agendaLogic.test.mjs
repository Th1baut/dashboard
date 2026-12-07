// Lancer : node --test web/src/agendaLogic.test.mjs (Node >= 22.18, types retirés automatiquement)
import test from 'node:test';
import assert from 'node:assert/strict';
import { agendaView, hhmm, OUT_MS } from './agendaLogic.ts';

const ev = (id, start, end, extra = {}) => ({ id, cal: 'pro', title: 'Réunion ' + id, start, end, allDay: false, ...extra });
const data = {
  updatedAt: '2026-12-07T08:00:00Z',
  days: ['2026-12-07', '2026-12-08'],
  events: [
    ev('j', '2026-12-07', '2026-12-08', { allDay: true }),
    ev('a', '2026-12-07T10:00:00+01:00', '2026-12-07T10:30:00+01:00'),
    ev('b', '2026-12-07T11:00:00+01:00', '2026-12-07T12:00:00+01:00'),
    ev('c', '2026-12-08T09:00:00+01:00', '2026-12-08T09:30:00+01:00'),
  ],
};
const at = (hm) => Date.parse(`2026-12-07T${hm}:00+01:00`);
const timed = (ms, i = 0) => agendaView(data, ms)[i].timed;

test('avant tout : le premier est « prochain », le reste « à venir »', () => {
  assert.deepEqual(timed(at('09:00')).map((x) => x.state), ['next', 'upcoming']);
});
test('en cours : avancement, minutes restantes, pas de « prochain »', () => {
  const [a, b] = timed(at('10:10'));
  assert.equal(a.state, 'current'); assert.equal(a.pct, 33); assert.equal(a.restMin, 20);
  assert.equal(b.state, 'upcoming');
  assert.equal(timed(at('10:29'))[0].restMin, 1);
});
test('fin exacte : glissé de sortie, le suivant prend le liseré, puis plus rendu', () => {
  assert.deepEqual(timed(at('10:30')).map((x) => x.state), ['out', 'next']);
  assert.equal(timed(at('10:30') + OUT_MS - 1).length, 2);
  assert.deepEqual(timed(at('10:30') + OUT_MS).map((x) => x.ev.id), ['b']);
});
test('en fin de journée, le prochain est demain mais ne clignote pas (plus d’une heure)', () => {
  assert.equal(agendaView(data, at('12:30'))[0].timed.length, 0);
  assert.equal(agendaView(data, at('12:30'))[1].timed[0].state, 'upcoming');
});
test('clignote seulement dans l’heure qui précède', () => {
  assert.equal(timed(at('08:59'))[0].state, 'upcoming');
  assert.equal(timed(at('09:00'))[0].state, 'next');
});
test('journée entière : sur le bon jour, fin exclue', () => {
  const v = agendaView(data, at('09:00'));
  assert.equal(v[0].allDay.length, 1); assert.equal(v[1].allDay.length, 0);
});
test('heure affichée', () => assert.equal(hhmm('2026-12-07T10:05:00+01:00'), '10:05'));
test('JSON d\'hier, 06:30 le lendemain : le jour révolu est ignoré, étiquettes par date', () => {
  const old = {
    updatedAt: '2026-12-07T21:00:00Z', days: ['2026-12-07', '2026-12-08'],
    events: [ev('x', '2026-12-07T09:00:00+01:00', '2026-12-07T10:00:00+01:00'), ev('y', '2026-12-08T09:00:00+01:00', '2026-12-08T10:00:00+01:00')],
  };
  const v = agendaView(old, new Date(2026, 11, 8, 6, 30).getTime());
  assert.deepEqual(v.map((d) => d.label), ['AUJOURD’HUI']);
  assert.deepEqual(v[0].timed.map((x) => x.ev.id), ['y']);
});
test('commencé la veille et encore en cours : rangé aujourd\'hui, marqué « early »', () => {
  const d = { updatedAt: '', days: ['2026-12-08', '2026-12-09'], events: [ev('n', '2026-12-07T23:00:00+01:00', '2026-12-08T01:00:00+01:00')] };
  const v = agendaView(d, new Date(2026, 11, 8, 0, 30).getTime());
  assert.equal(v[0].timed[0].early, true); assert.equal(v[1].label, 'DEMAIN');
});
