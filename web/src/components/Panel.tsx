import type { ReactNode } from 'react';

/** En-tête de section façon « DIRECTIVE : … » (Per Aspera). */
export function Directive({ children }: { children: ReactNode }) {
  return (
    <div className="directive c">
      <span className="directive-dots" aria-hidden="true" />
      {children}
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
