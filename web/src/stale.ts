export const STALE_FAST_H = 2; // météo, presse, Bluesky
export const STALE_STEAM_H = 26; // Steam : collecte quotidienne

const pad = (n: number) => String(n).padStart(2, '0');

/** Vrai si `iso` a plus de `hours` heures (date illisible : on ne dit rien). */
export const isStale = (iso: string, now: Date, hours: number) => now.getTime() - Date.parse(iso) > hours * 3600e3;

/** « DONNÉES DU 06/12 14:05 » (heure locale). */
export function staleLabel(iso: string): string {
  const d = new Date(iso);
  return `DONNÉES DU ${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
