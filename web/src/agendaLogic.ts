import type { AgendaData, AgendaEvent } from './types';

export const OUT_MS = 2000; // durée du glissé de sortie : au-delà, un événement terminé n'est plus rendu

export const NEXT_MS = 60 * 60 * 1000; // un événement ne « respire » que s'il commence dans l'heure

export type EvState = 'current' | 'next' | 'upcoming' | 'out';

export interface EvView {
  ev: AgendaEvent;
  state: EvState;
  pct: number;      // avancement 0-100 (événement en cours)
  restMin: number;  // minutes restantes, arrondies au-dessus (événement en cours)
  early: boolean;   // commencé avant le premier jour affiché : l'heure de début ne serait pas celle d'aujourd'hui
}

export interface DayView {
  day: string;            // AAAA-MM-JJ
  label: string;          // AUJOURD’HUI, DEMAIN ou JJ/MM
  allDay: AgendaEvent[];  // journées entières d'abord
  timed: EvView[];        // puis événements horaires
}

// shortcut: les ISO du collecteur sont déjà en heure de Paris, on lit les caractères tels quels ; passer par Intl si le format du collecteur change.
export const hhmm = (iso: string) => iso.slice(11, 16);

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Jour (AAAA-MM-JJ) où l'événement s'affiche ; un événement horaire commencé avant le premier jour reste sur celui-ci. */
const dayOf = (ev: AgendaEvent, days: string[]) => (ev.start.slice(0, 10) < days[0] ? days[0] : ev.start.slice(0, 10));

/**
 * Découpe l'agenda par jour et calcule l'état de chaque événement horaire.
 * Le « prochain » n'existe que s'il n'y a aucun événement en cours (premier non commencé du premier jour qui en a).
 * Un événement terminé reste rendu `OUT_MS` (glissé), puis disparaît.
 */
export function agendaView(data: AgendaData, nowMs: number): DayView[] {
  const t = new Date(nowMs);
  const today = ymd(t);
  const tomorrow = ymd(new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1));
  // JSON d'hier (collecte pas encore passée ce matin) : on ignore les jours révolus
  const views: DayView[] = data.days.filter((d) => d >= today).map((day) => ({
    day, label: day === today ? 'AUJOURD’HUI' : day === tomorrow ? 'DEMAIN' : new Date(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8)).toLocaleDateString('fr-FR', { weekday: 'long' }).toUpperCase(), allDay: [], timed: [],
  }));
  if (!views.length) return views;
  const days = views.map((v) => v.day);
  let busy = false;
  for (const ev of data.events) {
    if (ev.allDay) {
      // fin exclue : une journée entière de plusieurs jours se répète sur chaque jour couvert
      for (const v of views) if (ev.start <= v.day && v.day < ev.end) v.allDay.push(ev);
      continue;
    }
    const s = Date.parse(ev.start), e = Date.parse(ev.end);
    if (Number.isNaN(s) || Number.isNaN(e) || nowMs >= e + OUT_MS) continue;
    const v = views.find((x) => x.day === dayOf(ev, days));
    if (!v) continue;
    const current = nowMs >= s && nowMs < e;
    if (current) busy = true;
    v.timed.push({
      ev,
      state: nowMs >= e ? 'out' : current ? 'current' : 'upcoming',
      pct: current && e > s ? Math.round((100 * (nowMs - s)) / (e - s)) : 0,
      early: ev.start.slice(0, 10) < days[0],
      restMin: current ? Math.ceil((e - nowMs) / 60000) : 0,
    });
  }
  if (!busy) {
    const next = views.flatMap((v) => v.timed).find((x) => x.state === 'upcoming');
    if (next && Date.parse(next.ev.start) - nowMs <= NEXT_MS) next.state = 'next'; // clignote seulement dans l'heure qui précède
  }
  return views;
}
