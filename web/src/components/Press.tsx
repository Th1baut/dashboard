import { useEffect, useRef, useState } from 'react';
import { useJson } from '../hooks';
import type { PressData, PressSource } from '../types';
import { Directive } from './Panel';

const SOURCES: Record<PressSource, string> = { lemonde: 'LE MONDE', asi: 'ARRÊT SUR IMAGES', lesjours: 'LES JOURS' };
const HIGHLIGHT_MS = 8000;
const pad = (n: number) => String(n).padStart(2, '0');

/** Revue de presse : titres en lien, les nouveaux glissent en haut et restent surlignés quelques secondes. */
export function Press() {
  const { data, error } = useJson<PressData>('data/press.json', 5 * 60 * 1000);
  const seen = useRef<Set<string> | null>(null);
  const timers = useRef<number[]>([]);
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

  const items = data?.items.filter((i) => /^https?:\/\//.test(i.url)) ?? [];
  const up = data ? new Date(data.updatedAt) : null;
  const label = !error ? 'EN DIRECT' : up ? `HORS LIGNE · MAJ ${pad(up.getHours())}:${pad(up.getMinutes())}` : 'HORS LIGNE';

  return (
    <section className="panel panel-light press" aria-label="Revue de presse">
      <Directive>DIRECTIVE : REVUE DE PRESSE</Directive>
      <div className="panel-head">
        <span className="c press-live"><span className={error ? 'live off' : 'live'} />{label}</span>
      </div>
      {!data && <p className="press-empty">{error ? 'Revue de presse indisponible pour le moment.' : 'Chargement…'}</p>}
      {data && items.length === 0 && <p className="press-empty">Aucun titre pour le moment.</p>}
      {items.length > 0 && (
        <ul className="press-list">
          {items.map((it) => (
            <li key={it.id} className={fresh.has(it.id) ? 'press-item new' : 'press-item'}>
              <a href={it.url} target="_blank" rel="noopener noreferrer">
                <span className={`press-src c ${it.source}`}>{SOURCES[it.source] ?? it.source}</span>
                <span className="press-title">{it.title}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
