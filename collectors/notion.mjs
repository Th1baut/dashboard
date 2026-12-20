// Collecteur Notion : un projet par base « Backlog » (tâche en cours, avancement) → <sortie>/notion.json
// Doc : https://developers.notion.com/reference/post-search
//       https://developers.notion.com/reference/query-a-data-source
//       https://developers.notion.com/reference/parent-object (database_parent : page, bloc, base ou espace)
//       https://developers.notion.com/reference/request-limits (~3 requêtes/s ; 429 : respecter Retry-After)
// Usage : NOTION_TOKEN=… [NOTION_TOKEN_PRO=…] node collectors/notion.mjs <dossier-de-sortie>
// Connexions internes en lecture seule, partagées sur la PAGE de chaque projet. Les jetons ne sont jamais écrits.
// Publié : nom du projet, titre et lien de la tâche courante, statut, compteurs. Rien d'autre.
// Journaux publics : ni nom, ni titre, ni identifiant dans les messages.

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const NOTION_VERSION = '2026-12-01';
const P = { title: 'Titre', status: 'Statut', order: 'Ordre' };
const STATUTS = ['En cours', 'À faire', 'Bloqué']; // ordre de priorité
const MAX_PAGES = 20; // garde-fou : 2000 lignes
const PAUSE_MS = 350;

const OUT_DIR = process.argv[2] ?? 'web/dist/data';
const UA = 'dashboard-maison (affichage personnel)';

const warn = (msg) => console.log(`::warning::Notion : ${msg}`);
const text = (rich) => (rich ?? []).map((t) => t.plain_text).join('').trim();

/** Colonnes attendues présentes dans le schéma d'une base ? */
export const isReadable = (ds) =>
  ds.properties?.[P.title]?.type === 'title' &&
  ['status', 'select'].includes(ds.properties?.[P.status]?.type) &&
  ds.properties?.[P.order]?.type === 'number';

/** pages : lignes cumulées d'un Backlog. Renvoie le projet sans name ni space, ou null s'il n'a plus de tâche ouverte. */
export function toNotionProject(pages) {
  if (!Array.isArray(pages)) throw new Error('réponse Notion illisible');
  const rows = pages.map((pg) => {
    const pr = pg?.properties;
    if (!pr) throw new Error('réponse Notion illisible (propriétés absentes)');
    const status = pr[P.status]?.status?.name ?? pr[P.status]?.select?.name;
    return { status, order: pr[P.order]?.number, title: text(pr[P.title]?.title), url: pg.url };
  });
  if (rows.length && rows.every((r) => !r.status)) throw new Error(`colonne « ${P.status} » vide`);
  const live = rows.filter((r) => r.status !== 'Abandonné');
  const open = live.filter((r) => STATUTS.includes(r.status));
  const ordered = open.filter((r) => typeof r.order === 'number' && r.url);
  if (open.length && !ordered.length) throw new Error(`colonne « ${P.order} » vide sur les tâches ouvertes`);
  if (ordered.length < open.length) warn(`${open.length - ordered.length} tâche(s) ouverte(s) sans « ${P.order} », ignorée(s)`);
  ordered.sort((a, b) => STATUTS.indexOf(a.status) - STATUTS.indexOf(b.status) || a.order - b.order);
  const task = ordered[0];
  if (!task) return null;
  return {
    step: 1 + live.filter((r) => r.order < task.order).length, // rang hors abandonnées : jamais au-delà de total
    total: live.length,
    done: live.filter((r) => r.status === 'Live').length,
    title: task.title || 'Sans titre',
    status: task.status,
    url: task.url,
  };
}

/** projects : NotionProject[] dans le désordre. Renvoie un NotionData. */
export function toNotion(projects, now = new Date()) {
  const sorted = [...projects].sort(
    (a, b) => STATUTS.indexOf(a.status) - STATUTS.indexOf(b.status) || a.name.localeCompare(b.name, 'fr'),
  );
  return { updatedAt: now.toISOString(), projects: sorted };
}

let lastCall = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(token, path, body) {
  const label = path.split('/')[0].split('?')[0]; // sans identifiant : journaux publics
  for (let attempt = 0; ; attempt++) {
    await sleep(Math.max(0, lastCall + PAUSE_MS - Date.now()));
    lastCall = Date.now();
    const res = await fetch(`https://api.notion.com/v1/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'User-Agent': UA, Authorization: `Bearer ${token}`, 'Notion-Version': NOTION_VERSION, 'Content-Type': 'application/json' },
      ...(body && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(20000),
    });
    if (res.ok) return res.json();
    if ((res.status === 429 || res.status === 529) && attempt < 3) {
      const wait = Number(res.headers.get('retry-after') ?? 2 ** attempt);
      if (wait <= 60) {
        await sleep(wait * 1000);
        continue;
      }
    }
    throw Object.assign(new Error(`réponse ${res.status} de api.notion.com (${label})`), { status: res.status });
  }
}

async function paginate(token, path, body) {
  const results = [];
  let cursor;
  for (let i = 0; i < MAX_PAGES; i++) {
    const j = await api(token, path, { ...body, page_size: 100, ...(cursor && { start_cursor: cursor }) });
    if (!Array.isArray(j.results) || j.request_status?.type === 'incomplete') throw new Error('réponse Notion incomplète');
    results.push(...j.results);
    if (!j.has_more || !j.next_cursor) return results;
    cursor = j.next_cursor;
  }
  throw new Error('liste Notion trop longue (pagination coupée)');
}

// Titre de la page qui contient la base ; null si elle n'est pas lisible par la connexion.
async function projectName(token, ds) {
  try {
    let parent = ds.database_parent ?? (await api(token, `databases/${ds.parent.database_id}`)).parent;
    for (let i = 0; i < 6; i++) {
      if (parent?.type === 'page_id') {
        const page = await api(token, `pages/${parent.page_id}`);
        return text(Object.values(page.properties ?? {}).find((p) => p.type === 'title')?.title) || null;
      }
      if (parent?.type === 'database_id') return text((await api(token, `databases/${parent.database_id}`)).title) || null;
      if (parent?.type !== 'block_id') return null; // racine de l'espace
      parent = (await api(token, `blocks/${parent.block_id}`)).parent; // base dans une colonne, un bloc dépliant…
    }
    return null;
  } catch (err) {
    if (err.status === 403 || err.status === 404) return null;
    throw err;
  }
}

/** Interroge chaque espace configuré. Renvoie les NotionProject ; lève une erreur si rien n'est fiable. */
export async function fetchProjects(env) {
  if (!env.NOTION_TOKEN) throw new Error('variable NOTION_TOKEN absente');
  const spaces = [['PERSO', env.NOTION_TOKEN], ['PRO', env.NOTION_TOKEN_PRO]].filter(([, token]) => token);
  const projects = [];
  let readable = 0;
  let unnamed = 0;
  for (const [space, token] of spaces) {
    const found = (await paginate(token, 'search', { query: 'Backlog', filter: { property: 'object', value: 'data_source' } }))
      .filter((ds) => !ds.in_trash && text(ds.title).toLowerCase() === 'backlog');
    // Vérifié par espace : une connexion départagée ne doit pas faire disparaître ses projets en silence.
    if (!found.length) throw new Error(`aucune base « Backlog » visible (${space}) : partager les pages des projets avec la connexion`);
    for (const ds of found) {
      let project;
      try {
        if (!isReadable(ds)) throw new Error(`colonnes « ${Object.values(P).join(' / ')} » absentes ou de mauvais type`);
        const fp = Object.values(P).map((n) => `filter_properties=${encodeURIComponent(n)}`).join('&');
        project = toNotionProject(await paginate(token, `data_sources/${ds.id}/query?${fp}`, {}));
      } catch (err) {
        if (err.status) throw err;
        warn(`un Backlog ${space} ignoré : ${err.message}`);
        continue;
      }
      readable++;
      if (!project) continue;
      let name = await projectName(token, ds);
      if (!name) {
        name = `Projet sans nom ${++unnamed}`;
        warn(`page d'un projet ${space} illisible : partager la page du projet, pas seulement la base`);
      }
      projects.push({ name, space, ...project });
    }
  }
  if (!readable) throw new Error('aucun Backlog lisible');
  return projects;
}

async function main() {
  const data = toNotion(await fetchProjects(process.env));
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(join(OUT_DIR, 'notion.json'), JSON.stringify(data, null, 2));
  console.log(`notion.json écrit (${data.projects.length} projet(s) en cours)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    // L'ancien notion.json reste en ligne.
    console.error('Collecteur Notion en échec :', err.message);
    process.exitCode = 1;
  });
}
