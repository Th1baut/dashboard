import { useEffect, useRef, useState } from 'react';
import { useJson, useNow, useTelex } from '../hooks';
import { isStale, staleLabel, STALE_FAST_H } from '../stale';
import type { PressData, PressSource } from '../types';
import { Directive } from './Panel';

const SOURCES: Record<PressSource, [string, string]> = { lemonde: ['MONDE', 'Le Monde'], asi: ['ASI', 'Arrêt sur images'], lesjours: ['JOURS', 'Les Jours'] };
const HIGHLIGHT_MS = 8000;
const pad = (n: number) => String(n).padStart(2, '0');

/** Revue de presse : titres en lien, les nouveaux glissent en haut et restent surlignés quelques secondes. */
export function Press() {
  const { data, error, reload } = useJson<PressData>('data/press.json', 5 * 60 * 1000);
  const now = useNow();
  const seen = useRef<Set<string> | null>(null);
  const timers = useRef<number[]>([]);
  const listRef = useRef<HTMLUListElement>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (!data) return;
    const ids = data.items.map((i) => i.id);
    if (seen.current) {
      const added = ids.filter((id) => !seen.current!.has(id));
      if (added.length) {
        setFresh((f) => new Set([...f, ...added]));
        timers.current.push(window.setTimeout(() => setFresh((f) => new Set([...f].filter((id) => !added.includes(id)))), HIGHLIGHT_MS));
      }
    }
    seen.current = new Set(ids);
  }, [data]);

  // Effet télex (voir useTelex) : une seule ligne défile à la fois, seulement si son titre déborde.
  const key = data?.items.map((i) => i.id).join('|');
  const active = useTelex(listRef, '.press-title', key);

  // Tourniquet MONDE, ASI, JOURS : sinon Le Monde (bien plus prolifique) occupe tout le haut de la liste.
  const labels: Record<PressSource, [string, string]> = data?.sources
    ? Object.fromEntries(Object.entries(data.sources).map(([id, s]) => [id, [s.court, s.nom]]))
    : SOURCES;
  const groups = Object.keys(labels).map((src) =>
    (data?.items ?? []).filter((i) => i.source === src && /^https?:\/\//.test(i.url)).sort((x, y) => y.publishedAt.localeCompare(x.publishedAt)));
  const items = Array.from({ length: Math.max(0, ...groups.map((g) => g.length)) }, (_, n) => groups.map((g) => g[n])).flat().filter(Boolean);
  const up = data ? new Date(data.updatedAt) : null;
  const label = !error ? 'EN DIRECT' : up ? `HORS LIGNE · MAJ ${pad(up.getHours())}:${pad(up.getMinutes())}` : 'HORS LIGNE';

  return (
    <section className="panel panel-light press" aria-label="Revue de presse">
      <Directive stale={data && isStale(data.updatedAt, now, STALE_FAST_H) ? staleLabel(data.updatedAt) : null} update onUpdate={reload}>REVUE DE PRESSE</Directive>
      <div className="panel-head">
        <span className="c press-live"><span className={error ? 'live off' : 'live'} />{label}</span>
      </div>
      {!data && <p className="press-empty">{error ? 'Revue de presse indisponible pour le moment.' : 'Chargement…'}</p>}
      {data && items.length === 0 && <p className="press-empty">Aucun titre pour le moment.</p>}
      {items.length > 0 && (
        <ul className="press-list" ref={listRef}>
          {items.map((it, n) => (
            <li key={it.id} className={fresh.has(it.id) ? 'press-item new' : 'press-item'}>
              <a href={it.url} target="_blank" rel="noopener noreferrer">
                <abbr className={`press-src c ${it.source}`} title={labels[it.source]?.[1]}>{labels[it.source]?.[0] ?? it.source.toUpperCase()}</abbr>
                <span className={active.has(n) ? 'press-title run' : 'press-title'}>{it.title}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
