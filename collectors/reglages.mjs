// Réglages : config/reglages.json (édité à la main, dépôt PUBLIC : rien de privé dedans).
// Module importé par les autres collecteurs (lireReglages) et collecteur → <sortie>/reglages.json.
// Usage : node collectors/reglages.mjs <dossier-de-sortie>
// Pas de valeurs de repli : un fichier cassé fait échouer les tests (reglages.test.mjs) puis le collecteur.

import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const FICHIER = new URL('../config/reglages.json', import.meta.url);
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;

const entier = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

/** Renvoie la liste des problèmes (vide si le fichier est correct). */
export function verifier(r) {
  const e = [];
  const j = r?.presse?.journaux;
  if (!Array.isArray(j) || j.length < 1 || j.length > 10) e.push('presse.journaux : 1 à 10 journaux attendus');
  else {
    const ids = new Set();
    j.forEach((x, i) => {
      const p = `presse.journaux[${i}]`;
      if (typeof x?.id !== 'string' || !/^[a-z0-9-]+$/.test(x.id)) e.push(`${p}.id : minuscules, chiffres et tirets seulement`);
      else if (ids.has(x.id)) e.push(`${p}.id : « ${x.id} » en double`);
      else ids.add(x.id);
      for (const k of ['nom', 'court']) if (typeof x?.[k] !== 'string' || !x[k].trim()) e.push(`${p}.${k} : texte attendu`);
      if (typeof x?.url !== 'string' || !x.url.startsWith('https://') || !URL.canParse(x.url)) e.push(`${p}.url : adresse https attendue`);
      if (x?.max !== undefined && !entier(x.max, 1, 15)) e.push(`${p}.max : entier de 1 à 15`);
    });
  }
  const b = r?.bluesky;
  if (!entier(b?.fenetreHeures, 1, 24)) e.push('bluesky.fenetreHeures : entier de 1 à 24');
  if (!entier(b?.top, 1, 5)) e.push('bluesky.top : entier de 1 à 5 (au-delà, le bloc déborde)');
  if (!Array.isArray(b?.prioritaires) || !b.prioritaires.every((h) => typeof h === 'string' && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(h)))
    e.push('bluesky.prioritaires : liste de handles (ex. « nom.bsky.social »)');
  const m = r?.modes;
  if (![m?.matin, m?.journee, m?.soir].every((h) => entier(h, 0, 23)) || !(m.matin < m.journee && m.journee < m.soir))
    e.push('modes : heures entières de 0 à 23, avec matin < journee < soir');
  const c = r?.collecte;
  if (typeof c?.secteur !== 'string' || !c.secteur.trim()) e.push('collecte.secteur : texte attendu');
  if (!entier(c?.joursAffiches, 1, 60)) e.push('collecte.joursAffiches : entier de 1 à 60');
  if (!Array.isArray(c?.secours)) e.push('collecte.secours : liste attendue');
  else
    c.secours.forEach((s, i) => {
      const p = `collecte.secours[${i}]`;
      if (!['ordures', 'emballages'].includes(s?.bac)) e.push(`${p}.bac : ordures ou emballages`);
      if (!JOURS.includes(s?.jour)) e.push(`${p}.jour : lundi à dimanche`);
      if (!['paires', 'impaires', 'toutes'].includes(s?.semaines)) e.push(`${p}.semaines : paires, impaires ou toutes`);
      for (const k of ['de', 'a']) if (!HEURE.test(s?.[k] ?? '')) e.push(`${p}.${k} : heure au format HH:MM`);
    });
  return e;
}

/** Lit et vérifie le fichier ; lève une erreur claire s'il manque ou est mal écrit. */
export function lireReglages() {
  let r;
  try {
    r = JSON.parse(readFileSync(FICHIER, 'utf8'));
  } catch (err) {
    throw new Error(`config/reglages.json illisible : ${err.message}`);
  }
  const e = verifier(r);
  if (e.length) throw new Error(`config/reglages.json incorrect :\n- ${e.join('\n- ')}`);
  return r;
}

export function toReglages(r, now = new Date()) {
  return { updatedAt: now.toISOString(), ...r };
}

async function main() {
  const outDir = process.argv[2] ?? 'web/dist/data';
  const data = toReglages(lireReglages());
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, 'reglages.json'), JSON.stringify(data, null, 2));
  console.log('reglages.json écrit');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error('Collecteur réglages en échec :', err.message);
    process.exitCode = 1;
  });
}
