// Tests de collectors/bluesky.mjs : node --test collectors/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toBluesky, shouldStop } from './bluesky.mjs';

const timeline = () => JSON.parse(readFileSync(new URL('./fixtures/bluesky-timeline.json', import.meta.url), 'utf8'));
const SELF = 'did:plc:self';
const R = { fenetreHeures: 10, top: 5, prioritaires: [] };
const NOW = new Date('2026-12-06T12:00:00Z');

test('exclut réponse, vieux post republié et post > 10 h ; dédoublonne ; garde les republications récentes', () => {
  const d = toBluesky(timeline().feed, R, NOW, SELF);
  assert.equal(d.updatedAt, NOW.toISOString());
  assert.equal(d.windowHours, 10);
  assert.deepEqual(d.followed.map((p) => p.authorHandle), ['alice.example.com']);
  assert.deepEqual(d.posts.map((p) => p.authorHandle), ['erin.example.com']);
});

test('format : url, nom affiché, compteurs, aucun identifiant ni abonnement', () => {
  const [p] = toBluesky(timeline().feed, R, NOW, SELF).followed;
  assert.ok(!JSON.stringify(toBluesky(timeline().feed, R, NOW, SELF)).includes('graph.follow'));
  assert.equal(p.url, 'https://bsky.app/profile/alice.example.com/post/3kaaa');
  assert.equal(p.authorName, 'Alice');
  assert.equal(p.createdAt, '2026-12-06T10:00:00.000Z');
  assert.equal(p.likes + p.reposts, 14);
  assert.ok(!JSON.stringify(toBluesky(timeline().feed, R, NOW, SELF)).includes('bob.example.com'));
});

test('posts du titulaire exclus (et présents sans selfDid : garde-fou du test)', () => {
  assert.ok(!JSON.stringify(toBluesky(timeline().feed, R, NOW, SELF)).includes('titulaire'));
  assert.ok(toBluesky(timeline().feed, R, NOW).posts.some((p) => p.authorHandle === 'titulaire.example.com'));
});

test('posts étiquetés adulte ou choquant exclus', () => {
  assert.ok(!JSON.stringify(toBluesky(timeline().feed, R, NOW, SELF)).includes('gina.example.com'));
  const mk = (val) => ({ post: { uri: `at://x/p/${val}`, author: { handle: 'a.example.com' }, record: { text: '', createdAt: '2026-12-06T11:00:00Z' }, labels: [{ val }], indexedAt: '2026-12-06T11:00:00Z' } });
  assert.deepEqual(toBluesky(['porn', 'sexual', 'nudity', 'graphic-media', 'gore'].map(mk), R, NOW).posts, []);
  assert.equal(toBluesky([mk('autre')], R, NOW).posts.length, 1);
});

test('réponse détectée aussi par record.reply', () => {
  const feed = [{ post: { uri: 'at://x/p/1', author: { handle: 'a.example.com' }, record: { text: 'r', createdAt: '2026-12-06T11:00:00Z', reply: {} }, indexedAt: '2026-12-06T11:00:00Z' } }];
  assert.deepEqual(toBluesky(feed, R, NOW).posts, []);
});

test('classement par likes + reposts, 5 au maximum, texte coupé à 300', () => {
  const feed = Array.from({ length: 8 }, (_, i) => ({
    post: {
      uri: `at://did:plc:x/app.bsky.feed.post/${i}`,
      author: { handle: `u${i}.example.com`, displayName: '' },
      record: { text: 'é'.repeat(400), createdAt: '2026-12-06T11:00:00Z' },
      likeCount: i, repostCount: 0, indexedAt: '2026-12-06T11:00:00Z'
    }
  }));
  const d = toBluesky(feed, R, NOW);
  assert.deepEqual(d.posts.map((p) => p.likes), [7, 6, 5, 4, 3]);
  assert.equal(d.posts[0].text.length, 300);
  assert.equal(d.posts[0].authorName, 'u7.example.com');
});

test('ex aequo : le plus récent d’abord', () => {
  const mk = (i, createdAt) => ({ post: { uri: `at://x/p/${i}`, author: { handle: `u${i}.example.com` }, record: { text: '', createdAt }, likeCount: 3, indexedAt: createdAt } });
  const d = toBluesky([mk(1, '2026-12-06T09:00:00Z'), mk(2, '2026-12-06T11:00:00Z')], R, NOW);
  assert.deepEqual(d.posts.map((p) => p.authorHandle), ['u2.example.com', 'u1.example.com']);
});

test('arrêt de pagination', () => {
  const old = { post: { indexedAt: '2026-12-03T08:00:00Z' }, reason: { indexedAt: '2026-12-06T11:30:00Z' } };
  assert.equal(shouldStop({ feed: [old], cursor: 'c' }, 10, NOW), false); // vieux post republié récemment
  assert.equal(shouldStop({ feed: [{ post: { indexedAt: '2026-12-06T01:00:00Z' } }], cursor: 'c' }, 10, NOW), true);
  assert.equal(shouldStop({ feed: [old] }, 10, NOW), true); // plus de curseur
});

test('liste vide valide ; fil illisible : erreur', () => {
  assert.deepEqual(toBluesky([], R, NOW).posts, []);
  assert.throws(() => toBluesky(undefined, R, NOW));
});

test('réglages : top et fenêtre publiés ; top 2 coupe les deux listes', () => {
  const d = toBluesky(timeline().feed, { ...R, top: 2, fenetreHeures: 24 }, NOW, SELF);
  assert.equal(d.top, 2);
  assert.equal(d.windowHours, 24);
  assert.ok(d.followed.length <= 2 && d.posts.length <= 2);
});

test('comptes prioritaires : leur meilleur post passe en tête de followed, même avec peu de j’aime ; liste vide sans effet', () => {
  const mk = (i, handle, likes, following) => ({ post: { uri: `at://x/p/${i}`, author: { handle, viewer: following ? { following: 'x' } : {} }, record: { text: '', createdAt: '2026-12-06T11:00:00Z' }, likeCount: likes, indexedAt: '2026-12-06T11:00:00Z' } });
  const feed = [mk(1, 'gros.example.com', 50, true), mk(2, 'petit.example.com', 1, false), mk(3, 'petit.example.com', 0, false)];
  assert.deepEqual(toBluesky(feed, R, NOW).followed.map((p) => p.authorHandle), ['gros.example.com']);
  const d = toBluesky(feed, { ...R, prioritaires: ['Petit.example.com'] }, NOW);
  assert.deepEqual(d.followed.map((p) => p.uri), ['at://x/p/2', 'at://x/p/1']);
  assert.deepEqual(d.posts.map((p) => p.uri), ['at://x/p/3']);
});
