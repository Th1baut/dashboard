import { StalePill } from './components/Panel';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNow, useJson } from './hooks';
import type { WeatherData } from './types';
import { describeWeather } from './weatherCodes';
import { WeatherIcon } from './components/WeatherIcon';
import { Rolling } from './components/Rolling';
import { Alerts } from './components/Alerts';
import { Press } from './components/Press';
import { Bluesky } from './components/Bluesky';
import { Steam } from './components/Steam';
import { wasteAlertText } from './wasteLogic';
import type { WasteData, ReglagesData } from './types';
import { Reglages } from './components/Reglages';
import { Projects } from './components/Projects';
import { Agenda } from './components/Agenda';
import { Repas } from './components/Repas';
import { isStale, staleLabel, STALE_FAST_H } from './stale';
import { modeFor, forcedMode, validHours, MODE_LABEL } from './modes';

const pad = (n: number) => String(n).padStart(2, '0');
const hm = (iso: string) => iso.slice(11, 16);

const SLIDE_MS = 900; // glissé entre deux modes
const SETTINGS_TIMEOUT_MS = 3 * 60 * 1000; // écran mural : retour auto à l'accueil

export default function App() {
  const now = useNow();
  const { data: w, error } = useJson<WeatherData>('data/weather.json', 10 * 60 * 1000);

  const { data: waste } = useJson<WasteData>('data/waste.json', 30 * 60 * 1000);
  const { data: reg, error: regError } = useJson<ReglagesData>('data/reglages.json', 30 * 60 * 1000);
  const [page, setPage] = useState<'accueil' | 'reglages' | 'repas'>('accueil');
  useEffect(() => {
    if (page === 'accueil') return;
    const id = setTimeout(() => setPage('accueil'), SETTINGS_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [page]);
  const cur = w ? describeWeather(w.current.code) : null;
  const tom = w ? describeWeather(w.tomorrow.code) : null;
  const updated = w ? new Date(w.updatedAt) : null;

  const forced = forcedMode(window.location.search);
  const mode = forced ?? modeFor(now.getHours(), validHours(reg?.modes));
  const evening = mode === 'soir';
  const wd = w && (evening ? w.tomorrow : w.today); // le soir, demain passe au premier plan
  const gridRef = useRef<HTMLElement>(null);
  const prevMode = useRef(mode);
  useEffect(() => {
    if (prevMode.current === mode) return;
    prevMode.current = mode;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gridRef.current?.animate([{ opacity: 0, transform: 'translateX(80px)' }, { opacity: 1, transform: 'none' }], { duration: SLIDE_MS, easing: 'cubic-bezier(.2, .7, .2, 1)' });
  }, [mode]);

  return (
    <div className={`screen mode-${mode}`}>
      <svg className="contours" aria-hidden="true" viewBox="0 0 1180 820" preserveAspectRatio="xMidYMid slice">
        <g className="drift-y">
          <g className="drift-x">
            {/* Tuile de 1220 de large (x -20 → 1200), dont les courbes se raccordent : copiée à gauche pour boucler sans saut. */}
            <g id="topo">
              <path d="M-20 160 C 200 110, 380 220, 600 170 S 980 90, 1200 160" />
              <path d="M-20 300 C 160 250, 420 360, 640 300 S 1000 230, 1200 300" />
              <path d="M-20 470 C 220 420, 400 540, 660 480 S 980 400, 1200 470" />
              <path d="M-20 640 C 180 590, 460 700, 700 640 S 1010 570, 1200 640" />
              <ellipse cx="930" cy="560" rx="150" ry="70" />
              <ellipse cx="930" cy="560" rx="100" ry="44" />
              <ellipse cx="930" cy="560" rx="52" ry="22" />
              <ellipse cx="240" cy="380" rx="90" ry="40" />
              <ellipse cx="240" cy="380" rx="48" ry="20" />
            </g>
            <use href="#topo" x="-1220" />
          </g>
        </g>
      </svg>

      <div className="layout">
        <Alerts waste={wasteAlertText(waste, now)} />
        <header className="top">
          <div className="weather">
            <Gauge label={evening ? 'DEMAIN' : 'TEMP.'}>{w ? <><Rolling value={String(Math.round(evening ? w.tomorrow.max : w.current.temp))} />°</> : '–'}</Gauge>
            <Gauge label="MIN / MAX" small>{wd ? `${Math.round(wd.min)} / ${Math.round(wd.max)}` : '–'}</Gauge>
            <Gauge label={evening ? 'PLUIE DEM.' : 'PLUIE'} blue>{wd ? `${wd.rainProb}%` : '–'}</Gauge>
            <div className="weather-text">
              <span className="weather-city">
                {(evening ? tom : cur) && <WeatherIcon kind={(evening ? tom : cur)!.kind} label={(evening ? tom : cur)!.label} />}
                <span className="c">{w ? w.location.toUpperCase() : 'MÉTÉO'}</span>
              </span>
              <span className="weather-desc">
                {w && cur ? (evening ? `Demain : ${tom?.label}` : `${cur.label} · vent ${Math.round(w.current.wind)} km/h`) : error ? 'Météo indisponible' : 'Chargement…'}
              </span>
              {w && (
                <>
                  <span className="c weather-line"><span className="muted">LEVER</span> {hm(w.today.sunrise)} · <span className="muted">COUCHER</span> {hm(w.today.sunset)}</span>
                  <span className="c weather-line">
                    {evening ? (
                      <><span className="muted">AUJOURD’HUI</span> {cur?.label} {Math.round(w.current.temp)}° · {Math.round(w.today.min)}° / {Math.round(w.today.max)}°</>
                    ) : (
                      <>
                        <span className="muted">DEMAIN</span>{' '}
                        {tom && <WeatherIcon kind={tom.kind} label={tom.label} size={16} />}{' '}
                        {tom?.label} · {Math.round(w.tomorrow.min)}° / {Math.round(w.tomorrow.max)}°
                      </>
                    )}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="clock-block">
            <div className="clock c">
              <Rolling value={pad(now.getHours())} />
              <span className="colon" style={{ opacity: now.getSeconds() % 2 ? 0.15 : 1 }}>:</span>
              <Rolling value={pad(now.getMinutes())} />
            </div>
            <div className="date-col">
              <div className="date-labels c"><span>JOUR</span><span>MOIS</span><span>ANNÉE</span></div>
              <div className="date-boxes c">
                <span>{pad(now.getDate())}</span><span>{pad(now.getMonth() + 1)}</span><span>{now.getFullYear()}</span>
              </div>
              <span className="mode c">MODE {MODE_LABEL[mode]} · {forced ? 'FORCÉ' : 'AUTO'}</span>
            </div>
          </div>

          <nav className="tabs" aria-label="Onglets">
            <button className={page === 'accueil' ? 'tab active' : 'tab'} aria-label="Accueil" aria-current={page === 'accueil' ? 'page' : undefined} onClick={() => setPage('accueil')}>
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /></svg>
            </button>
            <button className={page === 'repas' ? 'tab active' : 'tab'} aria-label="Courses et repas" aria-current={page === 'repas' ? 'page' : undefined} onClick={() => setPage(page === 'repas' ? 'accueil' : 'repas')}>
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18l-2 11H5z" /><path d="M8 6l2-3M16 6l-2-3" /></svg>
            </button>
            <button className={page === 'reglages' ? 'tab active' : 'tab'} aria-label="Réglages" aria-current={page === 'reglages' ? 'page' : undefined} onClick={() => setPage(page === 'reglages' ? 'accueil' : 'reglages')}>
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="7" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /></svg>
            </button>
          </nav>
        </header>

        {page === 'reglages' ? <Reglages data={reg} error={regError} mode={mode} /> : page === 'repas' ? <Repas now={now} /> : (
        <main className="grid pagein" ref={gridRef}>
          <div className="col">
            <Press />
            <Bluesky />
          </div>
          <div className="col">
            <Agenda now={now} />
          </div>
          <div className="col">
            <Projects now={now} />
            <Steam />
            <section className="panel panel-dark nas">
              <div className="panel-head"><h2 className="c">NAS · STOCKAGE</h2><span className="c tag">V0.4</span></div>
              <div className="gauge-bar" aria-hidden="true"><div className="gauge-scale" /></div>
              <p>En attente du NAS.</p>
            </section>
          </div>
        </main>
        )}

        <footer className="foot">
          <span className="c">
            <span className={error ? 'live off' : 'live'} />
            {error ? 'SOURCE INJOIGNABLE' : updated ? `MÉTÉO · MAJ ${pad(updated.getHours())}:${pad(updated.getMinutes())}` : 'CHARGEMENT'}
            {w && isStale(w.updatedAt, now, STALE_FAST_H) && <StalePill label={staleLabel(w.updatedAt)} />}
          </span>
          <span className="credit">Météo : Open-Meteo · Collecte : open data agglo de La Rochelle · V0.3</span>
        </footer>
      </div>
    </div>
  );
}

function Gauge({ label, children, blue = false, small = false }: { label: string; children: ReactNode; blue?: boolean; small?: boolean }) {
  return (
    <div className="gauge">
      <span className="gauge-label c">{label}</span>
      <div className={`gauge-circle c${blue ? ' blue' : ''}${small ? ' small' : ''}`}>{children}</div>
    </div>
  );
}
