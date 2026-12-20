import { useEffect, useState } from 'react';
import { useJson } from '../hooks';
import type { NotionData, NotionProject } from '../types';
import { isStale } from '../stale';
import { STALE_HOURS } from '../wasteLogic';
import { Directive } from './Panel';

// Réglages
const NOTION_REFRESH_MS = 30 * 60 * 1000;
const FILL_DELAY_MS = 300; // délai avant que les jauges se remplissent

const STATUS_CLASS: Record<NotionProject['status'], string> = { 'En cours': 'encours', 'À faire': 'afaire', 'Bloqué': 'bloque' };

/** Bloc Projets : un projet Notion par ligne (étape, statut, tâche en cours, avancement). */
export function Projects({ now }: { now: Date }) {
  const { data, error, reload } = useJson<NotionData>('data/notion.json', NOTION_REFRESH_MS);
  const projects = data?.projects; // absent d'un ancien notion.json : traité comme indisponible
  const [filled, setFilled] = useState(false);
  const loaded = !!projects;
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => setFilled(true), FILL_DELAY_MS);
    return () => clearTimeout(t);
  }, [loaded]);

  return (
    <section className="panel panel-light projects" aria-label="Projets">
      <Directive stale={data && isStale(data.updatedAt, now, STALE_HOURS) ? 'PLUS À JOUR' : null} update onUpdate={reload}>PROJETS</Directive>
      {!projects ? (
        <p className="proj-sub">{data || error ? 'Projets indisponibles pour le moment.' : 'Chargement…'}</p>
      ) : projects.length === 0 ? (
        <p className="proj-sub">Aucun projet en cours.</p>
      ) : (
        <ul className="proj-list">
          {projects.map((p) => (
            <li key={p.url}>
              <a className="proj-row" href={p.url} target="_blank" rel="noopener noreferrer">
                <span className="proj-head c">
                  <span className="proj-name">{p.name}</span>
                  <span className="proj-space">{p.space}</span>
                  <span className="proj-step">{p.step}/{p.total}</span>
                  <span className={`proj-status ${STATUS_CLASS[p.status]}`}>{p.status.toUpperCase()}</span>
                </span>
                <span className="proj-title">{p.title}</span>
                <span className="proj-bar" role="progressbar" aria-label={`Avancement de ${p.name}`} aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.done}>
                  <span className="proj-fill" style={{ width: filled && p.total > 0 ? `${Math.min(100, (p.done / p.total) * 100)}%` : '0%' }} />
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
