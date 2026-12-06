import type { Recette, RecettesData } from './types';

export const VU_JOURS = 14; // un plat vu depuis moins de 14 jours est écarté
export const PURGE_JOURS = 30; // la mémoire oublie au-delà
export const NB_PLATS = 6;

/** Mémoire des plats affichés : id → date (AAAA-MM-JJ). */
export type Vus = Record<string, string>;
/** Tirage gardé tel quel : semaine ISO, compteur (rejoue l'animation), ids des plats, id (ou null) par extra. */
export interface Tirage { semaine: string; n: number; plats: string[]; extras: (string | null)[] }

const jour = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const ageJours = (iso: string, now: Date) => (Date.parse(jour(now)) - Date.parse(iso)) / 864e5;

/** Semaine ISO « 2026-W50 » (heure locale). */
export function semaineIso(d: Date): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7)); // jeudi de la semaine
  const an = t.getUTCFullYear();
  const sem = Math.ceil(((t.getTime() - Date.UTC(an, 0, 1)) / 864e5 + 1) / 7);
  return `${an}-W${String(sem).padStart(2, '0')}`;
}

/** Hasard reproductible (mulberry32) à partir d'un texte : même semaine, même tirage. */
export function hasardGraine(graine: string): () => number {
  let h = 2166136261;
  for (const c of graine) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Choisit `n` recettes distinctes : d'abord les non vues récemment, puis les vues le plus anciennement. */
export function choisir(pool: Recette[], n: number, vus: Vus, now: Date, rand: () => number, avant: string[] = []): Recette[] {
  const m = [...pool];
  for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
  const recent = (r: Recette) => avant.includes(r.id) || (vus[r.id] !== undefined && ageJours(vus[r.id], now) < VU_JOURS);
  const frais = m.filter((r) => !recent(r));
  if (frais.length >= n) return frais.slice(0, n);
  // Complément : les plus anciennement vus d'abord (ceux d'`avant` comptent comme vus aujourd'hui).
  const date = (r: Recette) => (avant.includes(r.id) ? jour(now) : vus[r.id]);
  const vieux = m.filter(recent).sort((a, b) => date(a).localeCompare(date(b)));
  return [...frais, ...vieux].slice(0, n);
}

/** Nouveau tirage : 6 plats et une recette par extra (null si l'extra est vide). `avant` = ids déjà affichés. */
export function tirer(data: RecettesData, vus: Vus, now: Date, rand: () => number, avant: string[] = [], n = 0): Tirage {
  return {
    semaine: semaineIso(now),
    n,
    plats: choisir(data.plats, NB_PLATS, vus, now, rand, avant).map((r) => r.id),
    extras: data.extras.map((e) => choisir(e.recettes, 1, vus, now, rand, avant)[0]?.id ?? null),
  };
}

/** Ajoute les ids du tirage à la mémoire et oublie ce qui date de plus de 30 jours. */
export function noterVus(vus: Vus, t: Tirage, now: Date): Vus {
  const out: Vus = {};
  for (const [id, d] of Object.entries(vus)) if (ageJours(d, now) <= PURGE_JOURS) out[id] = d;
  for (const id of [...t.plats, ...t.extras]) if (id) out[id] = jour(now);
  return out;
}

/** Vrai si le tirage gardé se retrouve entièrement dans le JSON actuel (saison changée, recette renommée : sinon on retire). */
export function tirageComplet(data: RecettesData, t: Tirage): boolean {
  const ids = new Set(data.plats.map((r) => r.id));
  if (t.plats.filter((id) => ids.has(id)).length < Math.min(NB_PLATS, data.plats.length)) return false;
  return data.extras.every((e, i) => e.recettes.length === 0 || e.recettes.some((r) => r.id === t.extras[i]));
}
