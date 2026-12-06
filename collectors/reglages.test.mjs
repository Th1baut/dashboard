// Tests de collectors/reglages.mjs : vérifie le VRAI config/reglages.json (node --test collectors/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lireReglages, verifier, toReglages } from './reglages.mjs';

const vrai = () => JSON.parse(readFileSync(new URL('../config/reglages.json', import.meta.url), 'utf8'));

test('le vrai config/reglages.json est valide', () => {
  assert.deepEqual(verifier(lireReglages()), []);
});

test('toReglages ajoute updatedAt', () => {
  const d = toReglages(vrai(), new Date('2026-12-06T10:00:00Z'));
  assert.equal(d.updatedAt, '2026-12-06T10:00:00.000Z');
  assert.equal(d.presse.journaux.length, vrai().presse.journaux.length);
});

test('une virgule en trop rend le JSON illisible', () => {
  assert.throws(() => JSON.parse(readFileSync(new URL('../config/reglages.json', import.meta.url), 'utf8').replace('"prioritaires": []', '"prioritaires": [],')));
});

test('erreurs détectées', () => {
  const casse = (f) => { const r = vrai(); f(r); return verifier(r); };
  assert.equal(casse((r) => (r.presse.journaux[1].id = 'lemonde')).length, 1);
  assert.equal(casse((r) => (r.presse.journaux[0].id = 'Le Monde')).length, 1);
  assert.equal(casse((r) => (r.presse.journaux[0].url = 'http://x.fr/rss')).length, 1);
  assert.equal(casse((r) => (r.presse.journaux = [])).length, 1);
  assert.equal(casse((r) => (r.bluesky.top = 6)).length, 1);
  assert.equal(casse((r) => (r.bluesky.fenetreHeures = 0)).length, 1);
  assert.equal(casse((r) => (r.bluesky.prioritaires = ['pas un handle'])).length, 1);
  assert.equal(casse((r) => (r.modes.soir = 12)).length, 1);
  assert.equal(casse((r) => (r.collecte.secours[0].jour = 'lundis')).length, 1);
  assert.equal(casse((r) => (r.collecte.secours[0].de = '5h')).length, 1);
  assert.ok(verifier({}).length > 0);
});
