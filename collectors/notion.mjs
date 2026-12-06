// Collecteur Notion : prochaines tâches du Backlog « Dashboard maison » → <sortie>/notion.json
// Doc : https://developers.notion.com/reference/query-a-data-source
//       https://developers.notion.com/reference/request-limits (~3 requêtes/s ; ici 1 appel par exécution, plus pagination si > 100 lignes)
// Usage : NOTION_TOKEN=… node collectors/notion.mjs <dossier-de-sortie>
// Connexion interne « NAS Dashboard », lecture seule, partagée sur le Backlog. Le jeton n'est jamais écrit.
// Publié : ordre, titre, statut, version, agent, lien, compteurs. Jamais Résumé, Pour tester, Risque, ni auteurs.
// Schéma du Backlog vérifié : Titre (title), Statut (status), Ordre (number), Version (select), Agent (select).
// Si les champs reviennent vides (Notion-Version 2026-12-01 peut ne renvoyer que le titre), le garde-fou de toNotion échoue.

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const DATA_SOURCE_ID = '42dc70aa-1b52-81c9-b757-000b99cc1998';
const NOTION_VERSION = '2026-12-01';
// Noms des colonnes du Backlog (schéma vérifié).
const P = { title: 'Titre', status: 'Statut', order: 'Ordre', version: 'Version', agent: 'Agent' };
const MAX_PAGES = 5; // garde-fou : 500 lignes

const OUT_DIR = process.argv[2] ?? 'web/dist/data';
const UA = 'dashboard-maison (affichage personnel)';

// Lit un nom de sélection, qu'il s'agisse d'un « statut », d'une « sélection » ou d'une « multi-sélection ».
const pick = (p) => p?.status?.name ?? p?.select?.name ?? (p?.multi_select?.map((o) => o.name).join(', ') || null);

/** pages : tableau `results` cumulé de POST /v1/data_sources/{id}/query. Renvoie un NotionData. */
export function toNotion(pages, now = new Date()) {
  if (!Array.isArray(pages)) throw new Error('réponse Notion illisible');
  const rows = pages.map((pg) => {
    const pr = pg?.properties;
    if (!pr) throw new Error('réponse Notion illisible (propriétés absentes)');
    const title = pr[P.title]?.title?.map((t) => t.plain_text).join('').trim();
    return { status: pick(pr[P.status]), order: pr[P.order]?.number, title, version: pick(pr[P.version]), agent: pick(pr[P.agent]), url: pg.url };
  });
  // Piège silencieux : colonnes absentes = mauvais nom.
  if (rows.length && rows.every((r) => !r.status || typeof r.order !== 'number')) {
    throw new Error(`propriétés « ${P.status} » / « ${P.order} » introuvables ou vides`);
  }
  const live = rows.filter((r) => r.status !== 'Abandonné');
  const next = live
    .filter((r) => (r.status === 'À faire' || r.status === 'En cours') && r.title && r.url && typeof r.order === 'number')
    .sort((a, b) => a.order - b.order)
    .slice(0, 3)
    .map((r) => ({ order: r.order, title: r.title, status: r.status, version: r.version, agent: r.agent, url: r.url }));
  return {
    updatedAt: now.toISOString(),
    next,
    done: live.filter((r) => r.status === 'Live').length,
    total: live.length,
    blocked: live.filter((r) => r.status === 'Bloqué').length,
  };
}

async function fetchPages(token) {
  // Depuis 2026-12-01, sans filter_properties seul le titre revient. shortcut: noms de colonnes ; si l'API exige les identifiants, le garde-fou de toNotion fait échouer sans publier.
  const fp = Object.values(P).map((n) => `filter_properties=${encodeURIComponent(n)}`).join('&');
  const url = `https://api.notion.com/v1/data_sources/${DATA_SOURCE_ID}/query?${fp}`;
  const results = [];
  let cursor;
  for (let i = 0; i < MAX_PAGES; i++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'User-Agent': UA, Authorization: `Bearer ${token}`, 'Notion-Version': NOTION_VERSION, 'Content-Type': 'application/json' },
      body: JSON.stringify({ page_size: 100, ...(cursor && { start_cursor: cursor }) }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`réponse ${res.status} de api.notion.com (404 = connexion non partagée sur le Backlog)`);
    const j = await res.json();
    results.push(...(j.results ?? []));
    if (!j.has_more || !j.next_cursor) return results;
    cursor = j.next_cursor;
  }
  throw new Error('Backlog trop long (pagination coupée)');
}

async function main() {
  const token = process.env.NOTION_TOKEN;
  if (!token) throw new Error('variable NOTION_TOKEN absente');
  const data = toNotion(await fetchPages(token));
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(join(OUT_DIR, 'notion.json'), JSON.stringify(data, null, 2));
  console.log(`notion.json écrit (${data.next.length} à venir, ${data.done}/${data.total} faites)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    // L'ancien notion.json reste en ligne.
    console.error('Collecteur Notion en échec :', err.message);
    process.exitCode = 1;
  });
}
