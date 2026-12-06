import { useEffect, useState } from 'react';
import { useJson, useNow } from '../hooks';
import { isStale, staleLabel, STALE_STEAM_H } from '../stale';
import type { SteamData } from '../types';
import { Directive } from './Panel';

const ROTATE_MS = 4000;
const eur = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Carrousel Steam : jeux de la wishlist au plus bas historique. Invisible s'il n'y a rien à montrer. */
export function Steam() {
  const { data } = useJson<SteamData>('data/steam.json', 30 * 60 * 1000);
  const now = useNow();
  const [cur, setCur] = useState(0);
  const [paused, setPaused] = useState(false);
  const deals = (data?.deals ?? []).filter((d) => /^https:\/\/store\.steampowered\.com\//.test(d.url));
  const n = deals.length;

  // Rotation auto : coupée si un seul jeu, au survol souris/focus, et avec prefers-reduced-motion (navigation par les traits).
  // Dépend de `cur` : toucher un trait relance un compte à rebours complet de 4 s.
  useEffect(() => {
    if (n < 2 || paused || calm()) return;
    const id = setTimeout(() => setCur((c) => (c + 1) % n), ROTATE_MS);
    return () => clearTimeout(id);
  }, [n, paused, cur]);

  if (n === 0) return null;
  const at = Math.min(cur, n - 1);

  return (
    <section
      className="steam"
      aria-label="Jeux Steam au plus bas historique"
      // Pause au survol réservée à la souris : sur iPad, le « mouseleave » n'arrive jamais et la rotation resterait figée.
      onPointerEnter={(e) => e.pointerType === 'mouse' && setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Directive stale={data && isStale(data.updatedAt, now, STALE_STEAM_H) ? staleLabel(data.updatedAt) : null}>STEAM</Directive>
      <div className="steam-view">
        <ul className="steam-track" style={{ transform: `translateX(-${at * 100}%)` }}>
          {deals.map((d, i) => (
            <li key={d.appid} className="steam-slide" aria-hidden={i !== at}>
              <a href={d.url} target="_blank" rel="noopener noreferrer" tabIndex={i === at ? 0 : -1}>
                <img src={d.image} alt="" onError={(e) => (e.currentTarget.style.display = 'none')} />
                <span className="steam-body">
                  <span className="steam-title">{d.title}</span>
                  <span className="steam-price c">
                    <b className="steam-cut">-{d.cut}%</b>
                    <b>{eur(d.price)}</b>
                    <s>{eur(d.regular)}</s>
                  </span>
                  <span className="steam-low c">PLUS BAS HISTORIQUE · {eur(d.historyLow)}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
      {n > 1 && (
        <div className="steam-dots">
          {deals.map((d, i) => (
            <button key={d.appid} type="button" className={i === at ? 'on' : ''} aria-label={`Jeu ${i + 1} sur ${n} : ${d.title}`} aria-current={i === at} onClick={() => setCur(i)}>
              <span />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
