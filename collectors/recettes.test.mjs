import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, saisonDuJour, toRecettes } from './recettes.mjs';

const EN = 'Recette,Hiver,Printemps,Été,Automne,Plat,Dessert,Apéro,Que Zoé,Que Max,Recette Thermomix';
const l = (nom, h, p, e, a, plat, des, ape, z, m) =>
  [`"${nom.replaceAll('"', '""')}"`, h, p, e, a, plat, des, ape, z, m, 'FALSE'].join(',');
const csv = [
  EN,
  l('Soupe, de "potiron"', 'TRUE', 'FALSE', 'FALSE', 'TRUE', 'TRUE', 'FALSE', 'FALSE', 'FALSE', 'FALSE'),
  l('Soupe, de "potiron"', 'TRUE', 'FALSE', 'FALSE', 'TRUE', 'TRUE', 'FALSE', 'FALSE', 'FALSE', 'FALSE'),
  l('Salade', 'FALSE', 'TRUE', 'TRUE', 'FALSE', 'TRUE', 'FALSE', 'FALSE', 'FALSE', 'FALSE'),
  l('Gratin\nmaison', 'TRUE', 'TRUE', 'TRUE', 'TRUE', 'TRUE', 'FALSE', 'FALSE', 'FALSE', 'FALSE'),
  l('Pâtes sans gluten', 'TRUE', 'TRUE', 'TRUE', 'TRUE', 'TRUE', 'FALSE', 'FALSE', 'TRUE', 'FALSE'),
  l('Burger', 'TRUE', 'TRUE', 'TRUE', 'TRUE', 'TRUE', 'FALSE', 'FALSE', 'FALSE', 'TRUE'),
  l('Tarte', 'TRUE', 'TRUE', 'TRUE', 'TRUE', 'FALSE', 'TRUE', 'FALSE', 'FALSE', 'FALSE'),
  l('Chips', 'TRUE', 'TRUE', 'TRUE', 'TRUE', 'FALSE', 'FALSE', 'TRUE', 'FALSE', 'FALSE')
].join('\r\n');

test('lecteur CSV : guillemets, virgule, retour à la ligne', () => {
  assert.deepEqual(parseCsv('a,"b,""c""\nd",e\n'), [['a', 'b,"c"\nd', 'e']]);
});

test('saison à Paris', () => {
  assert.equal(saisonDuJour(new Date('2026-12-06T10:00:00Z')), 'hiver');
  assert.equal(saisonDuJour(new Date('2026-03-01T10:00:00Z')), 'printemps');
  assert.equal(saisonDuJour(new Date('2026-07-01T10:00:00Z')), 'ete');
  assert.equal(saisonDuJour(new Date('2026-09-15T10:00:00Z')), 'automne');
  // 30 nov 23h UTC = 1er déc. à Paris
  assert.equal(saisonDuJour(new Date('2026-11-30T23:30:00Z')), 'hiver');
});

test('hiver : plats filtrés, doublon retiré, extras dans l\'ordre', () => {
  const d = toRecettes(csv, new Date('2026-12-06T10:00:00Z'));
  assert.equal(d.saison, 'hiver');
  assert.deepEqual(d.plats.map((p) => p.nom), ['Gratin maison', 'Soupe, de "potiron"']);
  assert.match(d.plats[0].id, /^[0-9a-f]{8}$/);
  assert.deepEqual(d.extras.map((e) => e.titre), ['Pour Zoé', 'Pour Max', 'Dessert', 'Apéro']);
  assert.deepEqual(d.extras[0].recettes.map((r) => r.nom), ['Pâtes sans gluten']);
  assert.deepEqual(d.extras[2].recettes.map((r) => r.nom), ['Tarte']);
  assert.deepEqual(d.extras[3].recettes.map((r) => r.nom), ['Chips']);
});

test('été : « toute l\'année » et saison', () => {
  const d = toRecettes(csv, new Date('2026-07-01T10:00:00Z'));
  assert.deepEqual(d.plats.map((p) => p.nom), ['Gratin maison', 'Salade']);
});

test('page HTML refusée', () => {
  assert.throws(() => toRecettes('<!DOCTYPE html><html>', new Date()), /pas du CSV/);
});

test('colonne manquante', () => {
  assert.throws(() => toRecettes('Recette,Plat\n"a",TRUE', new Date()), /introuvable/);
});

test('aucun plat : échec', () => {
  assert.throws(() => toRecettes(EN + '\n' + l('Tarte', 'TRUE', 'TRUE', 'TRUE', 'TRUE', 'FALSE', 'TRUE', 'FALSE', 'FALSE', 'FALSE'), new Date()), /aucun plat/);
});
