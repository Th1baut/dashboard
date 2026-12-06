// Réglages (futur déplacement vers la page Réglages)
export const MORNING_FROM_HOUR = 5; // matin 5 h – 12 h
export const AFTERNOON_FROM_HOUR = 12; // journée 12 h – 18 h
export const EVENING_FROM_HOUR = 18; // soir 18 h – 5 h

export type Mode = 'matin' | 'journee' | 'soir';
export const MODE_LABEL: Record<Mode, string> = { matin: 'MATIN', journee: 'JOURNÉE', soir: 'SOIR' };

export function modeFor(hour: number): Mode {
  if (hour >= EVENING_FROM_HOUR || hour < MORNING_FROM_HOUR) return 'soir';
  return hour >= AFTERNOON_FROM_HOUR ? 'journee' : 'matin';
}

/** `?mode=soir` dans l'adresse force le mode ; toute autre valeur est ignorée. */
export function forcedMode(search: string): Mode | null {
  const m = new URLSearchParams(search).get('mode');
  return m === 'matin' || m === 'journee' || m === 'soir' ? m : null;
}
