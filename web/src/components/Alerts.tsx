import { useEffect, useState } from 'react';
import { useJson } from '../hooks';
import { BIN_PATH } from '../wasteLogic';
import type { VigilanceAlert, VigilanceData, VigilanceLevel, VigilancePhenomenon } from '../types';

const LABEL: Record<VigilancePhenomenon, string> = {
  vent: 'Vent violent', 'pluie-inondation': 'Pluie-inondation', orages: 'Orages', crues: 'Crues',
  'neige-verglas': 'Neige-verglas', canicule: 'Canicule', 'grand-froid': 'Grand froid', 'vagues-submersion': 'Vagues-submersion',
};
const ICON: Record<VigilancePhenomenon, string> = {
  vent: 'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8',
  'pluie-inondation': 'M6 14a4 4 0 0 1 1-7.9A5 5 0 0 1 17 7a3.5 3.5 0 0 1 0 7zM8 17l-1 3M12 17l-1 3M16 17l-1 3',
  orages: 'M6 13a4 4 0 0 1 1-7.9A5 5 0 0 1 17 6a3.5 3.500 0 0 1 0 7M13 11l-3 5h4l-3 5',
  crues: 'M3 8c3-3 6 3 9 0s6 3 9 0M3 14c3-3 6 3 9 0s6 3 9 0M3 20c3-3 6 3 9 0s6 3 9 0',
  'neige-verglas': 'M12 3v18M4 7.5l16 9M20 7.500l-16 9M9 4l3 2 3-2M9 20l3-2 3 2',
  canicule: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  'grand-froid': 'M12 3v11M9 14a3 3 0 1 0 6 0M12 8h3M12 5h3M4 20h16',
  'vagues-submersion': 'M3 16c3-4 6-4 9 0s6 4 9 0M3 10c3-4 6-4 9 0s6 4 9 0M12 3v4',
};
const RANK: Record<VigilanceLevel, number> = { jaune: 1, orange: 2, rouge: 3 };
const KEY = 'alertes-fermees';
const pad = (n: number) => String(n).padStart(2, '0');

/** Retire les alertes terminées et fusionne J / J1 d'un même phénomène (niveau max, begin min, end max), le plus grave d'abord. */
export function mergeAlerts(alerts: VigilanceAlert[], now: number): VigilanceAlert[] {
  const by = new Map<VigilancePhenomenon, VigilanceAlert>();
  for (const a of alerts) {
    if (Date.parse(a.end) <= now) continue;
    const p = by.get(a.phenomenon);
    if (!p) { by.set(a.phenomenon, { ...a }); continue; }
    const level = RANK[a.level] > RANK[p.level] ? a.level : p.level;
    const begin = a.begin < p.begin ? a.begin : p.begin; // ISO de même fuseau : comparaison de texte suffisante
    by.set(a.phenomenon, { ...p, level, begin, end: a.end > p.end ? a.end : p.end, day: p.day === 'J' || a.day === 'J' ? 'J' : 'J1', id: `${a.phenomenon}-${level}-${begin}` });
  }
  return [...by.values()].sort((x, y) => RANK[y.level] - RANK[x.level]);
}

const readClosed = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };

/** Bandeau de vigilance Météo-France : rien tant qu'il n'y a pas d'alerte visible. */
/** `waste` : alerte « poubelle » (voir wasteAlertText), affichée après les vigilances. */
export function Alerts({ waste = null }: { waste?: { id: string; head: string; text: string } | null }) {
  const { data } = useJson<VigilanceData>('data/vigilance.json', 10 * 60 * 1000);
  const [closed, setClosed] = useState<string[]>(readClosed);
  const [i, setI] = useState(0);

  const vig = data ? mergeAlerts(data.alerts, Date.now()) : [];
  const all = [...vig.map((a) => a.id), ...(waste ? [waste.id] : [])];
  const shown = all.filter((x) => !closed.includes(x));

  // Oublie les fermetures périmées. Les id déchets ne sont pas jugés sur la liste courante (waste.json arrive
  // après vigilance.json : on les effaçait à chaque rafraîchissement) mais sur leur date de collecte.
  const vigKey = vig.map((v) => v.id).join('|');
  useEffect(() => {
    if (!data) return;
    const ids = vigKey ? vigKey.split('|') : [];
    const today = new Date().toLocaleDateString('en-CA');
    setClosed((c) => {
      const kept = c.filter((id) => (id.startsWith('dechets-') ? id.slice(8, 18) >= today : ids.includes(id)));
      if (kept.length === c.length) return c;
      try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* stockage indisponible */ }
      return kept;
    });
  }, [vigKey, data]);

  useEffect(() => {
    // relance aussi le rendu, ce qui masque une alerte dont l'heure de fin passe
    const id = setInterval(() => setI((n) => n + 1), 5000);
    return () => clearInterval(id);
  }, []);

  if (!shown.length) return null;
  const id = shown[i % shown.length];
  const a = vig.find((v) => v.id === id);
  const end = new Date(a?.end ?? 0);
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const endDay = end.toDateString() === new Date().toDateString() ? ''
    : end.toDateString() === tomorrow.toDateString() ? 'demain '
    : `${end.toLocaleDateString('fr-FR', { weekday: 'long' })} `;
  const until = `jusqu'à ${endDay}${pad(end.getHours())}:${pad(end.getMinutes())}`;
  const close = () => {
    const next = [...closed, id];
    setClosed(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* stockage indisponible */ }
  };

  return (
    <section className={`alerts ${a ? a.level : 'dechets'}`} aria-label={a ? 'Vigilance Météo-France' : 'Collecte des déchets'}>
      <svg className="alerts-icon" aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={a ? ICON[a.phenomenon] : BIN_PATH} /></svg>
      <div className="alerts-row" key={id}>
        {a ? (
          <>
            <span className="c alerts-level">VIGILANCE {a.level.toUpperCase()}</span>
            <span className="alerts-text">{LABEL[a.phenomenon]}{a.day === 'J1' && <b className="c"> · DEMAIN</b>} · {until}</span>
          </>
        ) : (
          <>
            <span className="c alerts-level">{waste?.head}</span>
            <span className="alerts-text">{waste?.text}</span>
          </>
        )}
      </div>
      {shown.length > 1 && <span className="c alerts-count" aria-label={`Alerte ${(i % shown.length) + 1} sur ${shown.length}`}>{(i % shown.length) + 1} / {shown.length}</span>}
      <button className="alerts-close" onClick={close} aria-label="Fermer cette alerte">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M5 5l14 14M19 5L5 19" /></svg>
      </button>
    </section>
  );
}
