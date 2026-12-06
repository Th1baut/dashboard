// Tests de collectors/steam.mjs : node --test collectors/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickDeals, toSteam } from './steam.mjs';

const fx = JSON.parse(readFileSync(new URL('./fixtures/steam-itad.json', import.meta.url), 'utf8'));
const NOW = new Date('2026-12-06T12:00:00Z');

test('jeu au plus bas gardé ; promo hors plus bas et jeu sans promo écartés', () => {
  const picks = pickDeals(fx.lookup, fx.prices);
  assert.deepEqual(picks.map((p) => p.appid), [620]);
  const d = toSteam(picks, fx.details, NOW);
  assert.equal(d.updatedAt, NOW.toISOString());
  assert.deepEqual(d.deals[0], { appid: 620, title: 'Portal 2', url: 'https://store.steampowered.com/app/620/',
    image: fx.details['620'].header_image, price: 1.99, regular: 9.99, cut: 80, historyLow: 1.99, expiry: '2026-12-20T18:00:00+01:00' });
});

test('liste vide → deals: [] ; tri par réduction décroissante', () => {
  assert.deepEqual(toSteam([], {}, NOW).deals, []);
  const lookup = { 'app/1': 'a', 'app/2': 'b' };
  const mk = (id, cut) => ({ id, deals: [{ shop: { id: 61 }, price: { amount: 1 }, regular: { amount: 2 }, cut, storeLow: { amount: 1 }, expiry: null }] });
  assert.deepEqual(pickDeals(lookup, [mk('a', 30), mk('b', 75)]).map((p) => p.appid), [2, 1]);
});

test('réponse invalide ou détails absents → erreur', () => {
  assert.throws(() => pickDeals(null, []));
  assert.throws(() => toSteam(pickDeals(fx.lookup, fx.prices), {}, NOW));
});

test('ITAD : lookup vide ou en tableau, prix illisibles → erreur', () => {
  assert.throws(() => pickDeals({ 'app/620': null }, []), /identifiant/);
  assert.throws(() => pickDeals([], []), /illisible/);
  const sansLow = structuredClone(fx.prices);
  delete sansLow[0].deals[0].storeLow;
  assert.throws(() => pickDeals({ 'app/620': 'gid-portal2' }, sansLow.slice(0, 1)), /prix ITAD illisibles/);
});

test('un seul jeu sans détails est écarté ; tous sans détails → erreur', () => {
  const p = (appid) => ({ appid, price: 1, regular: 2, cut: 50, historyLow: 1, expiry: null });
  assert.deepEqual(toSteam([p(620), p(1)], fx.details, NOW).deals.map((d) => d.appid), [620]);
  assert.throws(() => toSteam([p(1)], fx.details, NOW), /tous les jeux/);
});
