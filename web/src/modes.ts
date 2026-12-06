// Réglages (futur déplacement vers la page Réglages)
export const MORNING_FROM_HOUR = 5; // matin 5 h – 12 h
export const AFTERNOON_FROM_HOUR = 12; // journée 12 h – 18 h
export const EVENING_FROM_HOUR = 18; // soir 18 h – 5 h

export type Mode = 'matin' | 'journee' | 'soir';
export const MODE_LABEL: Record<Mode, string> = { matin: 'MATIN', journee: 'JOURNÉE', soir: 'SOIR' };

export interface ModeHours { matin: number; journee: number; soir: number }
export const DEFAULT_HOURS: ModeHours = { matin: MORNING_FROM_HOUR, journee: AFTERNOON_FROM_HOUR, soir: EVENING_FROM_HOUR };

/** Heures de début reçues des réglages ; incohérentes (ou absentes) : constantes par défaut. */
export function validHours(h?: ModeHours | null): ModeHours {
  const ok = h && [h.matin, h.journee, h.soir].every((n) => Number.isInteger(n) && n >= 0 && n <= 23) && h.matin < h.journee && h.journee < h.soir;
  return ok ? h : DEFAULT_HOURS;
}

export function modeFor(hour: number, heures?: ModeHours | null): Mode {
  const h = validHours(heures);
  if (hour >= h.soir || hour < h.matin) return 'soir';
  return hour >= h.journee ? 'journee' : 'matin';
}

/** `?mode=soir` dans l'adresse force le mode ; toute autre valeur est ignorée. */
export function forcedMode(search: string): Mode | null {
  const m = new URLSearchParams(search).get('mode');
  return m === 'matin' || m === 'journee' || m === 'soir' ? m : null;
}
