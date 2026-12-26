import { useEffect, useState } from 'react';
import type { MoodEntry } from '../types';
import { MORNING_FROM_HOUR } from '../modes';

const URL_MOOD = import.meta.env.VITE_MOOD_URL;
const K_LAST = 'mood-last'; // date du dernier enregistrement
const K_QUEUE = 'mood-queue'; // notes pas encore envoyées
const RETRY_MS = 60 * 60 * 1000;

const LABELS = ['Pas content du tout', 'Pas content', 'Neutre', 'Content', 'Très content'];
// Seule la bouche change, du plus triste au plus content.
const MOUTHS = ['M9 25 Q17 17 25 25', 'M10 24 Q17 20 24 24', 'M10 23 H24', 'M10 21 Q17 25 24 21', 'M9 19 Q17 29 25 19'];

const today = () => {
  const d = new Date();
  // shortcut: heure du matin par défaut, pas celle des réglages
  if (d.getHours() < MORNING_FROM_HOUR) d.setDate(d.getDate() - 1); // le soir court jusqu'à 5 h : 0 h 30 le 27 compte pour le 26
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* stockage indisponible : on vit sans */ } };
let mem: MoodEntry[] = []; // copie en mémoire : la note survit à la session même sans localStorage
const readQueue = (): MoodEntry[] => { try { const q = JSON.parse(localStorage.getItem(K_QUEUE) ?? '[]'); if (Array.isArray(q)) return q; } catch { /* stockage indisponible */ } return mem; };
const writeQueue = (q: MoodEntry[]) => { mem = q; set(K_QUEUE, JSON.stringify(q)); };

// Une entrée par jour, la dernière gagne.
function enqueue(e: MoodEntry) { writeQueue([...readQueue().filter((x) => x.date !== e.date), e]); }

// Réponse opaque (no-cors) : « pas d'erreur réseau » vaut succès. Sans URL, tout reste en file.
let flushing = false;
async function flush() {
  if (!URL_MOOD || flushing) return;
  flushing = true;
  try {
    for (const e of readQueue()) {
      try {
        await fetch(URL_MOOD, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(e) });
      } catch { break; }
      // relire la file : une note plus récente du même jour a pu arriver pendant l'envoi
      writeQueue(readQueue().filter((x) => !(x.date === e.date && x.note === e.note && x.malade === e.malade)));
    }
  } finally { flushing = false; }
}

/** Noteur de journée (mode soir) : visible tant que rien n'est enregistré aujourd'hui, replié en douceur ensuite. */
export function Mood() {
  const [note, setNote] = useState(0);
  const [malade, setMalade] = useState(false);
  const [already] = useState(() => get(K_LAST) === today()); // déjà noté avant ce chargement : rien à afficher
  const [gone, setGone] = useState(false); // note enregistrée pendant cette session : repli animé
  const [pending, setPending] = useState(() => readQueue().length);

  const run = () => flush().then(() => setPending(readQueue().length));

  useEffect(() => {
    run();
    const id = setInterval(run, RETRY_MS);
    return () => clearInterval(id);
  }, []);

  const save = () => {
    if (!note) return;
    enqueue({ date: today(), note, malade });
    set(K_LAST, today());
    setGone(true);
    run();
  };

  if (already) return null;

  return (
    <>
      <div className="sr-only" role="status" aria-live="polite">{gone ? 'Note enregistrée' : ''}</div>
      {/* inert (React 18 : attribut texte) retire le bloc replié du clavier et des lecteurs d'écran */}
      <section className={gone ? 'panel panel-dark mood gone' : 'panel panel-dark mood'} aria-labelledby="mood-h" {...(gone ? { inert: '' } : {})}>
        <div className="panel-head"><h2 className="c" id="mood-h">MA JOURNÉE</h2></div>
        <p className="mood-q">Comment était ta journée ?</p>
        <div className="mood-scale" role="radiogroup" aria-label="Note de la journée de 1 à 5">
          {MOUTHS.map((m, i) => (
            <label key={i} className="mood-face" style={{ ['--col' as string]: `var(--m${i + 1})` }}>
              <input type="radio" name="mood" value={i + 1} checked={note === i + 1} onChange={() => setNote(i + 1)} aria-label={`${i + 1} sur 5, ${LABELS[i]}`} />
              <svg viewBox="0 0 34 34" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <circle cx="17" cy="17" r="14" /><circle cx="12" cy="13" r="1" fill="currentColor" /><circle cx="22" cy="13" r="1" fill="currentColor" /><path d={m} />
              </svg>
            </label>
          ))}
        </div>
        <div className="mood-legend c"><span>Pas content du tout</span><span>Très content</span></div>
        <div className="mood-row">
          <label className="mood-sick"><input type="checkbox" checked={malade} onChange={(e) => setMalade(e.target.checked)} /> Malade aujourd'hui</label>
          <button type="button" className="mood-save" disabled={!note || gone} onClick={save}>Enregistrer</button>
        </div>
        {pending > 0 && !gone && <p className="mood-pending">{pending} note{pending > 1 ? 's' : ''} en attente d'envoi</p>}
      </section>
    </>
  );
}
