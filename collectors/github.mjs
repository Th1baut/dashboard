// Collecteur GitHub : activité du dépôt public du dashboard → <sortie>/github.json
// Doc : https://docs.github.com/en/rest/repos/repos#get-a-repository
//       https://docs.github.com/en/rest/commits/commits#list-commits
//       https://docs.github.com/en/rest/pulls/pulls#list-pull-requests
//       https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api (60/h sans jeton, 1000/h avec GITHUB_TOKEN d'Actions)
// Usage : [GITHUB_TOKEN=…] node collectors/github.mjs <dossier-de-sortie>
// Appels : 3 par dépôt (dépôt, dernier commit, PR ouvertes). Le jeton est facultatif et jamais écrit.
// Aucun nom d'auteur de commit n'est lu ni publié.

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// À déplacer dans config/reglages.json par une future tâche.
const GITHUB_ACCOUNT = 'Th1baut';
const GITHUB_REPOS = ['dashboard'];

const OUT_DIR = process.argv[2] ?? 'web/dist/data';
const UA = 'dashboard-maison (affichage personnel)';

/** repo : GET /repos/…, commits : GET …/commits?per_page=1, pulls : GET …/pulls?state=open. Renvoie un GithubRepo, ou null (fork/archivé). */
export function toGithubRepo(repo, commits, pulls) {
  if (!repo?.name || !repo.html_url || !repo.pushed_at || !Number.isInteger(repo.open_issues_count)) throw new Error('réponse dépôt GitHub illisible');
  if (!Array.isArray(commits) || !Array.isArray(pulls)) throw new Error('réponse commits/PR GitHub illisible');
  if (repo.fork || repo.archived) return null;
  const c = commits[0];
  const message = c?.commit?.message?.split('\n')[0].trim().slice(0, 100);
  const date = c?.commit?.committer?.date;
  return {
    name: repo.name,
    url: repo.html_url,
    description: repo.description ?? null,
    pushedAt: repo.pushed_at,
    lastCommit: message && date && c.html_url ? { message, date, url: c.html_url } : null,
    openIssues: Math.max(0, repo.open_issues_count - pulls.length), // open_issues_count compte les PR
    openPulls: pulls.length, // shortcut: plafonné à 100 (per_page), largement assez ici
  };
}

export function toGithub(repos, now = new Date()) {
  const list = repos.filter(Boolean).sort((a, b) => b.pushedAt.localeCompare(a.pushedAt));
  return { updatedAt: now.toISOString(), repos: list };
}

async function getJson(path) {
  const headers = { 'User-Agent': UA, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com${path}`, { headers, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`réponse ${res.status} de api.github.com${path.split('?')[0]}`);
  return res.json();
}

async function main() {
  const repos = [];
  for (const name of GITHUB_REPOS) {
    const base = `/repos/${GITHUB_ACCOUNT}/${name}`;
    const repo = await getJson(base);
    const commits = await getJson(`${base}/commits?per_page=1`);
    const pulls = await getJson(`${base}/pulls?state=open&per_page=100`);
    repos.push(toGithubRepo(repo, commits, pulls));
  }
  const data = toGithub(repos);
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(join(OUT_DIR, 'github.json'), JSON.stringify(data, null, 2));
  console.log(`github.json écrit (${data.repos.length} dépôt(s))`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    // L'ancien github.json reste en ligne.
    console.error('Collecteur GitHub en échec :', err.message);
    process.exitCode = 1;
  });
}
