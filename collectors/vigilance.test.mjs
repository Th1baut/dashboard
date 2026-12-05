// Tests de collectors/vigilance.mjs : node --test collectors/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toVigilance } from './vigilance.mjs';

const bulletin = () => JSON.parse(readFileSync(new URL('./fixtures/vigilance-bulletin.json', import.meta.url), 'utf8'));
const NOW = new Date('2026-12-05T15:10:00Z');

test('bulletin d’exemple : jaune et plus seulement, 17 et 1710, J et J1, trié du plus grave', () => {
  const d = toVigilance(bulletin(), NOW);
  assert.equal(d.updatedAt, NOW.toISOString());
  assert.equal(d.bulletinAt, '2026-12-05T15:00:00.000Z');
  assert.equal(d.department, '17');
  assert.deepEqual(d.alerts.map((a) => [a.phenomenon, a.level, a.day]), [
    ['crues', 'orange', 'J'],
    ['vent', 'jaune', 'J'],
    ['vagues-submersion', 'jaune', 'J'],
    ['orages', 'jaune', 'J1']
  ]);
});

test('begin/end = période en jaune ou plus ; id stable', () => {
  const vent = toVigilance(bulletin(), NOW).alerts.find((a) => a.phenomenon === 'vent');
  assert.equal(vent.begin, '2026-12-05T18:00:00.000Z');
  assert.equal(vent.end, '2026-12-05T21:00:00.000Z');
  assert.equal(vent.id, 'vent-jaune-2026-12-05T18:00:00.000Z');
});

test('ignorés : vert (pluie), avalanches, autre département (29), échéance J2', () => {
  const ph = toVigilance(bulletin(), NOW).alerts.map((a) => a.phenomenon);
  assert.ok(!ph.includes('pluie-inondation'));
  assert.equal(ph.length, 4);
});

test('tout vert : alerts vide, fichier valide', () => {
  const b = bulletin();
  for (const p of b.product.periods)
    for (const d of p.timelaps.domain_ids) for (const ph of d.phenomenon_items) for (const t of ph.timelaps_items) t.color_id = 1;
  assert.deepEqual(toVigilance(b, NOW).alerts, []);
});

test('bulletin illisible : erreur (rien ne sera écrit)', () => {
  assert.throws(() => toVigilance({}, NOW));
  assert.throws(() => toVigilance({ product: { periods: [] } }, NOW));
});
