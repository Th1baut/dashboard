import { useEffect, useState, type RefObject } from 'react';

/** Heure courante, rafraîchie chaque seconde. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** Charge un JSON produit par un collecteur, puis le recharge régulièrement. */
export function useJson<T>(path: string, refreshMs: number): { data: T | null; error: boolean } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`${path}?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) throw new Error(String(res.status));
        const json = (await res.json()) as T;
        if (alive) { setData(json); setError(false); }
      } catch {
        if (alive) setError(true);
      }
    };
    load();
    const id = setInterval(load, refreshMs);
    return () => { alive = false; clearInterval(id); };
  }, [path, refreshMs]);
  return { data, error };
}

const SPEED = 40; // px/s
const PAUSE_MS = 1500;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Effet télex : une seule ligne (`selector`) défile à la fois, seulement si elle déborde. Renvoie l'index actif. */
export function useTelex(listRef: RefObject<HTMLElement>, selector: string, key: string | undefined): number {
  const [active, setActive] = useState(-1);
  useEffect(() => {
    if (!key || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let stop = false;
    let cur: HTMLElement | null = null;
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
      await sleep(PAUSE_MS);
      if (stop) return;
      while (!stop) {
        const els = Array.from(listRef.current?.querySelectorAll<HTMLElement>(selector) ?? []);
        const over = els.map((el, i) => (el.scrollWidth > el.clientWidth + 1 ? i : -1)).filter((i) => i >= 0);
        if (!over.length) { await sleep(5000); continue; }
        for (const i of over) {
          if (stop) return;
          cur = els[i];
          setActive(i);
          await sleep(PAUSE_MS);
          if (stop) return;
          await scroll(els[i]);
          if (stop) return;
          await sleep(PAUSE_MS);
          if (stop) return;
          els[i].scrollLeft = 0;
          setActive(-1);
        }
      }
    })();
    return () => { stop = true; if (cur) cur.scrollLeft = 0; setActive(-1); };
  }, [key, listRef, selector]);
  return active;
}
