import { useEffect, useRef, useState } from 'react';
import { useJson, useNow, useTelex } from '../hooks';
import { isStale, staleLabel, STALE_FAST_H } from '../stale';
import type { BlueskyData, BlueskyPost } from '../types';
import { Directive } from './Panel';

const HIGHLIGHT_MS = 8000;
const pad = (n: number) => String(n).padStart(2, '0');

function ago(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (Number.isNaN(min)) return '';
  if (min < 60) return `il y a ${min} min`;
  return `il y a ${Math.round(min / 60)} h`;
}

const icon = { 'aria-hidden': true, width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** Top 5 Bluesky : les nouveaux messages glissent en haut, toucher un message ouvre Bluesky. */
export function Bluesky() {
  const { data, error, reload } = useJson<BlueskyData>('data/bluesky.json', 5 * 60 * 1000);
  const now = useNow();
  const seen = useRef<Set<string> | null>(null);
  const timers = useRef<number[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (!data) return;
    const ids = [...(data.followed ?? []), ...data.posts].map((p) => p.uri);
    if (seen.current) {
      const added = ids.filter((id) => !seen.current!.has(id));
      if (added.length) {
        setFresh((f) => new Set([...f, ...added]));
        timers.current.push(window.setTimeout(() => setFresh((f) => new Set([...f].filter((id) => !added.includes(id)))), HIGHLIGHT_MS));
      }
    }
    seen.current = new Set(ids);
  }, [data]);

  const valid = (list?: BlueskyPost[]) => (list ?? []).filter((p) => /^https:\/\/bsky\.app\//.test(p.url));
  const groups = [
    { title: 'POPULAIRES DANS MON FIL', posts: valid(data?.posts) },
    { title: 'MEILLEURS REBLOUSKES', posts: valid(data?.followed) }
  ].filter((g) => g.posts.length > 0);
  const all = groups.flatMap((g) => g.posts);
  const active = useTelex(listRef, '.press-title', all.map((p) => p.uri).join('|') || undefined);
  const up = data ? new Date(data.updatedAt) : null;
  const label = !error ? (data ? 'EN DIRECT' : 'CHARGEMENT') : up ? `HORS LIGNE · MAJ ${pad(up.getHours())}:${pad(up.getMinutes())}` : 'HORS LIGNE';

  return (
    <section className="panel panel-dark bsky" aria-label="Bluesky, top 5">
      <Directive stale={data && isStale(data.updatedAt, now, STALE_FAST_H) ? staleLabel(data.updatedAt) : null} update onUpdate={reload}>BLUESKY · TOP {data?.top ?? 5}</Directive>
      <div className="panel-head">
        <span className="c bsky-sub"><span className={error ? 'live off' : 'live'} />{label}</span>
        <span className="c bsky-sub">{data ? `${data.windowHours} DERNIÈRES HEURES` : 'ABONNEMENTS'}</span>
      </div>
      {!data && <p className="bsky-empty">{error ? 'Bluesky indisponible pour le moment.' : 'Chargement…'}</p>}
      {data && all.length === 0 && <p className="bsky-empty">Rien de marquant ces {data.windowHours} dernières heures.</p>}
      {all.length > 0 && (
        <div className="bsky-scroll" ref={listRef}>
        {groups.map((g, gi) => {
          const offset = groups.slice(0, gi).reduce((s, x) => s + x.posts.length, 0);
          return (
        <div key={g.title}>
        <h3 className="c bsky-group">{g.title}</h3>
        <ol className="bsky-list">
          {g.posts.map((p, n) => (
            <li key={p.uri} className={fresh.has(p.uri) ? 'bsky-item new' : 'bsky-item'}>
              <a href={p.url} target="_blank" rel="noopener noreferrer">
                <span className="bsky-rank c"><span className="sr-only">rang </span>{n + 1}</span>
                <span className="bsky-body">
                  <span className="bsky-meta">
                    <span className="bsky-who"><b className="c">{p.authorName}</b> {ago(p.createdAt)}</span>
                  <span className="bsky-stats c">
                    <span><svg {...icon}><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" /></svg>{p.likes}<span className="sr-only"> j’aime</span></span>
                    <span><svg {...icon}><path d="M17 3l4 4-4 4" /><path d="M3 11V9a2 2 0 0 1 2-2h16" /><path d="M7 21l-4-4 4-4" /><path d="M21 13v2a2 2 0 0 1-2 2H3" /></svg>{p.reposts}<span className="sr-only"> republications</span></span>
                  </span>
                  </span>
                  <span className={active.has(offset + n) ? 'press-title bsky-text run' : 'press-title bsky-text'}>{p.text}</span>
                </span>
              </a>
            </li>
          ))}
        </ol>
        </div>
          );
        })}
        </div>
      )}
    </section>
  );
}
