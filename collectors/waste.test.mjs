// Tests de collectors/waste.mjs : node --test collectors/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toWaste, isoWeek, isHoliday } from './waste.mjs';

const COLLECTE = {
  secteur: 'Aytré',
  joursAffiches: 14,
  secours: [
    { bac: 'ordures', jour: 'lundi', semaines: 'paires', de: '05:00', a: '13:00' },
    { bac: 'emballages', jour: 'jeudi', semaines: 'paires', de: '13:00', a: '19:00' }
  ]
};
const rules = () => JSON.parse(readFileSync(new URL('./fixtures/waste-aytre.json', import.meta.url), 'utf8'));
const run = (iso) => toWaste(rules(), COLLECTE, new Date(iso));
const slim = (d) => d.pickups.map((p) => `${p.date} ${p.kind}${p.holiday ? ' férié' : ''}`);

test('parité : semaine du lundi 23/11/2026 = paire (48), lundi 7/12 = paire (50), 30/11 = impaire', () => {
  const w = (s) => isoWeek(new Date(s + 'T00:00:00Z'));
  assert.deepEqual([w('2026-11-23'), w('2026-11-30'), w('2026-12-07')], [48, 49, 50]);
});

test('semaine paire (depuis lundi 23/11) : gris lundi 23/11, jaune jeudi 26/11 ; le gris suivant est le 7/12 (14 jours : hors fenêtre)', () => {
  const d = run('2026-11-23T08:00:00Z');
  assert.deepEqual(slim(d), ['2026-11-23 ordures', '2026-11-26 emballages']);
  assert.deepEqual(slim(run('2026-11-24T08:00:00Z')), ['2026-11-26 emballages', '2026-12-07 ordures']);
  assert.deepEqual(d.pickups[0], { kind: 'ordures', date: '2026-11-23', from: '05:00', to: '13:00' });
  assert.equal(d.pickups[1].from, '13:00');
  assert.equal(d.sector, 'Aytré');
  assert.equal(d.knownUntil, '2026-12-31');
});

test('semaine impaire (depuis mardi 24/11) : pas de gris le 30/11', () => {
  assert.ok(!slim(run('2026-11-24T08:00:00Z')).some((s) => s.startsWith('2026-11-30')));
});

test('été (règle « Les deux ») : gris chaque lundi, jaune chaque jeudi, créneau du matin', () => {
  const d = run('2026-07-06T08:00:00Z');
  assert.deepEqual(slim(d), ['2026-07-06 ordures', '2026-07-09 emballages', '2026-07-13 ordures', '2026-07-16 emballages']);
  assert.equal(d.pickups[1].from, '05:00');
});

test('passage au 1er janvier : rien après le 31/12 (pas de règles 2027), knownUntil dit jusqu’où on sait', () => {
  const d = run('2026-12-21T08:00:00Z');
  assert.deepEqual(slim(d), ['2026-12-21 ordures', '2026-12-24 emballages']);
  assert.ok(d.pickups.every((p) => p.date <= '2026-12-31'));
  assert.equal(d.knownUntil, '2027-01-03'); // fenêtre de 14 jours : le secours couvre jusqu'au 03/01, sans passage ce jour-là
});

test('jour férié : Ascension (jeudi 14/05) et lundi de Pentecôte (25/05) tombent sur une collecte, marqués holiday', () => {
  const d = run('2026-05-14T08:00:00Z');
  assert.deepEqual(slim(d), ['2026-05-14 emballages férié', '2026-05-25 ordures férié']);
  assert.ok(!isHoliday(new Date('2026-12-07T00:00:00Z')));
  assert.ok(isHoliday(new Date('2026-04-06T00:00:00Z'))); // lundi de Pâques
});

test('fuseau : 23 h 30 UTC le dimanche 22/11 = déjà lundi 23/11 à Paris', () => {
  assert.equal(run('2026-11-22T23:30:00Z').pickups[0].date, '2026-11-23');
});

test('aucune règle Aytré : erreur ; règle illisible : erreur', () => {
  assert.throws(() => toWaste({ records: [] }, COLLECTE), /aucune règle/);
  const r = rules();
  r.records[0].fields.jour = 'Funday';
  assert.throws(() => toWaste(r, COLLECTE), /illisible/);
});

test('secours : API en panne (null) → tous les jours viennent des règles de secours, avertissement', () => {
  let jour;
  const d = toWaste(null, COLLECTE, new Date('2026-11-23T08:00:00Z'), (j) => (jour = j));
  assert.deepEqual(slim(d), ['2026-11-23 ordures', '2026-11-26 emballages']);
  assert.equal(d.knownUntil, '2026-12-06');
  assert.equal(jour, '2026-12-06');
  assert.ok(d.pickups.every((p) => p.fallback === true));
});

test('secours : après knownUntil seulement, jamais de doublon avec l’open data', () => {
  // 2027-01-04 (lundi, semaine 1 impaire) puis lundi 11/01 (semaine 2 paire) : le secours ne joue qu'après le 31/12.
  const c = { ...COLLECTE, joursAffiches: 22 };
  const d = toWaste(rules(), c, new Date('2026-12-21T08:00:00Z'));
  assert.deepEqual(slim(d), ['2026-12-21 ordures', '2026-12-24 emballages', '2027-01-11 ordures']);
  assert.equal(d.knownUntil, '2027-01-11');
  assert.deepEqual(d.pickups.map((p) => !!p.fallback), [false, false, true]); // seul le passage hors open data est marqué
  const dates = d.pickups.map((p) => p.date + p.kind);
  assert.equal(new Set(dates).size, dates.length);
  // sans jour hors open data : pas d'avertissement, knownUntil inchangé
  let appele = false;
  assert.equal(toWaste(rules(), COLLECTE, new Date('2026-11-23T08:00:00Z'), () => (appele = true)).knownUntil, '2026-12-31');
  assert.equal(appele, false);
});
