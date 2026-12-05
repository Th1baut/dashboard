// Collecteur revue de presse : flux RSS publics (sans clé) → <sortie>/press.json
// Sources (docs/plans/V0.2.md §2.1 à 2.3) :
//   Le Monde « À la une » https://www.lemonde.fr/rss/une.xml
//   Arrêt sur images      https://api.arretsurimages.net/api/public/rss/all-content
//   Les Jours             https://lesjours.fr/rss.xml
// Usage : node collectors/press.mjs <dossier-de-sortie>
// Un appel par flux et par exécution. On ne publie que titre, lien, date.

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT_DIR = process.argv[2] ?? 'web/dist/data';
const MAX_ITEMS = 15;
const MAX_LEMONDE = 8; // réponse de Thibaut : laisser de la place aux deux autres sources

export const FEEDS = {
  lemonde: 'https://www.lemonde.fr/rss/une.xml',
  asi: 'https://api.arretsurimages.net/api/public/rss/all-content',
  lesjours: 'https://lesjours.fr/rss.xml'
};

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', hellip: '…', rsquo: '’', lsquo: '‘', ndash: '–', mdash: '—' };

// shortcut: seules les entités courantes sont connues, les autres restent telles quelles ; compléter si un titre en montre une.
function decode(s, stripTags = false) {
  s = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  // Balises retirées avant le décodage des entités : « &lt; » dans un titre reste un « < » légitime.
  if (stripTags) s = s.replace(/<[^>]+>/g, '');
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

function tag(block, name, stripTags) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decode(m[1], stripTags) : '';
}

function cleanUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return ''; // pas de javascript:, data:…
    for (const k of [...u.searchParams.keys()]) if (k.toLowerCase().startsWith('utm_')) u.searchParams.delete(k);
    return u.toString();
  } catch {
    return '';
  }
}

function parseFeed(xml, source, now) {
  const items = [];
  for (const [, block] of xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/gi)) {
    const title = tag(block, 'title', true);
    const url = cleanUrl(tag(block, 'link'));
    const date = new Date(tag(block, 'pubDate')); // RFC 822 compris par Date
    if (!title || !url || Number.isNaN(date.getTime())) continue;
    if (date.getTime() > now.getTime() + 3600_000) continue; // daté du futur (> 1 h) : ignoré
    const guid = tag(block, 'guid');
    const guidUrl = /^https?:\/\//.test(guid) ? cleanUrl(guid) : '';
    items.push({ id: guidUrl || url, source, title, url, publishedAt: date.toISOString() });
  }
  return items;
}

/** xmlParSource : { lemonde?: string, asi?: string, lesjours?: string } (XML brut des flux disponibles). */
export function toPress(xmlParSource, now = new Date()) {
  const all = Object.entries(xmlParSource).flatMap(([source, xml]) => parseFeed(xml, source, now));
  all.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const seen = new Set();
  const items = [];
  let lemonde = 0;
  for (const it of all) {
    if (items.length >= MAX_ITEMS) break;
    if (seen.has(it.id) || seen.has(it.url)) continue;
    if (it.source === 'lemonde' && lemonde >= MAX_LEMONDE) continue;
    seen.add(it.id);
    seen.add(it.url);
    if (it.source === 'lemonde') lemonde++;
    items.push(it);
  }
  return { updatedAt: now.toISOString(), items };
}

async function fetchFeed(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'dashboard-maison (lecteur RSS personnel)', Accept: 'application/rss+xml, application/xml, text/xml' },
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error(`réponse ${res.status}`);
  return res.text();
}

async function main() {
  const xml = {};
  const echecs = [];
  await Promise.all(
    Object.entries(FEEDS).map(async ([source, url]) => {
      try {
        const texte = await fetchFeed(url);
        // 200 mais rien de lisible (page anti-robots…) : échec de la source.
        if (toPress({ [source]: texte }).items.length === 0) throw new Error('aucun article lisible');
        xml[source] = texte;
      } catch (err) {
        echecs.push(source);
        console.log(`::warning::Flux presse ${source} en échec : ${err.message}`);
      }
    })
  );
  if (echecs.length === Object.keys(FEEDS).length) throw new Error('les trois flux ont échoué');
  const data = toPress(xml);
  if (data.items.length === 0) throw new Error('aucun article lisible dans les flux');
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(join(OUT_DIR, 'press.json'), JSON.stringify(data, null, 2));
  const par = {};
  for (const it of data.items) par[it.source] = (par[it.source] ?? 0) + 1;
  console.log(`press.json écrit (${data.items.length} titres : ${JSON.stringify(par)}${echecs.length ? `, flux en échec : ${echecs}` : ''})`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    // L'ancien press.json reste en ligne.
    console.error('Collecteur presse en échec :', err.message);
    process.exitCode = 1;
  });
}
