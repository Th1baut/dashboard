// Lancer : node --test web/src/recettesLogic.test.mjs (Node >= 22.18, types retirés automatiquement)
import test from 'node:test';
import assert from 'node:assert/strict';
import { semaineIso, hasardGraine, choisir, tirer, noterVus } from './recettesLogic.ts';

const rec = (i) => ({ id: 'r' + i, nom: 'Plat ' + i });
const plats = (n) => Array.from({ length: n }, (_, i) => rec(i));
const data = (n, extras = [{ titre: 'Dessert', recettes: [rec(100), rec(101)] }, { titre: 'Apéro', recettes: [] }]) => ({ updatedAt: '', saison: 'hiver', plats: plats(n), extras });
const now = new Date(2026, 11, 7, 10); // lundi 7 décembre 2026
const rand = hasardGraine('x');

test('semaine ISO : lundi 7/12/2026 = S50, dimanche 6/12 = S49, 1er janvier 2027 = S53 de 2026', () => {
  assert.equal(semaineIso(now), '2026-W50');
  assert.equal(semaineIso(new Date(2026, 11, 6)), '2026-W49');
  assert.equal(semaineIso(new Date(2027, 0, 1)), '2026-W53');
});

test('même graine, même tirage ; autre graine, autre tirage', () => {
  const a = tirer(data(30), {}, now, hasardGraine('2026-W50'));
  const b = tirer(data(30), {}, now, hasardGraine('2026-W50'));
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.plats, tirer(data(30), {}, now, hasardGraine('2026-W51')).plats);
});

test('6 plats distincts', () => {
  const t = tirer(data(30), {}, now, rand);
  assert.equal(new Set(t.plats).size, 6);
});

test('plats vus il y a moins de 14 jours évités', () => {
  const vus = Object.fromEntries(plats(24).map((r) => [r.id, '2026-12-01'])); // 24 vus, 6 libres (r24..r29)
  const t = tirer(data(30), vus, now, rand);
  assert.deepEqual([...t.plats].sort(), ['r24', 'r25', 'r26', 'r27', 'r28', 'r29']);
});

test('vu il y a 14 jours ou plus : de nouveau permis', () => {
  const vus = Object.fromEntries(plats(30).map((r) => [r.id, '2026-11-23']));
  assert.equal(choisir(plats(30), 6, vus, now, rand).length, 6);
  assert.equal(choisir(plats(6), 6, { r0: '2026-11-24' }, now, rand).length, 6);
});

test('complément avec les plus anciennement vus quand le choix manque', () => {
  const vus = { r0: '2026-12-06', r1: '2026-12-05', r2: '2026-12-01', r3: '2026-12-04', r4: '2026-12-03', r5: '2026-12-02' };
  const ids = choisir(plats(8), 6, vus, now, rand).map((r) => r.id);
  assert.deepEqual(ids.slice(0, 2).sort(), ['r6', 'r7']); // les non vus d'abord
  assert.deepEqual(ids.slice(2), ['r2', 'r5', 'r4', 'r3']); // puis du plus ancien au plus récent
});

test('« avant » (tirage précédent) évité même sans mémoire', () => {
  const avant = ['r0', 'r1', 'r2', 'r3', 'r4', 'r5'];
  const t = tirer(data(12), {}, now, rand, avant);
  assert.ok(t.plats.every((id) => !avant.includes(id)));
});

test('moins de 6 plats : on affiche ce qu\'il y a, extra vide : null', () => {
  const t = tirer(data(3), {}, now, rand);
  assert.equal(t.plats.length, 3);
  assert.equal(t.extras[0] !== null, true);
  assert.equal(t.extras[1], null);
});

test('mémoire : ajoute les ids du jour et purge au-delà de 30 jours', () => {
  const t = { semaine: '', n: 0, plats: ['r1'], extras: ['r100', null] };
  const out = noterVus({ vieux: '2026-11-01', recent: '2026-11-20' }, t, now);
  assert.deepEqual(out, { recent: '2026-11-20', r1: '2026-12-07', r100: '2026-12-07' });
});

test('tirage gardé : complet seulement si tout se retrouve dans le JSON actuel', async () => {
  const { tirageComplet } = await import('./recettesLogic.ts');
  const d = data(30);
  const t = tirer(d, {}, now, rand);
  assert.equal(tirageComplet(d, t), true);
  assert.equal(tirageComplet({ ...d, plats: d.plats.filter((r) => r.id !== t.plats[0]) }, t), false); // plat disparu
  assert.equal(tirageComplet({ ...d, extras: [{ titre: 'Dessert', recettes: [rec(5)] }, d.extras[1]] }, t), false); // extra disparu
  assert.equal(tirageComplet(data(3), tirer(data(3), {}, now, rand)), true); // moins de 6 plats : complet
});
