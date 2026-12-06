// Tests de serveur/caldav.mjs : node --test serveur/ (faux fetch, ni réseau ni secret, données inventées)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { creer, modifier, supprimer } from './caldav.mjs';

const env = { AGENDA_CALDAV_USER: 'test@example.com', AGENDA_CALDAV_PASSWORD: 'mdp-bidon', AGENDA_CALDAV_CALENDRIER: 'Perso' };
const now = new Date('2026-12-06T10:00:00Z');
const CAL = 'https://p01-caldav.icloud.com/123/calendars/perso/';
const idDe = (uid, startMs) => createHash('sha256').update(uid + '|' + startMs).digest('hex').slice(0, 12);
const multi = (...r) => `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">${r.join('')}</d:multistatus>`;
const rep = (h, props) => `<d:response><d:href>${h}</d:href><d:propstat><d:prop>${props}</d:prop></d:propstat></d:response>`;

const ICS_ALARME = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:u1', 'SUMMARY:Ancien', 'LOCATION:Chez moi', 'DTSTART:20261207T080000Z', 'DURATION:PT1H',
  'BEGIN:VALARM', 'ACTION:DISPLAY', 'DURATION:PT5M', 'TRIGGER:-PT15M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
const ID1 = idDe('u1', Date.UTC(2026, 11, 7, 8)); // 7/12 à 08:00Z
const ICS_REPETE = ICS_ALARME.replace('DURATION:PT1H', 'DURATION:PT1H\r\nRRULE:FREQ=WEEKLY');

/** Faux serveur iCloud : enregistre les appels ; fichiers = { href: ics }. */
function faux(fichiers = {}) {
  const appels = [];
  const f = async (url, init) => {
    appels.push({ url, ...init });
    const rep207 = (x) => new Response(x, { status: 207 });
    if (init.method === 'PROPFIND' && url === 'https://caldav.icloud.com/') return rep207(multi(rep('/', '<d:current-user-principal><d:href>/123/principal/</d:href></d:current-user-principal>')));
    if (init.method === 'PROPFIND' && url.endsWith('/principal/')) return rep207(multi(rep('/123/principal/', '<c:calendar-home-set><d:href>https://p01-caldav.icloud.com/123/calendars/</d:href></c:calendar-home-set>')));
    if (init.method === 'PROPFIND') return rep207(multi(
      rep('/123/calendars/autre/', '<d:displayname>Autre</d:displayname><d:resourcetype><d:collection/><c:calendar/></d:resourcetype>'),
      rep('/123/calendars/perso/', '<d:displayname>Perso</d:displayname><d:resourcetype><d:collection/><c:calendar/></d:resourcetype>')));
    if (init.method === 'REPORT') return rep207(multi(...Object.entries(fichiers).map(([h, ics]) =>
      rep(h, `<d:getetag>&quot;e-${h}&quot;</d:getetag><c:calendar-data>${ics.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</c:calendar-data>`))));
    return new Response(null, { status: init.method === 'PUT' && init.headers['If-None-Match'] ? 201 : 204 });
  };
  return { f, appels, dernier: () => appels.at(-1) };
}
const opts = (s) => ({ fetch: s.f, env, now });

test('créer : PUT avec If-None-Match, contenu échappé, heures en UTC, identifiants jamais dans l\'URL', async () => {
  const s = faux();
  await creer({ action: 'create', title: 'Dentiste, ou pas; \\ ok\nligne', start: '2026-12-07T09:00:00+01:00', end: '2026-12-07T10:00:00+01:00', allDay: false }, opts(s));
  const d = s.dernier();
  assert.equal(d.method, 'PUT');
  assert.match(d.url, /^https:\/\/p01-caldav\.icloud\.com\/123\/calendars\/perso\/[0-9a-f-]{36}\.ics$/);
  assert.equal(d.headers['If-None-Match'], '*');
  assert.equal(d.headers.Authorization, 'Basic ' + Buffer.from('test@example.com:mdp-bidon').toString('base64'));
  assert.match(d.body, /SUMMARY:Dentiste\\, ou pas\\; \\\\ ok\\nligne\r\n/);
  assert.match(d.body, /DTSTART:20261207T080000Z\r\nDTEND:20261207T090000Z\r\n/);
  assert.ok(!s.appels.some((a) => a.url.includes('mdp-bidon') || a.url.includes('example.com')));
});

test('créer : journée entière en DATE', async () => {
  const s = faux();
  await creer({ action: 'create', title: 'Congé', start: '2026-12-07', end: '2026-12-08', allDay: true }, opts(s));
  assert.match(s.dernier().body, /DTSTART;VALUE=DATE:20261207\r\nDTEND;VALUE=DATE:20261208\r\n/);
});

test('modifier : If-Match, nouvelles dates, DURATION retirée, alarme et lieu gardés', async () => {
  const s = faux({ '/123/calendars/perso/u1.ics': ICS_ALARME });
  await modifier({ action: 'update', id: ID1, title: 'Neuf', start: '2026-12-07T10:00:00+01:00', end: '2026-12-07T11:30:00+01:00', allDay: false }, opts(s));
  const d = s.dernier();
  assert.equal(d.method, 'PUT');
  assert.equal(d.url, CAL + 'u1.ics');
  assert.equal(d.headers['If-Match'], '"e-/123/calendars/perso/u1.ics"');
  assert.match(d.body, /SUMMARY:Neuf/);
  assert.doesNotMatch(d.body, /Ancien|T080000Z|DURATION:PT1H/);
  assert.match(d.body, /DTSTART:20261207T090000Z\r\nDTEND:20261207T103000Z\r\nEND:VEVENT/);
  assert.match(d.body, /LOCATION:Chez moi/);
  assert.match(d.body, /BEGIN:VALARM\r\nACTION:DISPLAY\r\nDURATION:PT5M\r\nTRIGGER:-PT15M\r\nEND:VALARM/);
});

test('modifier : le VTIMEZONE (STANDARD/DAYLIGHT avec DTSTART) reste intact', async () => {
  const vtz = ['BEGIN:VTIMEZONE', 'TZID:Europe/Paris', 'BEGIN:STANDARD', 'DTSTART:19701025T030000', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'END:STANDARD',
    'BEGIN:DAYLIGHT', 'DTSTART:19700329T020000', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'END:DAYLIGHT', 'END:VTIMEZONE'].join('\r\n');
  const s = faux({ '/123/calendars/perso/u1.ics': ICS_ALARME.replace('BEGIN:VEVENT', vtz + '\r\nBEGIN:VEVENT') });
  await modifier({ action: 'update', id: ID1, title: 'Neuf', start: '2026-12-07T10:00:00+01:00', end: '2026-12-07T11:00:00+01:00', allDay: false }, opts(s));
  const b = s.dernier().body;
  assert.match(b, /BEGIN:STANDARD\r\nDTSTART:19701025T030000\r\n/);
  assert.match(b, /BEGIN:DAYLIGHT\r\nDTSTART:19700329T020000\r\n/);
  assert.match(b, /SUMMARY:Neuf/);
});

test('supprimer : DELETE avec If-Match', async () => {
  const s = faux({ '/123/calendars/perso/u1.ics': ICS_ALARME });
  assert.deepEqual(await supprimer({ action: 'delete', id: ID1 }, opts(s)), { ok: true });
  assert.equal(s.dernier().method, 'DELETE');
  assert.equal(s.dernier().headers['If-Match'], '"e-/123/calendars/perso/u1.ics"');
});

test('événement répété : refusé (409), rien n\'est écrit', async () => {
  const s = faux({ '/123/calendars/perso/u1.ics': ICS_REPETE });
  for (const fn of [() => modifier({ action: 'update', id: ID1, title: 'X', start: '2026-12-07', end: '2026-12-08', allDay: true }, opts(s)), () => supprimer({ action: 'delete', id: ID1 }, opts(s))]) {
    await assert.rejects(fn, (e) => e.status === 409 && /répété/.test(e.message));
  }
  assert.ok(!s.appels.some((a) => a.method === 'PUT' || a.method === 'DELETE'));
});

test('id inconnu : 404 ; calendrier absent : 404 ; secrets absents : 500', async () => {
  const s = faux({ '/123/calendars/perso/u1.ics': ICS_ALARME });
  await assert.rejects(supprimer({ action: 'delete', id: '000000000000' }, opts(s)), (e) => e.status === 404);
  await assert.rejects(supprimer({ action: 'delete', id: ID1 }, { ...opts(s), env: { ...env, AGENDA_CALDAV_CALENDRIER: 'Nope' } }), (e) => e.status === 404);
  await assert.rejects(creer({ action: 'create', title: 'a', start: '2026-12-07', end: '2026-12-08', allDay: true }, { ...opts(s), env: {} }), (e) => e.status === 500);
});

test('entrées invalides : refusées avant tout appel réseau', async () => {
  const s = faux();
  const bon = { action: 'create', title: 'Ok', start: '2026-12-07T09:00:00+01:00', end: '2026-12-07T10:00:00+01:00', allDay: false };
  for (const mauvais of [
    { ...bon, title: '   ' }, { ...bon, title: 'x'.repeat(81) }, { ...bon, title: 5 },
    { ...bon, end: '2026-12-07T08:00:00+01:00' }, { ...bon, end: bon.start },
    { ...bon, start: 'demain' }, { ...bon, start: '2026-02-30', end: '2026-03-01', allDay: true },
    { ...bon, start: '2026-12-07', end: '2026-12-08' }, { ...bon, allDay: 'oui' }, { ...bon, action: 'delete' }, null
  ]) await assert.rejects(creer(mauvais, opts(s)), (e) => e.status === 400);
  await assert.rejects(supprimer({ action: 'delete', id: '../x' }, opts(s)), (e) => e.status === 400);
  assert.equal(s.appels.length, 0);
});

test('erreurs Apple : 401 et 412 en messages courts, sans réponse brute', async () => {
  const refus = async () => new Response('secret-brut', { status: 401 });
  await assert.rejects(creer({ action: 'create', title: 'a', start: '2026-12-07', end: '2026-12-08', allDay: true }, { fetch: refus, env, now }), (e) => e.status === 502 && !/secret-brut/.test(e.message));
  const s = faux({ '/123/calendars/perso/u1.ics': ICS_ALARME });
  const f412 = async (u, i) => (i.method === 'DELETE' ? new Response(null, { status: 412 }) : s.f(u, i));
  await assert.rejects(supprimer({ action: 'delete', id: ID1 }, { fetch: f412, env, now }), (e) => e.status === 409);
});
