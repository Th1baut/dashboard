import type { ReglagesData } from '../types';
import { MODE_LABEL, validHours, type Mode } from '../modes';
import { Directive } from './Panel';

const h = (n: number) => `${n} h`;
const hhmm = (s: string) => (s.slice(3) === '00' ? h(Number(s.slice(0, 2))) : `${Number(s.slice(0, 2))} h ${s.slice(3)}`);
const host = (u: string) => { try { return new URL(u).hostname; } catch { return u; } };

/** Page Réglages, en lecture seule : copie de config/reglages.json. */
export function Reglages({ data, error, mode }: { data: ReglagesData | null; error: boolean; mode: Mode }) {
  if (!data) return <main className="panel panel-light reglages"><Directive>RÉGLAGES</Directive><p>{error ? 'Réglages indisponibles pour le moment.' : 'Chargement…'}</p></main>;
  const m = validHours(data.modes);
  const rows: [Mode, number, number][] = [['matin', m.matin, m.journee], ['journee', m.journee, m.soir], ['soir', m.soir, m.matin]];
  const up = new Date(data.updatedAt);
  return (
    <main className="panel panel-light reglages pagein">
      <div className="reglages-cols">
        <section aria-label="Presse">
          <Directive>PRESSE</Directive>
          <ul>{data.presse.journaux.map((j) => <li key={j.id}><b>{j.nom}</b> <span className="muted">{host(j.url)}{j.max ? ` · ${j.max} titres au plus` : ''}</span></li>)}</ul>
        </section>
        <section aria-label="Bluesky">
          <Directive>BLUESKY</Directive>
          <p>Top {data.bluesky.top} sur les {data.bluesky.fenetreHeures} dernières heures.</p>
          <p>Comptes prioritaires : {data.bluesky.prioritaires.length ? data.bluesky.prioritaires.join(', ') : 'aucun'}.</p>
        </section>
        <section aria-label="Modes">
          <Directive>MODES</Directive>
          <ul>{rows.map(([k, a, b]) => <li key={k} className={k === mode ? 'cur' : ''}><b>{MODE_LABEL[k]}</b> {h(a)} – {h(b)}{k === mode ? ' · actuel' : ''}</li>)}</ul>
          {m !== data.modes && <p className="muted">Heures incohérentes : valeurs par défaut utilisées.</p>}
        </section>
        <section aria-label="Collecte">
          <Directive>COLLECTE</Directive>
          <p>Secteur : {data.collecte.secteur}. Open data de l’agglo, et en secours :</p>
          <ul>{data.collecte.secours.map((r, n) => <li key={n}>{r.bac === 'ordures' ? 'Bac noir' : 'Bac jaune'} : {r.jour}, {r.semaines === 'toutes' ? 'toutes les semaines' : `semaines ${r.semaines}`}, {hhmm(r.de)} – {hhmm(r.a)}</li>)}</ul>
        </section>
      </div>
      <p className="reglages-foot muted">Lecture seule. Pour modifier : config/reglages.json sur GitHub. Pris en compte quelques minutes après l’enregistrement. Mis à jour le {up.toLocaleDateString('fr-FR')} à {up.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}.</p>
    </main>
  );
}
