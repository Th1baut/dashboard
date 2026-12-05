// Collecteur vigilance Météo-France (Charente-Maritime) → <sortie>/vigilance.json
// Doc : https://confluence-meteofrance.atlassian.net/wiki/spaces/OpenDataMeteoFrance/pages/854065168/API+Bulletin+Vigilance
//       https://portail-api.meteofrance.fr (jeton OAuth2 client_credentials, 60 appels/min, licence Etalab 2.0)
// Usage : METEOFRANCE_APPLICATION_ID=… node collectors/vigilance.mjs <dossier-de-sortie>
// Un jeton + une carte par exécution. Ni le secret ni le jeton ne sont jamais affichés.

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT_DIR = process.argv[2] ?? 'web/dist/data';
const TOKEN_URL = 'https://portail-api.meteofrance.fr/token';
const CARTE_URL = 'https://public-api.meteofrance.fr/public/DPVigilance/v1/cartevigilance/encours';
const UA = 'dashboard-maison (affichage personnel)';
const DEPARTMENT = '17';
const DOMAINS = ['17', '1710']; // département + littoral (porte les vagues-submersion)

// Codes à reconfirmer sur le Swagger du portail ; 6 = canicule, 8 = avalanches (non retenu).
const PHENOMENA = { 1: 'vent', 2: 'pluie-inondation', 3: 'orages', 4: 'crues', 5: 'neige-verglas', 6: 'canicule', 7: 'grand-froid', 9: 'vagues-submersion' };
const LEVELS = { 2: 'jaune', 3: 'orange', 4: 'rouge' }; // 1 = vert : ignoré
const DAYS = ['J', 'J1'];

/** bulletin : JSON de cartevigilance/encours. Lève une erreur si la structure n'est pas celle attendue. */
export function toVigilance(bulletin, now = new Date()) {
  const product = bulletin?.product;
  const bulletinAt = bulletin?.meta?.product_datetime ?? product?.meta?.product_datetime;
  if (!Array.isArray(product?.periods) || !bulletinAt) throw new Error('bulletin illisible (periods ou product_datetime absents)');

  const alerts = new Map();
  for (const period of product.periods) {
    if (!DAYS.includes(period.echeance)) continue;
    for (const dom of period.timelaps?.domain_ids ?? []) {
      if (!DOMAINS.includes(String(dom.domain_id))) continue;
      for (const ph of dom.phenomenon_items ?? []) {
        const phenomenon = PHENOMENA[Number(ph.phenomenon_id)];
        if (!phenomenon) continue;
        const items = (ph.timelaps_items ?? []).filter((t) => Number(t.color_id) >= 2);
        if (items.length === 0) continue;
        const color = Math.min(4, Math.max(...items.map((t) => Number(t.color_id))));
        const times = (key) => items.map((t) => new Date(t[key]).getTime());
        const [begin, end] = [Math.min(...times('begin_time')), Math.max(...times('end_time'))];
        if (Number.isNaN(begin) || Number.isNaN(end)) throw new Error(`dates illisibles pour le phénomène ${ph.phenomenon_id}`);
        const level = LEVELS[color];
        const b = new Date(begin).toISOString();
        const id = `${phenomenon}-${level}-${b}`;
        alerts.set(id, { id, phenomenon, level, day: period.echeance, begin: b, end: new Date(end).toISOString() });
      }
    }
  }
  const rang = (a) => Object.values(LEVELS).indexOf(a.level);
  const sorted = [...alerts.values()].sort((a, b) => rang(b) - rang(a) || a.day.localeCompare(b.day) || a.begin.localeCompare(b.begin));
  return { updatedAt: now.toISOString(), bulletinAt: new Date(bulletinAt).toISOString(), department: DEPARTMENT, alerts: sorted };
}

async function getJson(url, init) {
  const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...init.headers }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`réponse ${res.status} de ${new URL(url).host}`);
  return res.json();
}

async function main() {
  const appId = process.env.METEOFRANCE_APPLICATION_ID;
  if (!appId) throw new Error('variable METEOFRANCE_APPLICATION_ID absente');
  const jeton = await getJson(TOKEN_URL, {
    method: 'POST',
    headers: { Authorization: `Basic ${appId}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials'
  });
  if (!jeton.access_token) throw new Error('jeton absent de la réponse');
  const data = toVigilance(await getJson(CARTE_URL, { headers: { Authorization: `Bearer ${jeton.access_token}` } }));
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(join(OUT_DIR, 'vigilance.json'), JSON.stringify(data, null, 2));
  console.log(`vigilance.json écrit (${data.alerts.length} alerte(s), bulletin du ${data.bulletinAt})`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    // L'ancien vigilance.json reste en ligne.
    console.error('Collecteur vigilance en échec :', err.message);
    process.exitCode = 1;
  });
}
