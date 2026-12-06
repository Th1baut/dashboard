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
export function useJson<T>(path: string, refreshMs: number): { data: T | null; error: boolean; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [tick, setTick] = useState(0); // incrémenté par reload() pour relancer le chargement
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
  }, [path, refreshMs, tick]);
  return { data, error, reload: () => setTick((t) => t + 1) };
}

const SPEED = 40; // px/s
const PAUSE_MS = 1500;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const LONG_PRESS_MS = 400;
const MOVE_PX = 10;

/**
 * Effet télex : une ligne (`selector`) défile automatiquement, une à la fois, seulement si elle déborde.
 * En plus, une ligne défile à la demande : survol (souris) ou appui long (tactile), dans le `li` qui la contient.
 * Renvoie l'ensemble des index à marquer `run` (auto + manuels).
 */
export function useTelex(listRef: RefObject<HTMLElement>, selector: string, key: string | undefined): Set<number> {
  const [active, setActive] = useState(-1);
  const [manual, setManual] = useState<number[]>([]);
  useEffect(() => {
    const list = listRef.current;
    if (!key || !list || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let stop = false;
    let cur: HTMLElement | null = null;
    const held = new Set<HTMLElement>(); // lignes prises en manuel : l'auto les ignore
    const owner = new Map<HTMLElement, number>(); // jeton du défilement manuel en cours par ligne
    let tok = 0;
    const lines = () => Array.from(list.querySelectorAll<HTMLElement>(selector));
    const sync = () => { const all = lines(); setManual([...held].map((e) => all.indexOf(e))); };
    const overflows = (el: HTMLElement) => el.scrollWidth > el.clientWidth + 1;
    const scroll = (el: HTMLElement, from = 0, mine?: number) => new Promise<void>((done) => {
      const max = el.scrollWidth - el.clientWidth;
      const t0 = performance.now();
      const step = (t: number) => {
        if (stop || (mine === undefined ? held.has(el) : owner.get(el) !== mine)) return done();
        el.scrollLeft = Math.min(max, from + ((t - t0) / 1000) * SPEED);
        if (el.scrollLeft < max - 0.5) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
    const release = (el: HTMLElement) => {
      if (!held.delete(el)) return;
      owner.delete(el);
      el.scrollLeft = 0;
      sync();
    };
    const take = async (el: HTMLElement, stay: boolean) => {
      if (!overflows(el)) return;
      const id = ++tok;
      owner.set(el, id);
      held.add(el);
      sync();
      await scroll(el, el.scrollLeft, id);
      if (stay || stop || owner.get(el) !== id) return; // souris : reste en fin de ligne jusqu'au départ
      await sleep(PAUSE_MS);
      if (owner.get(el) === id) release(el);
    };
    const rowTitle = (t: EventTarget | null) => (t as Element | null)?.closest?.('li')?.querySelector<HTMLElement>(selector) ?? null;

    // Souris : survol
    let hover: HTMLElement | null = null;
    const leave = () => { if (hover) release(hover); hover = null; };
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = rowTitle(e.target);
      if (el === hover) return;
      leave();
      hover = el;
      if (el) take(el, true);
    };
    // Tactile : appui long, puis blocage du clic qui suit le relâchement
    let timer = 0, sx = 0, sy = 0, blockClick = false;
    const cancel = () => { clearTimeout(timer); timer = 0; };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      cancel(); // un second doigt annule l'appui en cours
      const el = rowTitle(e.target);
      if (!el || !overflows(el)) return;
      sx = e.clientX; sy = e.clientY;
      timer = window.setTimeout(() => { timer = 0; blockClick = true; take(el, false); }, LONG_PRESS_MS);
    };
    const onMove = (e: PointerEvent) => { if (Math.hypot(e.clientX - sx, e.clientY - sy) > MOVE_PX) cancel(); };
    const onUp = () => { cancel(); if (blockClick) setTimeout(() => { blockClick = false; }, 400); };
    const onClick = (e: MouseEvent) => { if (blockClick) { e.preventDefault(); e.stopPropagation(); blockClick = false; } };
    const onMenu = (e: Event) => { if (blockClick || timer) e.preventDefault(); };
    list.addEventListener('pointerover', onOver);
    list.addEventListener('pointerleave', leave);
    list.addEventListener('pointerdown', onDown);
    list.addEventListener('pointermove', onMove);
    list.addEventListener('pointerup', onUp);
    list.addEventListener('pointercancel', onUp);
    list.addEventListener('click', onClick, true);
    list.addEventListener('contextmenu', onMenu);
    (async () => {
      await sleep(PAUSE_MS);
      if (stop) return;
      while (!stop) {
        const els = lines();
        const over = els.map((el, i) => (overflows(el) ? i : -1)).filter((i) => i >= 0);
        if (!over.length) { await sleep(5000); continue; }
        for (const i of over) {
          if (stop) return;
          if (held.has(els[i])) { await sleep(PAUSE_MS); continue; } // tenue en manuel : on passe à la suivante
          cur = els[i];
          setActive(i);
          await sleep(PAUSE_MS);
          if (stop) return;
          await scroll(els[i]);
          if (stop) return;
          if (!held.has(els[i])) await sleep(PAUSE_MS);
          if (stop) return;
          if (!held.has(els[i])) els[i].scrollLeft = 0; // sinon le manuel gère le scrollLeft
          setActive(-1);
        }
      }
    })();
    return () => {
      stop = true;
      cancel();
      list.removeEventListener('pointerover', onOver);
      list.removeEventListener('pointerleave', leave);
      list.removeEventListener('pointerdown', onDown);
      list.removeEventListener('pointermove', onMove);
      list.removeEventListener('pointerup', onUp);
      list.removeEventListener('pointercancel', onUp);
      list.removeEventListener('click', onClick, true);
      list.removeEventListener('contextmenu', onMenu);
      held.forEach((e) => { e.scrollLeft = 0; });
      held.clear();
      if (cur) cur.scrollLeft = 0;
      setActive(-1);
      setManual([]);
    };
  }, [key, listRef, selector]);
  return new Set([active, ...manual]);
}
