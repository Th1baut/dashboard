// Tests de collectors/press.mjs : node --test collectors/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toPress } from './press.mjs';

const fx = (n) => readFileSync(new URL(`./fixtures/press-${n}.xml`, import.meta.url), 'utf8');
const NOW = new Date('2026-12-05T20:00:00Z');
const item = (title, link, date, guid = link) =>
  `<item><title>${title}</title><link>${link}</link><guid>${guid}</guid><pubDate>${date}</pubDate></item>`;
const feed = (...items) => `<rss><channel>${items.join('')}</channel></rss>`;

test('extraits réels : 12 titres, triés du plus récent au plus ancien', () => {
  const d = toPress({ lemonde: fx('lemonde'), asi: fx('asi'), lesjours: fx('lesjours') }, NOW);
  assert.equal(d.updatedAt, NOW.toISOString());
  assert.equal(d.items.length, 12);
  const dates = d.items.map((i) => i.publishedAt);
  assert.deepEqual(dates, [...dates].sort().reverse());
  for (const i of d.items) {
    assert.deepEqual(Object.keys(i).sort(), ['id', 'publishedAt', 'source', 'title', 'url']);
    assert.match(i.publishedAt, /^\d{4}-\d\d-\d\dT.*Z$/);
  }
});

test('CDATA, entités et dates RFC 822 (avec fuseau)', () => {
  const d = toPress({ asi: fx('asi') }, NOW);
  assert.equal(d.items[0].title, 'Pas vu aux JT : le porte-parole du RN au mariage d\'un "nazi convaincu"');
  assert.equal(d.items[0].publishedAt, '2026-12-05T18:18:22.000Z'); // 19:18 +0100
});

test('entités HTML décodées', () => {
  const xml = feed(item('A &amp; B &#039;c&#039; &#x27;d&#x27;&nbsp;e &laquo;f&raquo;', 'https://x.fr/1', 'Sat, 05 Dec 2026 10:00:00 GMT'));
  assert.equal(toPress({ asi: xml }, NOW).items[0].title, "A & B 'c' 'd' e «f»");
});

test('utm_* retirés, id = guid propre', () => {
  const d = toPress({ lesjours: fx('lesjours') }, NOW);
  for (const i of d.items) {
    assert.ok(!i.url.includes('utm_'), i.url);
    assert.equal(i.id, i.url);
  }
});

test('id = URL nettoyée si le guid n’est pas une URL', () => {
  const xml = feed(item('T', 'https://x.fr/a?utm_source=rss&k=1', 'Sat, 05 Dec 2026 10:00:00 GMT', 'abc-123'));
  const [i] = toPress({ lesjours: xml }, NOW).items;
  assert.equal(i.url, 'https://x.fr/a?k=1');
  assert.equal(i.id, 'https://x.fr/a?k=1');
});

test('doublons éliminés (même guid, ou même URL avec et sans utm)', () => {
  const xml = feed(
    item('Un', 'https://x.fr/a', 'Sat, 05 Dec 2026 10:00:00 GMT'),
    item('Un bis', 'https://x.fr/a?utm_medium=RSS', 'Sat, 05 Dec 2026 09:00:00 GMT', 'autre')
  );
  assert.equal(toPress({ lesjours: xml, asi: xml }, NOW).items.length, 1);
});

test('plafond : 15 titres au plus, dont 8 du Monde au plus', () => {
  const many = (prefix, n) => feed(...Array.from({ length: n }, (_, k) =>
    item(`${prefix}${k}`, `https://x.fr/${prefix}/${k}`, `Sat, 05 Dec 2026 ${String(19 - k).padStart(2, '0')}:00:00 GMT`)));
  const d = toPress({ lemonde: many('m', 12), asi: many('a', 4), lesjours: many('j', 3) }, NOW);
  assert.equal(d.items.length, 15);
  assert.equal(d.items.filter((i) => i.source === 'lemonde').length, 8);
  assert.equal(d.items.filter((i) => i.source !== 'lemonde').length, 7);
});

test('protocole autre que http(s) écarté', () => {
  const xml = feed(
    item('Piège', 'javascript:alert(1)', 'Sat, 05 Dec 2026 10:00:00 GMT'),
    item('Piège 2', 'data:text/html,x', 'Sat, 05 Dec 2026 10:00:00 GMT'),
    item('Bon', 'https://x.fr/ok', 'Sat, 05 Dec 2026 09:00:00 GMT')
  );
  assert.deepEqual(toPress({ asi: xml }, NOW).items.map((i) => i.title), ['Bon']);
});

test('balises HTML retirées des titres, « &lt; » conservé', () => {
  const xml = feed(item('<![CDATA[<b>Gras</b> et <i>italique</i> &lt; 3]]>', 'https://x.fr/1', 'Sat, 05 Dec 2026 10:00:00 GMT'));
  assert.equal(toPress({ asi: xml }, NOW).items[0].title, 'Gras et italique < 3');
});

test('item daté de plus d’1 h dans le futur ignoré', () => {
  const xml = feed(
    item('Futur', 'https://x.fr/f', 'Sat, 05 Dec 2026 21:30:00 GMT'),
    item('Presque', 'https://x.fr/p', 'Sat, 05 Dec 2026 20:30:00 GMT')
  );
  assert.deepEqual(toPress({ asi: xml }, NOW).items.map((i) => i.title), ['Presque']);
});

test('un flux manquant ou vide : les autres sont gardés', () => {
  assert.equal(toPress({ asi: fx('asi') }, NOW).items.length, 4);
  assert.deepEqual(toPress({ asi: '<rss></rss>' }, NOW).items, []);
});
