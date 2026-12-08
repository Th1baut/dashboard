import { useState } from 'react';
import { useJson } from '../hooks';
import { BoutonAjouter, Fiche, Ouvre } from './AgendaEcriture';
import { isStale, staleLabel, STALE_FAST_H } from '../stale';
import { agendaView, hhmm, type EvView } from '../agendaLogic';
import type { AgendaCal, AgendaData, AgendaEvent } from '../types';
import { Directive } from './Panel';

const REFRESH_MS = 10 * 60 * 1000;
const CAL_LABEL: Record<AgendaCal, string> = { pro: 'pro', perso: 'perso', enfant: 'enfant' };

// Écriture d'agenda : constante remplacée au build, tout le code derrière disparaît sans le drapeau (OVH).
const ECRITURE = import.meta.env.VITE_AGENDA_ECRITURE === '1';

/** Bloc Agenda (lecture seule sur OVH) : en cours en bleu avec barre, prochain avec liseré qui respire, terminés qui glissent. */
export function Agenda({ now }: { now: Date }) {
  const { data, error, reload } = useJson<AgendaData>('data/agenda.json', REFRESH_MS);
  // undefined = fermée, null = ajout, événement = modification ou lecture
  const [fiche, setFiche] = useState<AgendaEvent | null | undefined>(undefined);
  // enfant : ni modifiable ni lien Outlook, donc pas de fiche
  const ouvrir = ECRITURE ? (e: AgendaEvent) => { if (e.editable || e.cal === 'pro') setFiche(e); } : undefined;
  const stale = data && isStale(data.updatedAt, now, STALE_FAST_H) ? staleLabel(data.updatedAt) : null;
  const days = data ? agendaView(data, now.getTime()) : [];
  const cals = data ? [...new Set(data.events.map((e) => e.cal))] : [];

  return (
    <section className="agenda" aria-label="Agenda">
      <Directive stale={stale} update onUpdate={reload}>AGENDA</Directive>
      {ECRITURE && <BoutonAjouter onClick={() => setFiche(null)} />}
      {ECRITURE && fiche !== undefined && <Fiche ev={fiche ?? undefined} onClose={() => { setFiche(undefined); reload(); }} />}
      {!data ? (
        <p className="proj-sub">{error ? 'Agenda indisponible pour le moment.' : 'Chargement…'}</p>
      ) : (
        <div className="ag-scroll">
          {days.length === 0 && <p className="proj-sub">Agenda pas encore à jour.</p>}
          {days.map((d) => (
            <div key={d.day} className="ag-day">
              <h3 className="c ag-day-title">{d.label}</h3>
              {d.allDay.length + d.timed.length === 0 ? (
                <p className="proj-sub">Rien de prévu</p>
              ) : (
                <ul className="ag-list">
                  {d.allDay.map((e) => <AllDay key={e.id} ev={e} onOpen={ouvrir} />)}
                  {d.timed.map((v) => <Timed key={v.ev.id} v={v} onOpen={ouvrir} />)}
                </ul>
              )}
            </div>
          ))}
          {data.missing && data.missing.length > 0 && (
            <p className="ag-missing">Agenda non lu : {data.missing.map((c) => CAL_LABEL[c]).join(', ')}</p>
          )}
          {cals.length > 1 && (
            <p className="c ag-legend">
              {cals.map((c) => <span key={c}><i className={`ag-dot cal-${c}`} aria-hidden="true" />{CAL_LABEL[c].toUpperCase()}</span>)}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

type Ouvrir = ((e: AgendaEvent) => void) | undefined;

function AllDay({ ev, onOpen }: { ev: AgendaEvent; onOpen: Ouvrir }) {
  return (
    <li className={`ag-ev ag-allday cal-${ev.cal}`}>
      {ECRITURE && <Ouvre ev={ev} onOpen={onOpen} />}
      <div className="ag-row">
        <span className="ag-sep" aria-hidden="true">:</span>
        <span className="c ag-time">JOUR</span>
        <span className="ag-title">{ev.title}</span>
      </div>
    </li>
  );
}

function Timed({ v, onOpen }: { v: EvView; onOpen: Ouvrir }) {
  const { ev, state } = v;
  return (
    <li className={`ag-ev ag-${state} cal-${ev.cal}`}>
      {ECRITURE && <Ouvre ev={ev} onOpen={onOpen} />}
      <div className="ag-row">
        <span className="ag-sep" aria-hidden="true">:</span>
        <span className="c ag-time">{v.early ? '…' : hhmm(ev.start)}</span>
        <span className="ag-title">{ev.title}</span>
      </div>
      {state === 'current' && (
        <div className="ag-prog">
          <div className="ag-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v.pct} aria-label={`Avancement de ${ev.title}`}>
            <div className="ag-fill" style={{ width: `${v.pct}%` }} />
          </div>
          <span className="c ag-rest">EN COURS · RESTE {v.restMin} MIN</span>
        </div>
      )}
    </li>
  );
}
