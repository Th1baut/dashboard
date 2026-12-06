import { useCallback, useEffect, useState } from 'react';
import { useJson } from '../hooks';
import type { Recette, RecettesData } from '../types';
import { Directive } from './Panel';
import { hasardGraine, noterVus, semaineIso, tirageComplet, tirer, type Tirage, type Vus } from '../recettesLogic';
import { isStale, staleLabel, STALE_STEAM_H } from '../stale';

const REFRESH_MS = 30 * 60 * 1000;
const CLE_VUS = 'recettes.vus';
const CLE_TIRAGE = 'recettes.tirage';

// localStorage peut être illisible (mode privé, quota) : on tire quand même.
function lire<T>(cle: string): T | null {
  try { return JSON.parse(localStorage.getItem(cle) ?? 'null') as T | null; } catch { return null; }
}
function ecrire(cle: string, v: unknown) {
  try { localStorage.setItem(cle, JSON.stringify(v)); } catch { /* sans mémoire, on continue */ }
}
const tirageValide = (t: Tirage | null): t is Tirage => !!t && typeof t.semaine === 'string' && Array.isArray(t.plats) && Array.isArray(t.extras);

const Nom = ({ r }: { r: Recette }) => r.lien
  ? <a className="repas-nom" href={r.lien} target="_blank" rel="noopener noreferrer">{r.nom}</a>
  : <span className="repas-nom">{r.nom}</span>;

/** Bloc REPAS : 6 plats et un extra par catégorie, tirés sur place (aucun appel réseau pour « D'autres »). */
export function Repas({ now }: { now: Date }) {
  const { data, error } = useJson<RecettesData>('data/recettes.json', REFRESH_MS);
  const [t, setT] = useState<Tirage | null>(null);
  const semaine = semaineIso(now);

  const appliquer = useCallback((nouveau: Tirage) => {
    ecrire(CLE_TIRAGE, nouveau);
    ecrire(CLE_VUS, noterVus(lire<Vus>(CLE_VUS) ?? {}, nouveau, new Date()));
    setT(nouveau);
  }, []);

  // Chaque lundi (nouvelle semaine ISO), ou au premier affichage : même tirage toute la semaine.
  useEffect(() => {
    if (!data) return;
    if (t && t.semaine === semaine && tirageComplet(data, t)) return;
    const gardé = lire<Tirage>(CLE_TIRAGE);
    if (tirageValide(gardé) && gardé.semaine === semaine && tirageComplet(data, gardé)) { setT(gardé); return; }
    appliquer(tirer(data, lire<Vus>(CLE_VUS) ?? {}, now, hasardGraine(semaine), gardé?.plats ?? [], (gardé?.n ?? 0) + 1));
  }, [data, semaine, t, now, appliquer]);

  const autres = () => {
    if (!data || !t) return;
    appliquer(tirer(data, lire<Vus>(CLE_VUS) ?? {}, now, Math.random, [...t.plats, ...t.extras.filter((x): x is string => !!x)], t.n + 1));
  };

  const pastille = data && isStale(data.updatedAt, now, STALE_STEAM_H) ? staleLabel(data.updatedAt) : null;
  const parId = new Map<string, Recette>();
  data?.plats.forEach((r) => parId.set(r.id, r));
  data?.extras.forEach((e) => e.recettes.forEach((r) => parId.set(r.id, r)));
  const plats = (t?.plats ?? []).map((id) => parId.get(id)).filter((r): r is Recette => !!r);
  const extras = (data?.extras ?? []).map((e, i) => ({ titre: e.titre, r: t?.extras[i] ? parId.get(t.extras[i]!) : undefined })).filter((e) => e.r);

  return (
    <main className="panel panel-dark repas pagein" aria-label="Repas">
      <div className="repas-head">
        <Directive stale={pastille}>REPAS</Directive>
        <button type="button" className="ag-btn ag-btn-main repas-btn" onClick={autres} disabled={!t} aria-label="D’autres idées de repas">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12a8 8 0 0 0-14-5.3L4 9M4 4v5h5M4 12a8 8 0 0 0 14 5.3L20 15M20 20v-5h-5" /></svg>
          <span className="c">D’AUTRES</span>
        </button>
      </div>
      {!data || !t ? (
        <p className="repas-msg">{error ? 'Recettes indisponibles pour le moment.' : 'Chargement…'}</p>
      ) : plats.length === 0 && extras.length === 0 ? (
        <p className="repas-msg">Aucune recette de saison pour le moment.</p>
      ) : (
        <div className="repas-corps" key={t.n}>
          <ul className="repas-plats">
            {plats.map((r, i) => (
              <li key={r.id} className="repas-carte" style={{ animationDelay: `${i * 140}ms` }}><Nom r={r} /></li>
            ))}
          </ul>
          <ul className="repas-extras">
            {extras.map((e, i) => (
              <li key={e.titre + i} className="repas-carte repas-extra" style={{ animationDelay: `${(plats.length + i) * 140}ms` }}>
                <span className="c repas-titre">{e.titre}</span>
                <Nom r={e.r!} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </main>
  );
}
