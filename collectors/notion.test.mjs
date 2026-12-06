// Tests de collectors/notion.mjs : node --test collectors/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toNotion } from './notion.mjs';

const fx = JSON.parse(readFileSync(new URL('./fixtures/notion-backlog.json', import.meta.url), 'utf8'));
const NOW = new Date('2026-12-06T12:00:00Z');

test('3 prochaines par Ordre, Bloqué sauté mais compté, Abandonné hors total', () => {
  const d = toNotion(fx.results, NOW);
  assert.equal(d.updatedAt, NOW.toISOString());
  assert.deepEqual(d.next.map((t) => t.order), [21, 23, 24]);
  assert.deepEqual(d.next[1], { order: 23, title: 'Bloc Projets', status: 'À faire', version: 'V0.3', agent: 'dev-front', url: 'https://www.notion.so/Bloc-Projets-a0000000000000000000000000000023' });
  assert.equal(d.next[0].status, 'En cours');
  assert.equal(d.done, 1);
  assert.equal(d.total, 6);
  assert.equal(d.blocked, 1);
});

test('rien de privé dans le JSON', () => {
  const s = JSON.stringify(toNotion(fx.results, NOW));
  assert.ok(!/created_by|"u1"|Résumé|Risque/.test(s));
});

test('Backlog vide → valeurs nulles ; colonnes absentes → erreur', () => {
  assert.deepEqual(toNotion([], NOW), { updatedAt: NOW.toISOString(), next: [], done: 0, total: 0, blocked: 0 });
  assert.throws(() => toNotion([{ url: 'u', properties: { Titre: { title: [] } } }]), /introuvables/);
  assert.throws(() => toNotion(null), /illisible/);
});
