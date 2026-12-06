import { useEffect, useState, type FormEvent } from 'react';
import type { AgendaEcriture, AgendaEvent } from '../types';

// Écriture d'agenda : importé seulement derrière VITE_AGENDA_ECRITURE (voir Agenda.tsx), absent du build OVH.

const p2 = (n: number) => String(n).padStart(2, '0');
const jourLocal = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const heureLocale = (d: Date) => `${jourLocal(d)}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
/** Décalage de l'appareil (iPad à Paris) au format +01:00. */
function isoAvecDecalage(local: string): string {
  const off = -new Date(local).getTimezoneOffset();
  const a = Math.abs(off);
  return `${local}:00${off < 0 ? '-' : '+'}${p2(Math.floor(a / 60))}:${p2(a % 60)}`;
}
/** Ajoute n jours à une date AAAA-MM-JJ (calcul en UTC, sans décalage horaire). */
const plusJours = (s: string, n: number) => new Date(Date.parse(s + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

/** Bouton transparent qui couvre la ligne d'un événement ouvrable (perso éditable ou pro). */
export function Ouvre({ ev, onOpen }: { ev: AgendaEvent; onOpen: ((e: AgendaEvent) => void) | undefined }) {
  if (!onOpen || !(ev.editable || ev.cal === 'pro')) return null;
  return <button type="button" className="ag-open" aria-label={`Ouvrir : ${ev.title}`} onClick={() => onOpen(ev)} />;
}

/** Bouton d'ajout, à placer dans l'en-tête du bloc. */
export function BoutonAjouter({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="ag-add c" onClick={onClick}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      AJOUTER
    </button>
  );
}

/** Fiche : ajout (ev absent), modification (perso éditable) ou lecture (pro, avec lien Outlook). */
export function Fiche({ ev, onClose }: { ev?: AgendaEvent; onClose: () => void }) {
  const lecture = !!ev && ev.editable !== true;
  const maintenant = new Date();
  const [title, setTitle] = useState(ev?.title ?? '');
  const [allDay, setAllDay] = useState(ev?.allDay ?? false);
  // Journée entière : date de fin affichée incluse (la fin envoyée est J+1, exclue).
  const [debut, setDebut] = useState(ev ? (ev.allDay ? ev.start : heureLocale(new Date(ev.start))) : heureLocale(new Date(Math.ceil(maintenant.getTime() / 36e5) * 36e5)));
  const [fin, setFin] = useState(ev ? (ev.allDay ? plusJours(ev.end, -1) : heureLocale(new Date(ev.end))) : heureLocale(new Date(Math.ceil(maintenant.getTime() / 36e5) * 36e5 + 36e5)));
  const [erreur, setErreur] = useState('');
  const [ok, setOk] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  // Change le mode en gardant la date : le champ date n'accepte pas une valeur « date + heure ».
  const basculer = (v: boolean) => {
    setAllDay(v);
    setDebut(v ? debut.slice(0, 10) : `${debut.slice(0, 10)}T09:00`);
    setFin(v ? fin.slice(0, 10) : `${fin.slice(0, 10)}T10:00`);
  };

  // Échap ferme la fiche
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [onClose]);

  async function envoyer(corps: AgendaEcriture) {
    setEnvoi(true);
    setErreur('');
    try {
      const r = await fetch('api/agenda', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
      const j = (await r.json().catch(() => ({}))) as { ok?: true; erreur?: string };
      if (r.ok && j.ok) { setOk(true); } else setErreur(j.erreur ?? `Échec de l'envoi (${r.status}).`);
    } catch {
      setErreur('Serveur injoignable.');
    }
    setEnvoi(false);
  }

  function enregistrer(e: FormEvent) {
    e.preventDefault();
    const champs = allDay
      ? { title: title.trim(), start: debut, end: plusJours(fin, 1), allDay: true }
      : { title: title.trim(), start: isoAvecDecalage(debut), end: isoAvecDecalage(fin), allDay: false };
    void envoyer(ev ? { action: 'update', id: ev.id, ...champs } : { action: 'create', ...champs });
  }

  return (
    <div className="ag-modal" role="dialog" aria-modal="true" aria-label={ev ? (lecture ? 'Événement' : "Modifier l'événement") : 'Ajouter un événement'}>
      <form className="ag-fiche" onSubmit={enregistrer}>
        <h3 className="c ag-fiche-titre">{ev ? (lecture ? 'ÉVÉNEMENT' : 'MODIFIER') : 'AJOUTER'}</h3>
        {ok ? (
          <p className="ag-msg" role="status">Pris en compte, apparaît dans quelques minutes.</p>
        ) : lecture ? (
          <>
            <p className="ag-lecture">{ev.title}</p>
            <p className="ag-aide">Agenda pro : lecture seule ici. Modifie-le dans Outlook.</p>
            <a className="ag-btn ag-btn-main c" href="ms-outlook://">OUVRIR DANS OUTLOOK</a>
          </>
        ) : (
          <>
            <label className="ag-champ">Titre
              <input type="text" value={title} maxLength={80} required onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="ag-check">
              <input type="checkbox" checked={allDay} onChange={(e) => basculer(e.target.checked)} /> Journée entière
            </label>
            <label className="ag-champ">Début
              <input type={allDay ? 'date' : 'datetime-local'} value={debut} required onChange={(e) => setDebut(e.target.value)} />
            </label>
            <label className="ag-champ">Fin
              <input type={allDay ? 'date' : 'datetime-local'} value={fin} min={debut} required onChange={(e) => setFin(e.target.value)} />
            </label>
            {erreur && <p className="ag-erreur" role="alert">{erreur}</p>}
            <button type="submit" className="ag-btn ag-btn-main c" disabled={envoi}>ENREGISTRER</button>
            {ev && <button type="button" className="ag-btn ag-btn-danger c" disabled={envoi} onClick={() => { if (window.confirm('Supprimer cet événement ?')) void envoyer({ action: 'delete', id: ev.id }); }}>SUPPRIMER</button>}
          </>
        )}
        <button type="button" className="ag-btn c" onClick={onClose}>{ok || lecture ? 'FERMER' : 'ANNULER'}</button>
      </form>
    </div>
  );
}
