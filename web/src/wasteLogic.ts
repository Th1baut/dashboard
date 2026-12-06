import type { WasteData, WastePickup } from './types';

// Réglages (futur déplacement vers la page Réglages)
export const ALERT_FROM_HOUR = 17; // la veille d'une collecte, le bandeau apparaît à partir de cette heure
export const STALE_HOURS = 26; // JSON plus vieux que ça : « plus à jour »
export const BIN_LABEL = { ordures: 'BAC NOIR', emballages: 'BAC JAUNE' } as const;
export const BIN_PATH = 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5';
export const KIND_LABEL = { ordures: 'ordures', emballages: 'emballages' } as const;

export type WasteState =
  | { mode: 'tonight'; kinds: WastePickup['kind'][]; next: WastePickup[]; alert: boolean; date: string }
  | { mode: 'morning'; kinds: WastePickup['kind'][]; next: WastePickup[]; alert: boolean; date: string; pm: boolean; slot: string; before: boolean; from: string } // pm : le passage du jour commence à 12 h ou plus tard
  | { mode: 'next'; next: WastePickup[]; alert: false }
  | { mode: 'unknown'; year: number; alert: false };

const p2 = (n: number) => String(n).padStart(2, '0');
/** AAAA-MM-JJ en heure locale de l'appareil. */
export const ymd = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const slotText = (p: WastePickup) => `${Number(p.from.slice(0, 2))} h – ${Number(p.to.slice(0, 2))} h`;
const hhmm = (d: Date) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;

/** Calcule l'état du bloc Collecte. Les créneaux varient (ordures 5 h – 13 h, emballages parfois 13 h – 19 h) : on se fie à from/to de chaque passage. */
export function wasteState(data: WasteData, now: Date): WasteState {
  const today = ymd(now);
  const tomorrow = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const time = hhmm(now);
  // à venir = pas encore passé (aujourd'hui : l'heure de fin n'est pas atteinte)
  const next = data.pickups.filter((p) => p.date > today || (p.date === today && time < p.to));

  const todays = next.filter((p) => p.date === today);
  if (todays.length) return { mode: 'morning', kinds: todays.map((p) => p.kind), next: next.slice(0, 2), alert: true, date: today, pm: todays[0].from >= '12:00', slot: slotText(todays[0]), before: time < todays[0].from, from: `${Number(todays[0].from.slice(0, 2))} h` };

  const eve = next.filter((p) => p.date === tomorrow).map((p) => p.kind);
  if (eve.length) return { mode: 'tonight', kinds: eve, next: next.slice(0, 2), alert: now.getHours() >= ALERT_FROM_HOUR, date: tomorrow };

  // shortcut: l'année « knownUntil + 1 » suppose que le calendrier manquant est celui de l'année suivante ; à revoir si knownUntil tombe en cours d'année
  if (!next.length && tomorrow > data.knownUntil) return { mode: 'unknown', year: Number(data.knownUntil.slice(0, 4)) + 1, alert: false };
  return { mode: 'next', next: next.slice(0, 2), alert: false };
}

/** Libellé de l'alerte du bandeau, ou null. « ce matin » reste visible jusqu'à la fin du passage. */
export function wasteAlertText(data: WasteData | null, now: Date): { id: string; head: string; text: string } | null {
  if (!data) return null;
  const s = wasteState(data, now);
  if (!s.alert) return null;
  const bins = s.kinds.map((k) => (k === 'ordures' ? 'le bac noir' : 'le bac jaune')).join(' et ');
  const id = `dechets-${s.date}-${s.kinds.join('+')}`; // la date : une fermeture ne masque pas la collecte suivante
  if (s.mode === 'tonight') return { id, head: 'CE SOIR', text: `Sortir ${bins}` };
  if (s.pm) return { id, head: "AUJOURD'HUI", text: `Passage ${s.slot} : ${bins}` };
  return { id, head: 'CE MATIN', text: `${s.before ? `Passage dès ${s.from}` : 'Passage en cours'} : ${bins}` };
}

export const isStale = (data: WasteData, now: Date) => now.getTime() - Date.parse(data.updatedAt) > STALE_HOURS * 3600e3;
