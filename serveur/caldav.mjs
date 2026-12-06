// Écriture de l'agenda perso (iCloud, CalDAV) : creer / modifier / supprimer. NAS seulement, jamais lancé par deploy.yml.
// Doc : CalDAV RFC 4791 https://www.rfc-editor.org/rfc/rfc4791 · iCalendar RFC 5545 · https://caldav.icloud.com
//       Identifiant = e-mail Apple, mot de passe = mot de passe d'application (appleid.apple.com).
// Variables d'environnement : AGENDA_CALDAV_USER, AGENDA_CALDAV_PASSWORD, AGENDA_CALDAV_CALENDRIER (nom affiché).
//
// SÉCURITÉ : aucun message n'affiche un titre, une date, une adresse ni une réponse brute d'Apple.
// Les identifiants ne partent que vers *.icloud.com en https.
// shortcut: XML lu par expressions régulières (comme parseIcs), un seul calendrier modifiable,
// événements répétés refusés (décision 1A) ; passer à un vrai lecteur XML si Apple change ses réponses.

import { randomUUID } from 'node:crypto';
import { expandIcs } from '../collectors/agenda.mjs';

const BASE = 'https://caldav.icloud.com/';
const DAY = 86400000;

/** Erreur à message court, affichable tel quel à l'écran (status = code HTTP à renvoyer). */
export class ErreurCaldav extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// ---- validation des entrées (frontière de confiance) ----
const DATE = /^\d{4}-\d\d-\d\d$/;
const DATE_HEURE = /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?(?:Z|[+-]\d\d:\d\d)$/;

function ms(s, allDay) {
  if (typeof s !== 'string' || !(allDay ? DATE : DATE_HEURE).test(s)) throw new ErreurCaldav(400, 'Date illisible.');
  const t = Date.parse(allDay ? s + 'T00:00:00Z' : s);
  if (Number.isNaN(t) || (allDay && new Date(t).toISOString().slice(0, 10) !== s)) throw new ErreurCaldav(400, 'Date illisible.');
  return t;
}

function valider(e, action) {
  if (!e || typeof e !== 'object' || e.action !== action) throw new ErreurCaldav(400, 'Demande invalide.');
  if (action !== 'create' && !/^[0-9a-f]{12}$/.test(e.id)) throw new ErreurCaldav(400, 'Événement inconnu.');
  if (action === 'delete') return {};
  const title = typeof e.title === 'string' ? e.title.trim() : '';
  if (!title || title.length > 80) throw new ErreurCaldav(400, 'Titre : 1 à 80 caractères.');
  if (typeof e.allDay !== 'boolean') throw new ErreurCaldav(400, 'Demande invalide.');
  const [a, b] = [ms(e.start, e.allDay), ms(e.end, e.allDay)];
  if (b <= a) throw new ErreurCaldav(400, 'La fin doit être après le début.');
  return { title, start: a, end: b, allDay: e.allDay };
}

// ---- iCalendar ----
const echapper = (s) => s.replace(/[\\,;]/g, '\\$&').replace(/\r?\n|\r/g, '\\n');
const utc = (t) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');
const jour = (t) => new Date(t).toISOString().slice(0, 10).replaceAll('-', '');

/** Plie à 75 octets (RFC 5545), sans couper un caractère. */
function plier(ligne) {
  let out = '', n = 0;
  for (const c of ligne) {
    const l = Buffer.byteLength(c);
    if (n + l > 75) { out += '\r\n '; n = 1; }
    out += c; n += l;
  }
  return out;
}

const lignesEvenement = ({ title, start, end, allDay }) => [
  `SUMMARY:${echapper(title)}`,
  ...(allDay ? [`DTSTART;VALUE=DATE:${jour(start)}`, `DTEND;VALUE=DATE:${jour(end)}`] : [`DTSTART:${utc(start)}`, `DTEND:${utc(end)}`])
];

function nouveauIcs(uid, v, now) {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//dashboard-maison//FR', 'BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${utc(now.getTime())}`, ...lignesEvenement(v), 'END:VEVENT', 'END:VCALENDAR']
    .map(plier).join('\r\n') + '\r\n';
}

/** Réécrit SUMMARY, DTSTART, DTEND (et retire DURATION) du VEVENT ; tout le reste est gardé tel quel (alarmes, lieu, notes). */
function modifierIcs(texte, v) {
  const groupes = []; // une ligne logique = la ligne + ses continuations (espace ou tabulation)
  for (const l of texte.split(/\r?\n/)) {
    if (/^[ \t]/.test(l) && groupes.length) groupes[groupes.length - 1] += '\r\n' + l; else groupes.push(l);
  }
  // Seules les lignes directement dans le VEVENT (profondeur 1) sont réécrites : pas VALARM, ni VTIMEZONE/STANDARD/DAYLIGHT.
  let prof = 0;
  const gardes = groupes.filter((g) => {
    if (/^BEGIN:/i.test(g)) prof++;
    else if (/^END:/i.test(g)) prof--;
    else if (prof === 2 && /^(SUMMARY|DTSTART|DTEND|DURATION)[;:]/i.test(g)) return false;
    return true;
  });
  const fin = gardes.findIndex((g) => /^END:VEVENT/i.test(g));
  if (fin < 0) throw new ErreurCaldav(502, 'Événement illisible.');
  gardes.splice(fin, 0, ...lignesEvenement(v).map(plier));
  return gardes.join('\r\n');
}

// ---- CalDAV ----
const decoder = (s) => s.replace(/^\s*<!\[CDATA\[([\s\S]*)\]\]>\s*$/, '$1').replace(/&#13;/g, '\r').replace(/&#10;/g, '\n')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const balise = (xml, nom) => { const m = new RegExp(`<(?:\\w+:)?${nom}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${nom}>`, 'i').exec(xml); return m ? decoder(m[1]) : null; };
const reponses = (xml) => xml.match(/<(?:\w+:)?response[\s>][\s\S]*?<\/(?:\w+:)?response>/gi) ?? [];
const href = (xml) => balise(xml, 'href')?.trim();

function client({ fetch: f = globalThis.fetch, env = process.env } = {}) {
  const { AGENDA_CALDAV_USER: u, AGENDA_CALDAV_PASSWORD: p, AGENDA_CALDAV_CALENDRIER: nom } = env;
  if (!u || !p || !nom) throw new ErreurCaldav(500, 'Écriture non configurée.');
  const auth = 'Basic ' + Buffer.from(`${u}:${p}`).toString('base64');

  async function appel(methode, url, { headers = {}, body, ok }) {
    const cible = new URL(url);
    if (cible.protocol !== 'https:' || !/(^|\.)icloud\.com$/.test(cible.hostname)) throw new ErreurCaldav(502, 'Adresse inattendue.');
    let res;
    try {
      res = await f(cible.href, { method: methode, headers: { Authorization: auth, 'User-Agent': 'dashboard-maison (ecriture agenda)', ...headers }, body, redirect: 'error', signal: AbortSignal.timeout(20000) });
    } catch (err) {
      throw new ErreurCaldav(502, err?.name === 'TimeoutError' ? 'Délai dépassé.' : 'Erreur réseau.');
    }
    if (res.status === 401 || res.status === 403) throw new ErreurCaldav(502, 'Apple refuse l\'accès (mot de passe d\'application ?).');
    if (res.status === 412) throw new ErreurCaldav(409, 'Événement modifié ailleurs, réessaie.');
    if (!ok.includes(res.status)) throw new ErreurCaldav(502, `Apple a répondu HTTP ${res.status}.`);
    return { res, texte: methode === 'DELETE' || methode === 'PUT' ? '' : await res.text().catch(() => { throw new ErreurCaldav(502, 'Erreur réseau.'); }) };
  }

  const propfind = async (url, depth, prop) => (await appel('PROPFIND', url, {
    headers: { Depth: depth, 'Content-Type': 'application/xml; charset=utf-8' },
    body: `<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop>${prop}</d:prop></d:propfind>`, ok: [207]
  })).texte;

  /** utilisateur → dossier des calendriers → calendrier du nom demandé ; renvoie son adresse. */
  async function calendrier() {
    const h1 = href(balise(await propfind(BASE, '0', '<d:current-user-principal/>'), 'current-user-principal') ?? '');
    if (!h1) throw new ErreurCaldav(502, 'Compte Apple illisible.');
    const principal = new URL(h1, BASE).href;
    const h2 = href(balise(await propfind(principal, '0', '<c:calendar-home-set/>'), 'calendar-home-set') ?? '');
    if (!h2) throw new ErreurCaldav(502, 'Calendriers illisibles.');
    const dossier = new URL(h2, principal).href;
    const liste = await propfind(dossier, '1', '<d:displayname/><d:resourcetype/>');
    const r = reponses(liste).find((x) => /<(?:\w+:)?calendar\s*\/>/i.test(x) && balise(x, 'displayname')?.trim() === nom);
    if (!r || !href(r)) throw new ErreurCaldav(404, 'Calendrier introuvable.');
    return new URL(href(r), dossier).href;
  }

  /** Retrouve un événement par son id (empreinte publiée) : { url, etag, texte }. Refuse les événements répétés. */
  async function trouver(cal, id, now) {
    const midi = Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(now) + 'T00:00:00Z');
    const days = [midi, midi + DAY].map((t) => new Date(t).toISOString().slice(0, 10));
    const body = `<?xml version="1.0"?><c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/><c:calendar-data/></d:prop>`
      + `<c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${utc(midi - DAY)}" end="${utc(midi + 3 * DAY)}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>`;
    const { texte } = await appel('REPORT', cal, { headers: { Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' }, body, ok: [207] });
    for (const r of reponses(texte)) {
      const ics = balise(r, 'calendar-data'), h = href(r), etag = balise(r, 'getetag')?.trim();
      if (!ics || !h || !etag) continue;
      if (!expandIcs(ics, 'perso', days).events.some((e) => e.id === id)) continue;
      if (/^(RRULE|RECURRENCE-ID)[;:]/im.test(ics)) throw new ErreurCaldav(409, 'Événement répété : à modifier depuis l\'iPhone.');
      return { url: new URL(h, cal).href, etag, texte: ics };
    }
    throw new ErreurCaldav(404, 'Événement introuvable.');
  }

  return { appel, calendrier, trouver };
}

const ICS = 'text/calendar; charset=utf-8';

export async function creer(entree, opts = {}) {
  const v = valider(entree, 'create');
  const c = client(opts), now = opts.now ?? new Date();
  const cal = await c.calendrier();
  const uid = randomUUID();
  await c.appel('PUT', new URL(`${uid}.ics`, cal).href, { headers: { 'Content-Type': ICS, 'If-None-Match': '*' }, body: nouveauIcs(uid, v, now), ok: [201, 204] });
  return { ok: true };
}

export async function modifier(entree, opts = {}) {
  const v = valider(entree, 'update');
  const c = client(opts);
  const ev = await c.trouver(await c.calendrier(), entree.id, opts.now ?? new Date());
  await c.appel('PUT', ev.url, { headers: { 'Content-Type': ICS, 'If-Match': ev.etag }, body: modifierIcs(ev.texte, v), ok: [200, 201, 204] });
  return { ok: true };
}

export async function supprimer(entree, opts = {}) {
  valider(entree, 'delete');
  const c = client(opts);
  const ev = await c.trouver(await c.calendrier(), entree.id, opts.now ?? new Date());
  await c.appel('DELETE', ev.url, { headers: { 'If-Match': ev.etag }, ok: [200, 204] });
  return { ok: true };
}
