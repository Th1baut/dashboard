import type { ReactNode } from 'react';

/** Pastille « données du … » + bouton de mise à jour manuelle (onUpdate relit le JSON du bloc ; sans lui, recharge la page). */
export function StalePill({ label, onUpdate }: { label?: string | null; onUpdate?: () => void }) {
  return (
    <>
      {label && <span className="stale-pill c">{label}</span>}
      <button type="button" className="update-btn c" onClick={onUpdate ?? (() => window.location.reload())}>update</button>
    </>
  );
}

/** En-tête de section (Per Aspera). */
export function Directive({ children, stale, update, onUpdate }: { children: ReactNode; stale?: string | null; update?: boolean; onUpdate?: () => void }) {
  return (
    <div className="directive c">
      <span className="directive-dots" aria-hidden="true" />
      {children}
      {(stale || update) && <StalePill label={stale} onUpdate={onUpdate} />}
    </div>
  );
}

/** Emplacement réservé pour un bloc qui arrivera dans une version suivante. */
export function Upcoming({ title, version, note, dark = false }: { title: string; version: string; note: string; dark?: boolean }) {
  return (
    <section className={dark ? 'panel panel-dark upcoming' : 'panel panel-light upcoming'}>
      <div className="panel-head">
        <h2 className="c">{title}</h2>
        <span className="c tag">{version}</span>
      </div>
      <p>{note}</p>
    </section>
  );
}
