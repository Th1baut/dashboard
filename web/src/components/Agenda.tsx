import { useJson } from '../hooks';
import { isStale, staleLabel, STALE_FAST_H } from '../stale';
import { agendaView, hhmm, type EvView } from '../agendaLogic';
import type { AgendaCal, AgendaData, AgendaEvent } from '../types';
import { Directive } from './Panel';

const REFRESH_MS = 10 * 60 * 1000;
const CAL_LABEL: Record<AgendaCal, string> = { pro: 'pro', perso: 'perso', enfant: 'enfant' };

/** Bloc Agenda (lecture seule) : en cours en bleu avec barre, prochain avec liseré qui respire, terminés qui glissent. */
export function Agenda({ now }: { now: Date }) {
  const { data, error } = useJson<AgendaData>('data/agenda.json', REFRESH_MS);
  const stale = data && isStale(data.updatedAt, now, STALE_FAST_H) ? staleLabel(data.updatedAt) : null;
  const days = data ? agendaView(data, now.getTime()) : [];
  const cals = data ? [...new Set(data.events.map((e) => e.cal))] : [];

  return (
    <section className="agenda" aria-label="Agenda">
      <Directive stale={stale}>AGENDA</Directive>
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
                  {d.allDay.map((e) => <AllDay key={e.id} ev={e} />)}
                  {d.timed.map((v) => <Timed key={v.ev.id} v={v} />)}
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

function AllDay({ ev }: { ev: AgendaEvent }) {
  return (
    <li className="ag-ev ag-allday">
      <div className="ag-row">
        <i className={`ag-dot cal-${ev.cal}`} aria-hidden="true" />
        <span className="c ag-time">JOUR</span>
        <span className="ag-title">{ev.title}</span>
      </div>
    </li>
  );
}

function Timed({ v }: { v: EvView }) {
  const { ev, state } = v;
  return (
    <li className={`ag-ev ag-${state}`}>
      <div className="ag-row">
        <i className={`ag-dot cal-${ev.cal}`} aria-hidden="true" />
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
