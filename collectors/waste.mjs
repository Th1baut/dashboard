// Collecteur déchets, secteur Aytré (agglo de La Rochelle) → <sortie>/waste.json
// Doc : https://opendata.agglo-larochelle.fr/visualisation/information/?id=dechet_-_secteur_de_collecte
//       https://www.data.gouv.fr/datasets/dechet-secteur-de-collecte (Licence Ouverte, sans clé ni compte)
// Usage : node collectors/waste.mjs <dossier-de-sortie>
// Un seul appel par exécution. Aucune adresse : le secteur est celui de toute la commune.

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT_DIR = process.argv[2] ?? 'web/dist/data';
const UA = 'dashboard-maison (affichage personnel)';
const SECTOR = 'Aytré'; // réglage : déplacé plus tard dans config/reglages.json
const DAYS_AHEAD = 14; // réglage : idem (aujourd'hui compris)
const TZ = 'Europe/Paris'; // le serveur tourne en UTC
const URL_API =
  'https://opendata.agglo-larochelle.fr/d4c/api/records/1.0/search/?dataset=dechet_-_secteur_de_collecte' +
  `&q=${encodeURIComponent(SECTOR)}&rows=50&fields=collecte_type,secteur_id,secteur_nom,periode_debut,periode_fin,periode_nom,jour,semaine_parite,heure_debut,heure_fin`;

const KINDS = { 'Ordures ménagères': 'ordures', 'Emballages recyclables': 'emballages' };
const WEEKDAYS = { Dimanche: 0, Lundi: 1, Mardi: 2, Mercredi: 3, Jeudi: 4, Vendredi: 5, Samedi: 6 };
const FIXED_HOLIDAYS = ['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'];

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

/** Date du jour à Paris, en « minuit UTC » de ce jour civil (pour calculer sans fuseau). */
function parisToday(now) {
  return new Date(new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now) + 'T00:00:00Z');
}

/** Numéro de semaine ISO (le jeudi de la semaine donne l'année et le rang). */
export function isoWeek(d) {
  const thu = addDays(d, 4 - (d.getUTCDay() || 7));
  const jan1 = Date.UTC(thu.getUTCFullYear(), 0, 1);
  return Math.floor((thu.getTime() - jan1) / (7 * 86400000)) + 1;
}

function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

export function isHoliday(d) {
  const y = d.getUTCFullYear(), s = iso(d);
  if (FIXED_HOLIDAYS.includes(s.slice(5))) return true;
  const p = easter(y);
  return [1, 39, 50].some((n) => iso(addDays(p, n)) === s); // lundi de Pâques, Ascension, lundi de Pentecôte
}

/** response : JSON de l'API des records (recherche « Aytré »). Lève une erreur si aucune règle du secteur. */
export function toWaste(response, now = new Date()) {
  const rules = (response?.records ?? []).map((r) => r.fields).filter((f) => f?.secteur_nom === SECTOR);
  if (rules.length === 0) throw new Error(`aucune règle de collecte pour le secteur ${SECTOR}`);
  for (const f of rules) {
    if (!KINDS[f.collecte_type] || !(f.jour in WEEKDAYS) || !['Paire', 'Impaire', 'Les deux'].includes(f.semaine_parite) || !f.periode_debut || !f.periode_fin || !f.heure_debut || !f.heure_fin) {
      throw new Error(`règle illisible : ${JSON.stringify(f)}`);
    }
  }
  const today = parisToday(now);
  const pickups = [];
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const d = addDays(today, i), date = iso(d), even = isoWeek(d) % 2 === 0;
    for (const f of rules) {
      if (WEEKDAYS[f.jour] !== d.getUTCDay() || date < f.periode_debut || date > f.periode_fin) continue;
      if (f.semaine_parite === 'Paire' && !even) continue;
      if (f.semaine_parite === 'Impaire' && even) continue;
      pickups.push({ kind: KINDS[f.collecte_type], date, from: f.heure_debut.slice(0, 5), to: f.heure_fin.slice(0, 5), ...(isHoliday(d) && { holiday: true }) });
    }
  }
  pickups.sort((a, b) => a.date.localeCompare(b.date) || a.from.localeCompare(b.from));
  const knownUntil = rules.map((f) => f.periode_fin).sort().at(-1);
  return { updatedAt: now.toISOString(), sector: SECTOR, pickups, knownUntil };
}

async function main() {
  const res = await fetch(URL_API, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`réponse ${res.status} de ${new URL(URL_API).host}`);
  const data = toWaste(await res.json());
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(join(OUT_DIR, 'waste.json'), JSON.stringify(data, null, 2));
  console.log(`waste.json écrit (${data.pickups.length} passage(s), règles connues jusqu'au ${data.knownUntil})`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    // L'ancien waste.json reste en ligne.
    console.error('Collecteur déchets en échec :', err.message);
    process.exitCode = 1;
  });
}
