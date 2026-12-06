import { useEffect, useState } from 'react';
import { useJson } from '../hooks';
import type { GithubData, GithubRepo, NotionData, NotionTask } from '../types';
import { Directive } from './Panel';
import { Rolling } from './Rolling';
import { STALE_HOURS } from '../wasteLogic';

// Réglages
const NOTION_REFRESH_MS = 30 * 60 * 1000;
const GITHUB_REFRESH_MS = 30 * 60 * 1000;
const FILL_DELAY_MS = 300; // délai avant que la jauge et les chiffres se remplissent

const stale = (iso: string, now: Date) => now.getTime() - Date.parse(iso) > STALE_HOURS * 3600e3;

function ago(iso: string, now: Date) {
  const min = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60e3));
  if (min < 2) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  if (min < 48 * 60) return `il y a ${Math.round(min / 60)} h`;
  return `il y a ${Math.round(min / 1440)} j`;
}

const Ext = () => (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
);

/** Bloc Projets : prochaine tâche Notion + activité GitHub ; chaque moitié survit à l'absence de l'autre. */
export function Projects({ now }: { now: Date }) {
  const { data: notion, error: nErr } = useJson<NotionData>('data/notion.json', NOTION_REFRESH_MS);
  const { data: github, error: gErr } = useJson<GithubData>('data/github.json', GITHUB_REFRESH_MS);
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setFilled(true), FILL_DELAY_MS);
    return () => clearTimeout(t);
  }, []);

  return (
    <section className="panel panel-light projects" aria-label="Projets">
      <Directive>DIRECTIVE : PROJETS</Directive>
      {notion ? <Tasks d={notion} now={now} filled={filled} /> : (
        <p className="proj-sub">{nErr ? 'Tâches indisponibles pour le moment.' : 'Chargement…'}</p>
      )}
      {github ? <Repos d={github} now={now} /> : (
        <p className="proj-sub">{gErr ? 'GitHub indisponible pour le moment.' : 'Chargement…'}</p>
      )}
    </section>
  );
}

function Tasks({ d, now, filled }: { d: NotionData; now: Date; filled: boolean }) {
  const [first, ...rest] = d.next;
  const pct = d.total > 0 ? Math.min(100, (d.done / d.total) * 100) : 0;
  return (
    <div className="proj-tasks">
      {first ? (
        <a className="proj-first" href={first.url} target="_blank" rel="noopener noreferrer">
          <span className="c proj-n">{first.order}</span>
          <span className="proj-main">
            <span className="proj-title">{first.title}</span>
            <span className="c proj-meta">
              {[first.version, first.agent].filter(Boolean).join(' · ')}
              {first.status === 'En cours' && <span className="proj-pill">EN COURS</span>}
            </span>
          </span>
          <Ext />
        </a>
      ) : (
        <p className="proj-sub">Aucune tâche à venir.</p>
      )}
      {rest.map((t: NotionTask) => (
        <a key={t.order} className="proj-next" href={t.url} target="_blank" rel="noopener noreferrer">
          <span className="c proj-n-sm">{t.order}</span>
          <span className="proj-next-title">{t.title}</span>
        </a>
      ))}
      <div className="proj-progress c">
        <div className="proj-bar" role="progressbar" aria-valuemin={0} aria-valuemax={d.total} aria-valuenow={d.done} aria-label="Avancement du backlog">
          <div className="proj-fill" style={{ width: filled ? `${pct}%` : '0%' }} />
        </div>
        <span className="proj-count"><Rolling value={String(filled ? d.done : 0).padStart(String(d.total).length, '0')} /> / {d.total}</span>
        {d.blocked > 0 && <span className="proj-blocked">{d.blocked} bloquée{d.blocked > 1 ? 's' : ''}</span>}
      </div>
      {stale(d.updatedAt, now) && <p className="proj-stale c">PLUS À JOUR · tâches anciennes</p>}
    </div>
  );
}

function Repos({ d, now }: { d: GithubData; now: Date }) {
  return (
    <div className="proj-repos">
      {d.repos.map((r: GithubRepo) => (
        <a key={r.name} className="proj-repo" href={r.lastCommit?.url ?? r.url} target="_blank" rel="noopener noreferrer">
          <span className="c proj-repo-name">{r.name}</span>
          <span className="proj-commit">{r.lastCommit ? `${r.lastCommit.message}` : 'Aucun commit'}</span>
          <span className="c proj-repo-meta">
            {ago(r.lastCommit?.date ?? r.pushedAt, now)} · {r.openPulls} PR · {r.openIssues} issue{r.openIssues > 1 ? 's' : ''}
          </span>
        </a>
      ))}
      {stale(d.updatedAt, now) && <p className="proj-stale c">PLUS À JOUR · activité ancienne</p>}
    </div>
  );
}
