// Collecteur recettes : Google Sheets (export CSV gviz, tableur partagé par lien, sans clé) → <sortie>/recettes.json
// Doc : https://developers.google.com/chart/interactive/docs/spreadsheets
//       https://developers.google.com/chart/interactive/docs/dev/implementing_data_source (tqx=out:csv)
// Usage : RECETTES_SHEET_ID=… node collectors/recettes.mjs <dossier-de-sortie>
// L'identifiant du tableur n'est jamais écrit dans le code, le JSON ni les messages d'erreur.
// Le dépôt est public : aucun prénom ici, les titres « Pour <Prénom> » sont lus dans les en-têtes du tableur.

import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const SHEET = 'BDD';
const MAX_NOM = 80;

const norm = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();

// Lecteur CSV minimal : guillemets, virgules et retours à la ligne dans une cellule.
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export function saisonDuJour(now = new Date()) {
  const mois = Number(new Intl.DateTimeFormat('en-GB', { month: 'numeric', timeZone: 'Europe/Paris' }).format(now));
  if (mois === 12 || mois <= 2) return 'hiver';
  if (mois <= 5) return 'printemps';
  if (mois <= 8) return 'ete';
  return 'automne';
}

export function toRecettes(csv, now = new Date()) {
  if (/^\s*</.test(csv)) throw new Error('la réponse n\'est pas du CSV (partage du tableur cassé ?)');
  const [head, ...lignes] = parseCsv(csv);
  const cols = (head ?? []).map(norm);
  const col = (nom) => {
    const i = cols.indexOf(nom);
    if (i < 0) throw new Error(`colonne « ${nom} » introuvable dans le tableur`);
    return i;
  };
  const iNom = col('recette'), iPlat = col('plat'), iDessert = col('dessert'), iApero = col('apero');
  const saison = saisonDuJour(now);
  const iSaison = col(saison);
  const queIdx = cols.flatMap((c, i) => (c.startsWith('que ') ? [i] : []));

  const vrai = (l, i) => (l[i] ?? '').trim().toUpperCase() === 'TRUE';
  const rows = lignes.filter((l) => (l[iNom] ?? '').trim() && vrai(l, iSaison));
  const pick = (test) => {
    const vus = new Set();
    return rows
      .filter(test)
      .map((l) => {
        const nom = l[iNom].replace(/\s+/g, ' ').trim().slice(0, MAX_NOM);
        const id = createHash('sha1').update(norm(nom)).digest('hex').slice(0, 8);
        return { id, nom };
      })
      .filter((r) => !vus.has(r.id) && vus.add(r.id))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  };

  const plats = pick((l) => vrai(l, iPlat) && !queIdx.some((i) => vrai(l, i)));
  if (!plats.length) throw new Error('aucun plat pour la saison en cours');
  const extras = [
    ...queIdx.map((i) => ({
      titre: `Pour ${head[i].trim().replace(/^que\s+/i, '')}`,
      recettes: pick((l) => vrai(l, iPlat) && vrai(l, i))
    })),
    { titre: 'Dessert', recettes: pick((l) => vrai(l, iDessert)) },
    { titre: 'Apéro', recettes: pick((l) => vrai(l, iApero)) }
  ];
  return { updatedAt: now.toISOString(), saison, plats, extras };
}

async function main() {
  const id = process.env.RECETTES_SHEET_ID?.trim();
  if (!id) throw new Error('variable RECETTES_SHEET_ID absente');
  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/gviz/tq?tqx=out:csv&sheet=${SHEET}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'dashboard-maison (github.com/Th1baut/dashboard)' },
    signal: AbortSignal.timeout(20000)
  });
  // Pas d'URL ni de corps dans le message : l'identifiant ne doit pas fuiter.
  if (!res.ok) throw new Error(`Google Sheets a répondu ${res.status}`);
  const data = toRecettes(await res.text());
  const dir = process.argv[2] ?? 'web/dist/data';
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'recettes.json'), JSON.stringify(data, null, 2));
  console.log(`recettes.json écrit (${data.saison}, ${data.plats.length} plats, ${data.extras.length} extras)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((err) => {
    console.error('Collecteur recettes en échec :', err.message);
    process.exitCode = 1;
  });
}
