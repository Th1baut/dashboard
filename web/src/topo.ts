/**
 * Relief de l'arrière-plan : courbes de niveau générées par des sommes de sinus.
 * Chaque courbe ouverte n'utilise que des harmoniques entières de la largeur de tuile TOPO_W :
 * son début et sa fin coïncident en position ET en pente, donc la tuile se raccorde sans cassure.
 */
export const TOPO_W = 1220;

const TAU = Math.PI * 2;
const f = (n: number) => n.toFixed(1);

/** Courbe de niveau ouverte, périodique sur TOPO_W. `ph` décale les phases (courbes voisines = presque parallèles). */
function ligne(y0: number, amp: number, ph: number): string {
  const pts: string[] = [];
  for (let x = 0; x <= TOPO_W; x += 10) {
    let y = y0;
    for (let k = 1; k <= 6; k++) y += (amp / Math.pow(k, 1.25)) * Math.sin((TAU * k * x) / TOPO_W + ph * (1 + k * 0.37) + k * 1.9);
    pts.push(`${x === 0 ? 'M' : 'L'}${f(x)} ${f(y)}`);
  }
  return pts.join(' ');
}

/** Colline : boucles fermées imbriquées, au contour irrégulier. */
function colline(cx: number, cy: number, r: number, ry: number, ph: number, niveaux: number[]): string[] {
  return niveaux.map((s, i) => {
    const pts: string[] = [];
    for (let a = 0; a < 90; a++) {
      const t = (a / 90) * TAU;
      const k = 1 + 0.13 * Math.sin(2 * t + ph + i * 0.35) + 0.08 * Math.sin(3 * t + ph * 1.7) + 0.045 * Math.sin(5 * t + ph * 2.3 + i * 0.6);
      pts.push(`${a === 0 ? 'M' : 'L'}${f(cx + r * s * k * Math.cos(t))} ${f(cy + r * ry * s * k * Math.sin(t))}`);
    }
    return pts.join(' ') + ' Z';
  });
}

export const topoPaths: string[] = [
  ligne(105, 34, 0.0),
  ligne(205, 30, 0.35),
  ligne(318, 38, 0.8),
  ligne(440, 34, 1.15),
  ligne(560, 40, 1.6),
  ligne(690, 32, 2.0),
  ...colline(930, 520, 160, 0.46, 0.4, [1, 0.74, 0.5, 0.27]),
  ...colline(250, 365, 100, 0.44, 2.1, [1, 0.68, 0.36]),
  ...colline(620, 275, 70, 0.4, 4.0, [1, 0.6])
];
