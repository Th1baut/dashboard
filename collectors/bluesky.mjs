// Collecteur Bluesky : top des comptes suivis + top du fil « abonnements » → <sortie>/bluesky.json
// Fenêtre, taille du top et comptes prioritaires : config/reglages.json, clé bluesky.
// Doc : https://docs.bsky.app/docs/api/app-bsky-feed-get-timeline
//       https://docs.bsky.app/docs/api/com-atproto-server-create-session
//       https://docs.bsky.app/docs/advanced-guides/rate-limits (createSession : 30/5 min, 300/jour)
// Usage : BLUESKY_HANDLE=… BLUESKY_APP_PASSWORD=… node collectors/bluesky.mjs <dossier-de-sortie>
// Une seule createSession par exécution. Ni l'identifiant, ni le mot de passe, ni le jeton ne sont affichés ni écrits.

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lireReglages } from './reglages.mjs';

const OUT_DIR = process.argv[2] ?? 'web/dist/data';
const API = 'https://bsky.social/xrpc';
const UA = 'dashboard-maison (affichage personnel)';
const MAX_PAGES = 10;
const TEXT_MAX = 300;
// Étiquettes de modération écartées ; « gore » est l'ancien nom (remplacé par graphic-media) mais encore présent sur d'anciens posts.
const LABELS_EXCLUS = ['porn', 'sexual', 'nudity', 'graphic-media', 'gore'];

// Date du post = record.createdAt (vraie date d'écriture, celle affichée « il y a 3 h »),
// repli sur indexedAt ; la date de republication (reason) n'est jamais utilisée pour le filtre.
const postDate = (post) => new Date(post.record?.createdAt ?? post.indexedAt).getTime();

// Le fil est trié par date d'apparition (republication comprise) : sert à arrêter la pagination.
export const feedSortDate = (item) => new Date(item.reason?.indexedAt ?? item.post?.indexedAt).getTime();

/** Arrêt de la pagination : plus de page suivante, ou dernière entrée (date d'apparition) hors fenêtre. */
export function shouldStop(page, fenetreHeures, now = new Date()) {
  const last = page.feed?.at(-1);
  return !page.cursor || !last || feedSortDate(last) < now.getTime() - fenetreHeures * 3600e3;
}

/**
 * feed : éléments de getTimeline (toutes pages concaténées). Republications gardées (réponse 3 du plan).
 * reglages : { fenetreHeures, top, prioritaires } (clé bluesky des réglages).
 * selfDid : did du titulaire du compte ; ses propres posts sont exclus (sinon son identité fuit dans le JSON).
 */
export function toBluesky(feed, { fenetreHeures, top, prioritaires }, now = new Date(), selfDid) {
  if (!Array.isArray(feed)) throw new Error('fil illisible (feed absent)');
  const cutoff = now.getTime() - fenetreHeures * 3600e3;
  const seen = new Set();
  const followedUris = new Set();
  const posts = [];
  for (const { post, reply } of feed) {
    if (reply || post?.record?.reply || !post?.uri || seen.has(post.uri)) continue;
    if (selfDid && post.author?.did === selfDid) continue;
    if (post.labels?.some((l) => LABELS_EXCLUS.includes(l.val))) continue;
    const created = postDate(post);
    if (Number.isNaN(created) || created < cutoff || created > now.getTime() + 3600e3) continue;
    seen.add(post.uri);
    const handle = post.author?.handle;
    if (!handle) continue;
    // viewer.following n'existe que si le titulaire suit l'auteur ; l'URI du suivi n'est pas publiée.
    if (post.author.viewer?.following) followedUris.add(post.uri);
    posts.push({
      uri: post.uri,
      url: `https://bsky.app/profile/${handle}/post/${post.uri.split('/').pop()}`,
      authorName: post.author.displayName?.trim() || handle,
      authorHandle: handle,
      createdAt: new Date(created).toISOString(),
      text: String(post.record?.text ?? '').slice(0, TEXT_MAX),
      likes: post.likeCount ?? 0,
      reposts: post.repostCount ?? 0
    });
  }
  posts.sort((a, b) => b.likes + b.reposts - (a.likes + a.reposts) || b.createdAt.localeCompare(a.createdAt));
  // Comptes prioritaires : leur meilleur post de la fenêtre (posts est déjà classé) passe en tête de followed.
  const prio = new Set(prioritaires.map((h) => h.toLowerCase()));
  const best = new Map();
  for (const p of posts) {
    const h = p.authorHandle.toLowerCase();
    if (prio.has(h) && !best.has(h)) best.set(h, p);
  }
  const first = new Set([...best.values()].map((p) => p.uri));
  // followed : prioritaires puis auteurs suivis ; posts : top général, sans les posts déjà dans followed.
  const followed = [...posts.filter((p) => first.has(p.uri)), ...posts.filter((p) => followedUris.has(p.uri) && !first.has(p.uri))].slice(0, top);
  const shown = new Set(followed.map((p) => p.uri));
  return { updatedAt: now.toISOString(), windowHours: fenetreHeures, top, followed, posts: posts.filter((p) => !shown.has(p.uri)).slice(0, top) };
}

async function getJson(url, init = {}) {
  const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...init.headers }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`réponse ${res.status} de ${new URL(url).pathname}`);
  return res.json();
}

async function main() {
  const reglages = lireReglages().bluesky;
  const identifier = process.env.BLUESKY_HANDLE;
  const password = process.env.BLUESKY_APP_PASSWORD;
  if (!identifier || !password) throw new Error('variables BLUESKY_HANDLE et BLUESKY_APP_PASSWORD requises');

  const session = await getJson(`${API}/com.atproto.server.createSession`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password })
  });
  if (!session.accessJwt) throw new Error('jeton absent de la réponse');

  if (!session.did) throw new Error('did absent de la réponse');
  const feed = [];
  let cursor;
  for (let page = 0; page < MAX_PAGES; page++) {
    const qs = new URLSearchParams({ limit: '100' });
    if (cursor) qs.set('cursor', cursor);
    const res = await getJson(`${API}/app.bsky.feed.getTimeline?${qs}`, { headers: { Authorization: `Bearer ${session.accessJwt}` } });
    if (!Array.isArray(res.feed)) throw new Error('page du fil illisible');
    feed.push(...res.feed);
    cursor = res.cursor;
    if (shouldStop(res, reglages.fenetreHeures)) break;
  }

  const data = toBluesky(feed, reglages, new Date(), session.did);
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(join(OUT_DIR, 'bluesky.json'), JSON.stringify(data, null, 2));
  console.log(`bluesky.json écrit (${data.posts.length} post(s))`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    // L'ancien bluesky.json reste en ligne.
    console.error('Collecteur Bluesky en échec :', err.message);
    process.exitCode = 1;
  });
}
