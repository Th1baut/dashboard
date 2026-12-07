// Tests de collectors/agenda.mjs : node --test collectors/ (agendas inventés, aucune donnée réelle)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toAgenda, expandIcs } from './agenda.mjs';

const cal = (...vevents) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${vevents.map((v) => `BEGIN:VEVENT\r\n${v}\r\nEND:VEVENT\r\n`).join('')}END:VCALENDAR\r\n`;
const run = (ics, now = '2026-12-06T10:00:00Z') => toAgenda([{ cal: 'perso', texts: [ics] }], [], new Date(now)).events;
const WEEKLY = 'UID:a1\r\nSUMMARY:Cours\r\nDTSTART;TZID=Europe/Paris:20261102T180000\r\nDTEND;TZID=Europe/Paris:20261102T190000\r\nRRULE:FREQ=WEEKLY;BYDAY=MO';

test('jours : aujourd\'hui, demain et après-demain à Paris, même si le serveur est en UTC', () => {
  const d = toAgenda([], [], new Date('2026-12-06T23:30:00Z'));
  assert.deepEqual(d.days, ['2026-12-07', '2026-12-08', '2026-12-09']);
  assert.deepEqual(d.events, []);
});

test('hebdomadaire : tombe le lundi 7/12, pas le dimanche', () => {
  const e = run(cal(WEEKLY));
  assert.equal(e.length, 1);
  assert.equal(e[0].start, '2026-12-07T18:00:00+01:00');
  assert.equal(e[0].end, '2026-12-07T19:00:00+01:00');
  assert.equal(e[0].cal, 'perso');
});

test('editable : perso simple oui ; répété, déplacé ou enfant non', () => {
  assert.equal(run(cal('UID:s\r\nSUMMARY:Un\r\nDTSTART:20261206T080000Z'))[0].editable, true);
  assert.equal(run(cal(WEEKLY))[0].editable, undefined);
  const deplace = run(cal('UID:a1\r\nRECURRENCE-ID;TZID=Europe/Paris:20261207T180000\r\nSUMMARY:D\r\nDTSTART;TZID=Europe/Paris:20261207T200000'))[0];
  assert.equal(deplace.editable, undefined);
  const enfant = toAgenda([{ cal: 'enfant', texts: [cal('UID:s\r\nSUMMARY:Un\r\nDTSTART:20261206T080000Z')] }], [], new Date('2026-12-06T10:00:00Z')).events[0];
  assert.equal('editable' in enfant, false);
});

test('EXDATE retire l\'occurrence', () => {
  assert.deepEqual(run(cal(WEEKLY + '\r\nEXDATE;TZID=Europe/Paris:20261207T180000')), []);
});

test('RECURRENCE-ID remplace l\'occurrence', () => {
  const e = run(cal(WEEKLY, 'UID:a1\r\nRECURRENCE-ID;TZID=Europe/Paris:20261207T180000\r\nSUMMARY:Déplacé\r\nDTSTART;TZID=Europe/Paris:20261207T200000\r\nDTEND;TZID=Europe/Paris:20261207T210000'));
  assert.equal(e.length, 1);
  assert.equal(e[0].title, 'Déplacé');
  assert.equal(e[0].start, '2026-12-07T20:00:00+01:00');
});

test('RECURRENCE-ID annulée : plus rien', () => {
  assert.deepEqual(run(cal(WEEKLY, 'UID:a1\r\nRECURRENCE-ID;TZID=Europe/Paris:20261207T180000\r\nSTATUS:CANCELLED\r\nDTSTART;TZID=Europe/Paris:20261207T180000')), []);
});

test('journée entière en premier, DTEND exclue', () => {
  const e = run(cal('UID:b\r\nSUMMARY:Un\r\nDTSTART:20261206T080000Z', 'UID:c\r\nSUMMARY:Férié\r\nDTSTART;VALUE=DATE:20261206\r\nDTEND;VALUE=DATE:20261207'));
  assert.deepEqual(e.map((x) => x.title), ['Férié', 'Un']);
  assert.equal(e[0].allDay, true);
  assert.equal(e[0].start, '2026-12-06');
  assert.equal(e[0].end, '2026-12-07');
});

test('UTC converti en heure de Paris, DURATION sans DTEND', () => {
  const e = run(cal('UID:u\r\nSUMMARY:Appel\r\nDTSTART:20261206T143000Z\r\nDURATION:PT1H30M'));
  assert.equal(e[0].start, '2026-12-06T15:30:00+01:00');
  assert.equal(e[0].end, '2026-12-06T17:00:00+01:00');
});

test('heure d\'été et d\'hiver : l\'événement quotidien de 9 h reste à 9 h', () => {
  const daily = cal('UID:d\r\nSUMMARY:Marche\r\nDTSTART;TZID=Europe/Paris:20260301T090000\r\nDTEND;TZID=Europe/Paris:20260301T093000\r\nRRULE:FREQ=DAILY');
  assert.deepEqual(run(daily, '2027-03-27T12:00:00Z').map((x) => x.start), ['2027-03-27T09:00:00+01:00', '2027-03-28T09:00:00+02:00', '2027-03-29T09:00:00+02:00']);
  assert.deepEqual(run(daily, '2026-10-24T12:00:00Z').map((x) => x.start), ['2026-10-24T09:00:00+02:00', '2026-10-25T09:00:00+01:00', '2026-10-26T09:00:00+01:00']);
});

test('chevauche minuit : affiché ; fini à minuit pile : absent', () => {
  const e = run(cal('UID:n\r\nSUMMARY:Nuit\r\nDTSTART;TZID=Europe/Paris:20261205T230000\r\nDTEND;TZID=Europe/Paris:20261206T010000'));
  assert.equal(e.length, 1);
  assert.equal(e[0].start, '2026-12-05T23:00:00+01:00');
  assert.deepEqual(run(cal('UID:m\r\nSUMMARY:Hier\r\nDTSTART;TZID=Europe/Paris:20261205T230000\r\nDTEND;TZID=Europe/Paris:20261206T000000')), []);
});

test('annulé ignoré ; COUNT et UNTIL respectés', () => {
  assert.deepEqual(run(cal('UID:x\r\nSTATUS:CANCELLED\r\nSUMMARY:Non\r\nDTSTART:20261206T080000Z')), []);
  const start = 'DTSTART;TZID=Europe/Paris:20261205T100000\r\nDTEND;TZID=Europe/Paris:20261205T110000\r\n';
  assert.equal(run(cal(`UID:c1\r\nSUMMARY:A\r\n${start}RRULE:FREQ=DAILY;COUNT=2`)).length, 1); // 5 et 6/12 : seul le 6 est dans la fenêtre
  assert.equal(run(cal(`UID:c2\r\nSUMMARY:A\r\n${start}RRULE:FREQ=DAILY;UNTIL=20261206T000000Z`)).length, 0);
});

test('règle non comprise : ignorée, comptée, rien ne plante', () => {
  const r = expandIcs(cal('UID:r\r\nSUMMARY:Mensuel\r\nDTSTART;TZID=Europe/Paris:20261206T100000\r\nRRULE:FREQ=MONTHLY;BYDAY=1SU'), 'perso', ['2026-12-06', '2026-12-07']);
  assert.equal(r.ignored, 1);
  assert.equal(r.events.length, 1);
});

test('fuseau inconnu : événement ignoré et compté', () => {
  const r = expandIcs(cal('UID:z\r\nSUMMARY:Outlook\r\nDTSTART;TZID=Romance Standard Time:20261206T100000'), 'perso', ['2026-12-06', '2026-12-07']);
  assert.deepEqual([r.events.length, r.ignored], [0, 1]);
});

test('lignes dépliées, échappements, titre plafonné, rien de privé dans la sortie', () => {
  const long = 'x'.repeat(100);
  const e = run(cal(`UID:secret-uid-123\r\nSUMMARY:Dîner\\, chez\r\n  Léa\r\nLOCATION:12 rue Inventée\r\nDESCRIPTION:privé\r\nATTENDEE:mailto:a@example.org\r\nDTSTART:20261206T180000Z`, `UID:l\r\nSUMMARY:${long}\r\nDTSTART:20261206T190000Z`));
  assert.equal(e[0].title, 'Dîner, chez Léa');
  assert.equal(e[1].title.length, 80);
  assert.deepEqual(Object.keys(e[0]), ['id', 'cal', 'title', 'start', 'end', 'allDay', 'editable']);
  assert.match(e[0].id, /^[0-9a-f]{12}$/);
  assert.doesNotMatch(JSON.stringify(e), /secret-uid|rue Inventée|privé|example\.org/);
});

test('missing signalé, absent sinon', () => {
  assert.deepEqual(toAgenda([], ['perso'], new Date()).missing, ['perso']);
  assert.equal('missing' in toAgenda([], [], new Date()), false);
});

test('même événement dans deux liens : une seule fois', () => {
  const ics = cal(WEEKLY);
  assert.equal(toAgenda([{ cal: 'perso', texts: [ics, ics] }], [], new Date('2026-12-06T10:00:00Z')).events.length, 1);
});

test('deux calendriers : tri commun et missing', () => {
  const d = toAgenda([
    { cal: 'perso', texts: [cal('UID:p\r\nSUMMARY:Tard\r\nDTSTART:20261206T170000Z')] },
    { cal: 'enfant', texts: [cal('UID:e\r\nSUMMARY:Tôt\r\nDTSTART:20261206T080000Z')] },
  ], ['enfant'], new Date('2026-12-06T07:00:00Z'));
  assert.deepEqual(d.events.map((e) => e.cal), ['enfant', 'perso']);
  assert.deepEqual(d.missing, ['enfant']);
});
