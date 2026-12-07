// Collecteur agenda (perso et enfant, iCloud) → <sortie>/agenda.json
// Doc : RFC 5545 (iCalendar) https://www.rfc-editor.org/rfc/rfc5545
//       Lien « Calendrier public » iCloud : une adresse webcal:// à lire en https://, sans compte ni clé.
// Usage : node collectors/agenda.mjs <dossier-de-sortie>
// Variables d'environnement : AGENDA_PERSO_ICS_URLS et AGENDA_ENFANT_ICS_URLS (un lien par ligne, chacune facultative). L'agenda pro attend le NAS (pas de lien iCal autorisé).
//
// SÉCURITÉ : dépôt et journaux publics. Ce fichier n'affiche JAMAIS un lien, un message d'erreur de fetch,
// un titre ou une date d'événement : seulement « <calendrier> : HTTP 404 », « … : 3 règles ignorées », « … : 5 événements ».
// Rien de personnel dans le JSON : ni description, ni lieu, ni participants, ni UID (seulement une empreinte).
//
// shortcut: lecteur .ics maison sans dépendance. Fuseaux = noms IANA via Intl (pas les noms Windows d'Outlook :
// à ajouter avec l'agenda pro, sur le NAS). Règles de récurrence gérées : FREQ DAILY/WEEKLY/MONTHLY/YEARLY,
// INTERVAL, COUNT, UNTIL, BYDAY simple (semaine seulement). Le reste est ignoré et compté (l'événement
// n'apparaît alors qu'à sa date de départ). WKST est ignoré (semaine du lundi).

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT_DIR = process.argv[2] ?? 'web/dist/data';
const UA = 'dashboard-maison (affichage personnel)';
const TZ = 'Europe/Paris'; // le serveur tourne en UTC
const DAY = 86400000;
const DOW = { MO: 0, TU: 1, WE: 2, TH: 3, FR: 4, SA: 5, SU: 6 }; // décalage depuis le lundi

// ---- fuseaux (Intl) : « naïf » = heure murale lue comme si elle était UTC ----
const fmts = new Map();
function parts(tz, ms) {
  if (!fmts.has(tz)) {
    fmts.set(tz, new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })); // lève RangeError si le fuseau est inconnu
  }
  const p = Object.fromEntries(fmts.get(tz).formatToParts(ms).map((x) => [x.type, +x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
}
const offsetAt = (tz, ms) => parts(tz, ms) - Math.floor(ms / 1000) * 1000;
const zoneToUtc = (naive, tz) => naive - offsetAt(tz, naive - offsetAt(tz, naive));
const pad = (n) => String(n).padStart(2, '0');
const isoDate = (naive) => new Date(naive).toISOString().slice(0, 10);

function parisIso(inst) {
  const off = (parts(TZ, inst) - Math.floor(inst / 1000) * 1000) / 60000;
  const wall = new Date(inst + off * 60000).toISOString().slice(0, 19);
  return `${wall}${off < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
}

// ---- lecture du .ics ----
const LINE = /^([A-Z0-9-]+)((?:;[^:;"]+=(?:"[^"]*"|[^:;"]*))*):(.*)$/i;
const unescape = (s) => s.replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N' ? ' ' : c));

/** Texte .ics → liste de VEVENT : { NOM: [{ params, value }] }. Les VALARM sont sautés. */
export function parseIcs(text) {
  const events = [];
  let cur = null, alarm = false;
  for (const raw of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    if (/^BEGIN:VALARM/i.test(raw)) alarm = true;
    else if (/^END:VALARM/i.test(raw)) alarm = false;
    else if (alarm) continue;
    else if (/^BEGIN:VEVENT/i.test(raw)) cur = {};
    else if (/^END:VEVENT/i.test(raw)) { if (cur) events.push(cur); cur = null; }
    else if (cur) {
      const m = LINE.exec(raw);
      if (!m) continue;
      const params = Object.fromEntries([...m[2].matchAll(/;([^=]+)=("[^"]*"|[^;]*)/g)].map((x) => [x[1].toUpperCase(), x[2].replace(/"/g, '')]));
      (cur[m[1].toUpperCase()] ??= []).push({ params, value: m[3] });
    }
  }
  return events;
}

/** Valeur de date iCalendar → { naive, allDay, tz }. Lève une erreur (sans la valeur) si illisible. */
function when({ params, value }) {
  const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/.exec(value.trim());
  if (!m) throw new Error('date illisible');
  const naive = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  const allDay = m[4] === undefined || params.VALUE === 'DATE';
  const tz = m[7] ? 'UTC' : params.TZID ?? TZ; // heure « flottante » = Paris
  if (!allDay) offsetAt(tz, 0); // vérifie le fuseau
  return { naive, allDay, tz };
}
const instant = (w, naive = w.naive) => (w.allDay ? naive : zoneToUtc(naive, w.tz));

function duration(v) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim());
  if (!m) throw new Error('durée illisible');
  const [w, d, h, mi, s] = m.slice(2).map((x) => +(x ?? 0));
  return (m[1] === '-' ? -1 : 1) * (((w * 7 + d) * 24 + h) * 3600 + mi * 60 + s) * 1000;
}

/** Règle RRULE → objet, ou null si on ne la comprend pas. */
function parseRule(value) {
  const r = Object.fromEntries(value.split(';').map((kv) => kv.split('=')));
  const interval = +(r.INTERVAL ?? 1);
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(r.FREQ) || !(interval >= 1)) return null;
  if (Object.keys(r).some((k) => !['FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'WKST'].includes(k))) return null;
  let byday = null;
  if (r.BYDAY) {
    if (r.FREQ !== 'WEEKLY' || !r.BYDAY.split(',').every((d) => d in DOW)) return null;
    byday = r.BYDAY.split(',').map((d) => DOW[d]).sort();
  }
  return { freq: r.FREQ, interval, count: r.COUNT ? +r.COUNT : null, until: r.UNTIL ?? null, byday };
}

/** Occurrences successives (jours naïfs + heure de départ) ; le consommateur s'arrête seul. */
function* occurrences(start, { freq, interval, byday }) {
  const day0 = Math.floor(start / DAY), ofs = start - day0 * DAY, d = new Date(start);
  for (let k = 0; ; k++) {
    if (freq === 'DAILY') yield (day0 + k * interval) * DAY + ofs;
    else if (freq === 'WEEKLY') {
      const monday = day0 - ((new Date(day0 * DAY).getUTCDay() + 6) % 7);
      for (const o of byday ?? [(day0 - monday)]) if (monday + o + 7 * interval * k >= day0) yield (monday + o + 7 * interval * k) * DAY + ofs;
    } else {
      const months = freq === 'YEARLY' ? 12 * interval * k : interval * k;
      const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, d.getUTCDate()));
      if (t.getUTCMonth() === (d.getUTCMonth() + months) % 12) yield t.getTime() + ofs; // 31 ou 29 février inexistant : sauté
    }
  }
}

/**
 * text : contenu .ics ; cal : AgendaCal (web/src/types.ts) ; days : ['AAAA-MM-JJ', ...] consécutifs, heure de Paris.
 * Retourne { events (triés), ignored } ; ignored = règles non comprises + événements illisibles.
 */
export function expandIcs(text, cal, days) {
  const vevents = parseIcs(text);
  const get = (e, n) => e[n]?.[0];
  const winN = [Date.parse(days[0] + 'T00:00:00Z'), Date.parse(days.at(-1) + 'T00:00:00Z') + DAY]; // fenêtre « murale »
  const winI = winN.map((n) => zoneToUtc(n, TZ));                                                  // fenêtre en instants
  const uidOf = (e) => get(e, 'UID')?.value ?? '';
  let ignored = 0;

  // Occurrences remplacées (RECURRENCE-ID), annulées ou non : la série d'origine ne les produit plus.
  const replaced = new Set();
  for (const e of vevents) {
    try { if (get(e, 'RECURRENCE-ID')) replaced.add(uidOf(e) + '|' + instant(when(get(e, 'RECURRENCE-ID')))); } catch { ignored++; }
  }

  const out = [];
  for (const e of vevents) {
    if (/^CANCELLED$/i.test(get(e, 'STATUS')?.value.trim() ?? '')) continue;
    try {
      const w = when(get(e, 'DTSTART'));
      const startI = instant(w);
      let len;
      if (get(e, 'DTEND')) { const we = when(get(e, 'DTEND')); len = w.allDay ? we.naive - w.naive : instant(we) - startI; }
      else if (get(e, 'DURATION')) len = duration(get(e, 'DURATION').value);
      else len = w.allDay ? DAY : 0;
      if (len < 0) len = 0;
      const lo = w.allDay ? winN : winI;

      const exdates = new Set((e.EXDATE ?? []).flatMap((x) => x.value.split(',').map((v) => instant(when({ params: x.params, value: v })))));
      const emit = (occNaive) => {
        const s = w.allDay ? occNaive : zoneToUtc(occNaive, w.tz);
        if (s >= lo[1] || Math.max(s + len, s + 1) <= lo[0]) return; // hors fenêtre
        if (exdates.has(s) || (!get(e, 'RECURRENCE-ID') && replaced.has(uidOf(e) + '|' + s))) return;
        const title = (unescape(get(e, 'SUMMARY')?.value ?? '').trim() || '(sans titre)').slice(0, 80);
        out.push({
          sort: [w.allDay ? 0 : 1, s],
          ev: {
            id: createHash('sha256').update(uidOf(e) + '|' + s).digest('hex').slice(0, 12), cal, title,
            start: w.allDay ? isoDate(s) : parisIso(s), end: w.allDay ? isoDate(s + len) : parisIso(s + len), allDay: w.allDay,
            // Modifiable depuis l'iPad (NAS seulement) : perso et jamais répété (décision 1A du plan 29).
            ...(cal === 'perso' && !get(e, 'RRULE') && !get(e, 'RECURRENCE-ID') ? { editable: true } : {})
          }
        });
      };

      const rrule = get(e, 'RRULE');
      const rule = rrule && parseRule(rrule.value);
      if (rrule && !rule) ignored++;
      if (!rule) { emit(w.naive); continue; }
      let until = null;
      if (rule.until) { const u = when({ params: {}, value: rule.until }); until = u.allDay ? instant({ ...u, tz: w.tz, allDay: false }, u.naive + DAY) : instant(u); }
      let n = 0;
      for (const occ of occurrences(w.naive, rule)) {
        const s = w.allDay ? occ : zoneToUtc(occ, w.tz);
        if (++n > 50000 || (rule.count && n > rule.count) || (until !== null && s > until) || s >= lo[1]) break;
        emit(occ);
      }
    } catch { ignored++; }
  }

  const events = out.sort((a, b) => a.sort[0] - b.sort[0] || a.sort[1] - b.sort[1]).map(({ ev }) => ev);
  return { events, ignored };
}

/**
 * lectures : [{ cal, texts: string[] }] (contenus .ics lus) ; missing : agendas configurés mais illisibles.
 * onStats(cal, { events, ignored }) pour les messages (jamais de contenu).
 */
export function toAgenda(lectures, missing = [], now = new Date(), onStats = () => {}) {
  const today = Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now) + 'T00:00:00Z');
  const days = [isoDate(today), isoDate(today + DAY), isoDate(today + 2 * DAY)];
  const events = [];
  for (const { cal, texts } of lectures) {
    const r = texts.map((t) => expandIcs(t, cal, days));
    const evs = r.flatMap((x) => x.events);
    onStats(cal, { events: evs.length, ignored: r.reduce((a, x) => a + x.ignored, 0) });
    events.push(...evs);
  }
  events.sort((a, b) => Number(!a.allDay) - Number(!b.allDay) || a.start.localeCompare(b.start)); // deux calendriers : tri global
  // Un même événement lu dans deux liens n'apparaît qu'une fois.
  const seen = new Set();
  const uniques = events.filter((ev) => !seen.has(ev.id) && seen.add(ev.id));
  return { updatedAt: now.toISOString(), days, events: uniques, ...(missing.length ? { missing } : {}) };
}

async function lire(url) {
  if (!/^https:\/\//i.test(url)) throw new Error('lien invalide');
  let res;
  try {
    res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/calendar' }, signal: AbortSignal.timeout(20000) });
  } catch (err) {
    throw new Error(err?.name === 'TimeoutError' ? 'délai dépassé' : 'erreur réseau'); // jamais le message brut (peut contenir l'URL)
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text().catch(() => { throw new Error('erreur réseau'); });
  if (!/^\s*BEGIN:VCALENDAR/i.test(text)) throw new Error('contenu illisible');
  return text;
}

// Calendrier → secret. Le pro (Outlook) attend le NAS.
const SOURCES = { perso: 'AGENDA_PERSO_ICS_URLS', enfant: 'AGENDA_ENFANT_ICS_URLS' };

async function main() {
  const lectures = [];
  const missing = [];
  for (const [cal, env] of Object.entries(SOURCES)) {
    const urls = (process.env[env] ?? '').split(/\r?\n/).map((l) => l.trim().replace(/^webcal:\/\//i, 'https://')).filter(Boolean);
    if (!urls.length) continue; // calendrier non configuré : ignoré
    const texts = [];
    for (const url of urls) {
      try { texts.push(await lire(url)); } catch (err) { console.log(`::warning::${cal} : ${err.message}`); }
    }
    if (texts.length < urls.length) missing.push(cal);
    if (texts.length) lectures.push({ cal, texts });
  }
  if (!lectures.length) throw new Error(`aucun agenda lisible (secrets ${Object.values(SOURCES).join(', ')})`);
  const data = toAgenda(lectures, missing, new Date(), (cal, s) => {
    if (s.ignored) console.log(`::warning::${cal} : ${s.ignored} règle(s) ignorée(s)`);
    console.log(`${cal} : ${s.events} événement(s)`);
  });
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(join(OUT_DIR, 'agenda.json'), JSON.stringify(data, null, 2));
  console.log('agenda.json écrit');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    // Messages maison seulement (jamais de contenu) ; l'ancien agenda.json reste en ligne.
    console.error('Collecteur agenda en échec :', err.message);
    process.exitCode = 1;
  });
}
