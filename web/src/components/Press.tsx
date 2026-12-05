import { useEffect, useRef, useState } from 'react';
import { useJson } from '../hooks';
import type { PressData, PressSource } from '../types';
import { Directive } from './Panel';

const SOURCES: Record<PressSource, [string, string]> = { lemonde: ['MONDE', 'Le Monde'], asi: ['ASI', 'Arrêt sur images'], lesjours: ['JOURS', 'Les Jours'] };
const SPEED = 40; // px/s
const PAUSE_MS = 1500;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const HIGHLIGHT_MS = 8000;
const pad = (n: number) => String(n).padStart(2, '0');

/** Revue de presse : titres en lien, les nouveaux glissent en haut et restent surlignés quelques secondes. */
export function Press() {
  const { data, error } = useJson<PressData>('data/press.json', 5 * 60 * 1000);
  const seen = useRef<Set<string> | null>(null);
  const timers = useRef<number[]>([]);
  const listRef = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(-1);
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

  // Effet télex : une seule ligne défile à la fois, seulement si son titre déborde.
  const key = data?.items.map((i) => i.id).join('|');
  useEffect(() => {
    if (!key || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let stop = false;
    let cur: HTMLElement | null = null;
    const wait = (ms: number) => sleep(ms);
    const scroll = (el: HTMLElement) => new Promise<void>((done) => {
      const max = el.scrollWidth - el.clientWidth;
      const t0 = performance.now();
      const step = (t: number) => {
        if (stop) return done();
        el.scrollLeft = Math.min(max, ((t - t0) / 1000) * SPEED);
        if (el.scrollLeft < max - 0.5) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
    (async () => {
      await wait(PAUSE_MS);
      if (stop) return;
      while (!stop) {
        const els = Array.from(listRef.current?.querySelectorAll<HTMLElement>('.press-title') ?? []);
        const over = els.map((el, i) => (el.scrollWidth > el.clientWidth + 1 ? i : -1)).filter((i) => i >= 0);
        if (!over.length) { await wait(5000); continue; }
        for (const i of over) {
          if (stop) return;
          cur = els[i];
          setActive(i);
          await wait(PAUSE_MS);
          if (stop) return;
          await scroll(els[i]);
          if (stop) return;
          await wait(PAUSE_MS);
          if (stop) return;
          els[i].scrollLeft = 0;
          setActive(-1);
        }
      }
    })();
    return () => { stop = true; if (cur) cur.scrollLeft = 0; setActive(-1); };
  }, [key]);

  // Tourniquet MONDE, ASI, JOURS : sinon Le Monde (bien plus prolifique) occupe tout le haut de la liste.
  const groups = (Object.keys(SOURCES) as PressSource[]).map((src) =>
    (data?.items ?? []).filter((i) => i.source === src && /^https?:\/\//.test(i.url)).sort((x, y) => y.publishedAt.localeCompare(x.publishedAt)));
  const items = Array.from({ length: Math.max(0, ...groups.map((g) => g.length)) }, (_, n) => groups.map((g) => g[n])).flat().filter(Boolean);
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
        <ul className="press-list" ref={listRef}>
          {items.map((it, n) => (
            <li key={it.id} className={fresh.has(it.id) ? 'press-item new' : 'press-item'}>
              <a href={it.url} target="_blank" rel="noopener noreferrer">
                <abbr className={`press-src c ${it.source}`} title={SOURCES[it.source]?.[1]}>{SOURCES[it.source]?.[0] ?? it.source}</abbr>
                <span className={n === active ? 'press-title run' : 'press-title'}>{it.title}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
