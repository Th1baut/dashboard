import type { WasteData, WastePickup } from '../types';
import { BIN_LABEL, BIN_PATH, KIND_LABEL, isStale, slotText, wasteState } from '../wasteLogic';
import { Directive } from './Panel';

const DAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const dayText = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return `${DAYS[new Date(y, m - 1, d).getDay()]} ${d}`;
};

/** Bloc Collecte des déchets : action (liseré orange) seulement s'il y a un bac à sortir. */
export function Waste({ data, error, now }: { data: WasteData | null; error: boolean; now: Date }) {
  if (!data) {
    return (
      <section className="panel panel-light waste" aria-label="Collecte des déchets">
        <Directive>DIRECTIVE : COLLECTE</Directive>
        <p className="waste-sub">{error ? 'Collecte indisponible pour le moment.' : 'Chargement…'}</p>
      </section>
    );
  }
  const s = wasteState(data, now);
  const action = s.alert; // liseré + pulsation : seulement quand il y a quelque chose à faire (veille : dès ALERT_FROM_HOUR)
  const head = !action ? null : s.mode === 'tonight' ? `SORTIR CE SOIR : ${s.kinds.map((k) => BIN_LABEL[k]).join(' + ')}`
    : s.mode === 'morning' ? (s.pm ? 'PASSAGE CET APRÈS-MIDI' : 'PASSAGE CE MATIN') : null;
  const first = s.mode === 'unknown' ? null : s.next[0];

  return (
    <section className={`panel panel-light waste${action ? ' action' : ''}`} aria-label="Collecte des déchets">
      <Directive>DIRECTIVE : COLLECTE</Directive>
      {head && (
        <div className="waste-head c">
          <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={BIN_PATH} /></svg>
          {head}
        </div>
      )}
      {s.mode === 'unknown' ? (
        <p className="waste-sub">Calendrier {s.year} pas encore publié.</p>
      ) : !first ? (
        <p className="waste-sub">Aucun passage prévu.</p>
      ) : action ? (
        <ul className="waste-list">{s.next.map((p) => <Row key={p.kind + p.date} p={p} />)}</ul>
      ) : (
        <>
          <p className="waste-sub">Prochain : {KIND_LABEL[first.kind]} {dayText(first.date)}</p>
          <ul className="waste-list">{s.next.map((p) => <Row key={p.kind + p.date} p={p} />)}</ul>
        </>
      )}
      {isStale(data, now) && <p className="waste-stale c">PLUS À JOUR · données anciennes</p>}
    </section>
  );
}

function Row({ p }: { p: WastePickup }) {
  return (
    <li className="waste-row">
      <span className={`waste-bin c ${p.kind}`}>{BIN_LABEL[p.kind]}</span>
      <span className="c waste-when">{dayText(p.date)} · {slotText(p)}</span>
      {p.holiday && <span className="waste-holiday">férié : à vérifier</span>}
    </li>
  );
}
