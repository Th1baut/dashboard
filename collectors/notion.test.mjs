// Tests de collectors/notion.mjs : node --test collectors/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fetchProjects, toNotion, toNotionProject } from './notion.mjs';

const fx = JSON.parse(readFileSync(new URL('./fixtures/notion-backlog.json', import.meta.url), 'utf8'));
const recherche = JSON.parse(readFileSync(new URL('./fixtures/notion-recherche.json', import.meta.url), 'utf8'));
const NOW = new Date('2026-12-06T12:00:00Z');
const row = (status, order, title = 't') => ({
  url: `u${order}`,
  properties: { Titre: { title: [{ plain_text: title }] }, Statut: { status: { name: status } }, Ordre: { number: order } },
});

test('tâche courante, compteurs : Abandonné hors total', () => {
  assert.deepEqual(toNotionProject(fx.results), {
    step: 2, total: 6, done: 1, title: 'Collecteur projets', status: 'En cours',
    url: 'https://www.notion.so/Collecteur-projets-a0000000000000000000000000000021',
  });
});

test('priorité En cours > À faire > Bloqué ; rien d\'ouvert → null', () => {
  assert.equal(toNotionProject([row('Bloqué', 1), row('À faire', 9), row('À faire', 5)]).step, 2);
  assert.equal(toNotionProject([row('Bloqué', 3), row('Live', 1)]).status, 'Bloqué');
  assert.equal(toNotionProject([row('Live', 1), row('Abandonné', 2)]), null);
  assert.equal(toNotionProject([]), null);
  assert.throws(() => toNotionProject([row('À faire', null)]), /Ordre/);
  assert.throws(() => toNotionProject([{ properties: {} }]), /Statut/);
  assert.throws(() => toNotionProject(null), /illisible/);
});

test('tri par statut puis nom', () => {
  const p = (name, status) => ({ name, status });
  const d = toNotion([p('A', 'Bloqué'), p('Z', 'En cours'), p('B', 'À faire'), p('É', 'En cours')], NOW);
  assert.equal(d.updatedAt, NOW.toISOString());
  assert.deepEqual(d.projects.map((x) => x.name), ['É', 'Z', 'B', 'A']);
});

// Simule l'API : réponses par chemin, 404 pour le reste.
function fakeNotion(routes) {
  globalThis.fetch = async (url, { headers }) => {
    const path = url.split('/v1/')[1].split('?')[0];
    const body = routes[headers.Authorization.slice(7)]?.[path];
    if (body === undefined) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify(body));
  };
}
const list = (results) => ({ results, has_more: false, next_cursor: null });

test('découverte, nom via bloc puis page, repli, base illisible ignorée', async () => {
  fakeNotion({
    perso: {
      search: list(recherche.results),
      'data_sources/ds1/query': fx,
      'data_sources/ds2/query': list([row('À faire', 2, 'Autre')]),
      'blocks/b1': { parent: { type: 'page_id', page_id: 'p1' } },
      'pages/p1': { properties: { title: { type: 'title', title: [{ plain_text: 'Projet exemple' }] } } },
    },
  });
  const projects = await fetchProjects({ NOTION_TOKEN: 'perso' });
  assert.deepEqual(projects.map((p) => [p.name, p.space, p.step]), [['Projet exemple', 'PERSO', 2], ['Projet sans nom 1', 'PERSO', 1]]);
});

test('échecs globaux : jeton PRO en erreur, aucun Backlog, tous illisibles', async () => {
  const [ds1, , illisible] = recherche.results;
  fakeNotion({
    perso: { search: list([ds1]), 'data_sources/ds1/query': list([]) },
    vide: { search: list([]) },
    casse: { search: list([illisible]) },
  });
  assert.deepEqual(await fetchProjects({ NOTION_TOKEN: 'perso' }), []); // zéro projet en cours : valide
  await assert.rejects(fetchProjects({ NOTION_TOKEN: 'perso', NOTION_TOKEN_PRO: 'inconnu' }), /404/);
  await assert.rejects(fetchProjects({ NOTION_TOKEN: 'vide' }), /aucune base/);
  await assert.rejects(fetchProjects({ NOTION_TOKEN: 'casse' }), /aucun Backlog lisible/);
  await assert.rejects(fetchProjects({}), /NOTION_TOKEN/);
});
