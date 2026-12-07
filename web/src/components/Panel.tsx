import type { ReactNode } from 'react';

/** Pastille « données du … » + bouton de mise à jour manuelle (recharge la page : tous les JSON sont relus). */
export function StalePill({ label }: { label?: string | null }) {
  return (
    <>
      {label && <span className="stale-pill c">{label}</span>}
      <button type="button" className="update-btn c" onClick={() => window.location.reload()}>update</button>
    </>
  );
}

/** En-tête de section (Per Aspera). */
export function Directive({ children, stale, update }: { children: ReactNode; stale?: string | null; update?: boolean }) {
  return (
    <div className="directive c">
      <span className="directive-dots" aria-hidden="true" />
      {children}
      {(stale || update) && <StalePill label={stale} />}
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
