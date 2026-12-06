// Tests de collectors/github.mjs : node --test collectors/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toGithubRepo, toGithub } from './github.mjs';

const fx = JSON.parse(readFileSync(new URL('./fixtures/github-repo.json', import.meta.url), 'utf8'));
const NOW = new Date('2026-12-06T12:00:00Z');

test('extrait réel : champs attendus, message à la 1re ligne, pas d\'auteur', () => {
  const r = toGithubRepo(fx.repo, fx.commits, fx.pulls);
  assert.equal(r.name, 'dashboard');
  assert.equal(r.openIssues, 0);
  assert.equal(r.openPulls, 0);
  assert.ok(!r.lastCommit.message.includes('\n'));
  assert.ok(r.lastCommit.message.length <= 100);
  assert.deepEqual(Object.keys(r.lastCommit), ['message', 'date', 'url']);
  const d = toGithub([r], NOW);
  assert.equal(d.updatedAt, NOW.toISOString());
  assert.ok(!/@|Co-Authored/.test(JSON.stringify(d)));
});

test('issues = open_issues_count − PR ; message coupé à 100 ; fork/archivé exclus', () => {
  const repo = { ...fx.repo, open_issues_count: 5 };
  const commits = [{ html_url: 'u', commit: { message: 'x'.repeat(150), committer: { date: 'd' } } }];
  const r = toGithubRepo(repo, commits, [{}, {}]);
  assert.equal(r.openIssues, 3);
  assert.equal(r.openPulls, 2);
  assert.equal(r.lastCommit.message.length, 100);
  assert.equal(toGithubRepo({ ...repo, fork: true }, commits, []), null);
  assert.equal(toGithubRepo({ ...repo, archived: true }, commits, []), null);
  assert.deepEqual(toGithub([null], NOW).repos, []);
});

test('dépôt sans commit → lastCommit null ; réponse invalide → erreur', () => {
  assert.equal(toGithubRepo(fx.repo, [], []).lastCommit, null);
  assert.throws(() => toGithubRepo({}, [], []), /illisible/);
  assert.throws(() => toGithubRepo(fx.repo, null, []), /illisible/);
});
