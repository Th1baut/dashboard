import { useEffect, useRef } from 'react';
import { topoPaths, TOPO_W } from '../topo';

const PIXEL = 2; // un pixel du canvas = 2 unités du cadre 1180×820 ; trait de 2 pixels
const L = 1180 / PIXEL;
const H = 820 / PIXEL;
const PAS_MS = 1500; // une nouvelle image toutes les 1,5 s
const IMPRESSION_MS = 500; // imprimée de gauche à droite
const BANDE = 24 / PIXEL;

/** Relief de l'arrière-plan, façon vieux terminal : écran vidé, puis la nouvelle image s'imprime par bandes. */
export function Relief() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const g = ref.current!.getContext('2d')!;
    const off = document.createElement('canvas');
    off.width = L;
    off.height = H;
    const o = off.getContext('2d', { willReadFrequently: true })!;
    o.scale(1 / PIXEL, 1 / PIXEL);
    o.lineWidth = PIXEL * 2;
    o.strokeStyle = '#9C5B3E';
    const paths = topoPaths.map((d) => new Path2D(d));

    // Relief à l'instant t (s) : une tuile traversée en 100 s, dérive verticale -14 → 26 en 37 s, aller-retour.
    const dessiner = (t: number) => {
      const dx = (t * TOPO_W / 100) % TOPO_W;
      const dy = -14 + 20 * (1 - Math.cos((Math.PI * t) / 37));
      o.clearRect(0, 0, L * PIXEL, H * PIXEL);
      for (const x of [dx - TOPO_W, dx]) {
        o.save();
        o.translate(x, dy);
        paths.forEach((p) => o.stroke(p));
        o.restore();
      }
      // Sans lissage : chaque pixel est plein ou vide.
      const img = o.getImageData(0, 0, L, H);
      for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] > 100 ? 255 : 0;
      o.putImageData(img, 0, 0);
    };

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      dessiner(0);
      g.drawImage(off, 0, 0);
      return;
    }

    let raf = 0;
    const imprimer = () => {
      cancelAnimationFrame(raf);
      const debut = performance.now();
      dessiner(debut / 1000);
      g.clearRect(0, 0, L, H);
      // requestAnimationFrame seulement pendant l'impression : rien ne tourne entre deux images.
      const bande = () => {
        const p = (performance.now() - debut) / IMPRESSION_MS;
        const w = p < 1 ? Math.floor((p * L) / BANDE) * BANDE : L;
        if (w > 0) g.drawImage(off, 0, 0, w, H, 0, 0, w, H);
        if (p < 1) raf = requestAnimationFrame(bande);
      };
      raf = requestAnimationFrame(bande);
    };
    imprimer();
    const id = setInterval(imprimer, PAS_MS);
    return () => {
      clearInterval(id);
      cancelAnimationFrame(raf);
    };
  }, []);

  return <canvas ref={ref} className="contours" aria-hidden="true" width={L} height={H} />;
}
