import type { ReactNode } from 'react';
import { useNow, useJson } from './hooks';
import type { WeatherData } from './types';
import { describeWeather } from './weatherCodes';
import { WeatherIcon } from './components/WeatherIcon';
import { Rolling } from './components/Rolling';
import { Alerts } from './components/Alerts';
import { Press } from './components/Press';
import { Bluesky } from './components/Bluesky';
import { Steam } from './components/Steam';
import { Waste } from './components/Waste';
import { wasteAlertText } from './wasteLogic';
import type { WasteData } from './types';
import { Directive } from './components/Panel';

const pad = (n: number) => String(n).padStart(2, '0');
const hm = (iso: string) => iso.slice(11, 16);

function modeFor(hour: number) {
  if (hour < 12) return 'MATIN';
  if (hour < 18) return 'JOURNÉE';
  return 'SOIR';
}

export default function App() {
  const now = useNow();
  const { data: w, error } = useJson<WeatherData>('data/weather.json', 10 * 60 * 1000);

  const { data: waste, error: wasteError } = useJson<WasteData>('data/waste.json', 30 * 60 * 1000);
  const cur = w ? describeWeather(w.current.code) : null;
  const tom = w ? describeWeather(w.tomorrow.code) : null;
  const updated = w ? new Date(w.updatedAt) : null;

  return (
    <div className="screen">
      <svg className="contours" aria-hidden="true" viewBox="0 0 1180 820" preserveAspectRatio="xMidYMid slice">
        <g className="drift">
          <path d="M-20 160 C 200 110, 380 220, 600 170 S 980 90, 1200 150" />
          <path d="M-20 300 C 160 250, 420 360, 640 300 S 1000 230, 1200 290" />
          <path d="M-20 470 C 220 420, 400 540, 660 480 S 980 400, 1200 470" />
          <path d="M-20 640 C 180 590, 460 700, 700 640 S 1010 570, 1200 630" />
          <ellipse cx="930" cy="560" rx="150" ry="70" />
          <ellipse cx="930" cy="560" rx="100" ry="44" />
          <ellipse cx="930" cy="560" rx="52" ry="22" />
          <ellipse cx="240" cy="380" rx="90" ry="40" />
          <ellipse cx="240" cy="380" rx="48" ry="20" />
        </g>
      </svg>

      <div className="layout">
        <Alerts waste={wasteAlertText(waste, now)} />
        <header className="top">
          <div className="weather">
            <Gauge label="TEMP.">{w ? <><Rolling value={String(Math.round(w.current.temp))} />°</> : '–'}</Gauge>
            <Gauge label="MIN / MAX" small>{w ? `${Math.round(w.today.min)} / ${Math.round(w.today.max)}` : '–'}</Gauge>
            <Gauge label="PLUIE" blue>{w ? `${w.today.rainProb}%` : '–'}</Gauge>
            <div className="weather-text">
              <span className="weather-city">
                {cur && <WeatherIcon kind={cur.kind} label={cur.label} />}
                <span className="c">{w ? w.location.toUpperCase() : 'MÉTÉO'}</span>
              </span>
              <span className="weather-desc">
                {w && cur ? `${cur.label} · vent ${Math.round(w.current.wind)} km/h` : error ? 'Météo indisponible' : 'Chargement…'}
              </span>
              {w && (
                <>
                  <span className="c weather-line"><span className="muted">LEVER</span> {hm(w.today.sunrise)} · <span className="muted">COUCHER</span> {hm(w.today.sunset)}</span>
                  <span className="c weather-line">
                    <span className="muted">DEMAIN</span>{' '}
                    {tom && <WeatherIcon kind={tom.kind} label={tom.label} size={16} />}{' '}
                    {tom?.label} · {Math.round(w.tomorrow.min)}° / {Math.round(w.tomorrow.max)}°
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
              <span className="mode c">MODE {modeFor(now.getHours())} · AUTO</span>
            </div>
          </div>

          <nav className="tabs" aria-label="Onglets">
            <a href="./" className="tab active" aria-label="Accueil" aria-current="page">
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /></svg>
            </a>
            <button className="tab" disabled aria-label="Courses et repas (bientôt)" title="Courses & repas — arrive avec le NAS">
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18l-2 11H5z" /><path d="M8 6l2-3M16 6l-2-3" /></svg>
            </button>
          </nav>
        </header>

        <main className="grid pagein">
          <div className="col">
            <Press />
            <Bluesky />
          </div>
          <div className="col">
            <Directive>DIRECTIVE : AGENDA</Directive>
            <div className="placeholder">L’agenda pro et perso arrivera avec le NAS (V0.5), pour ne pas exposer ton agenda sur un serveur public.</div>
          </div>
          <div className="col">
            <Waste data={waste} error={wasteError} now={now} />
            <Directive>PROJETS · PROCHAINE TÂCHE</Directive>
            <div className="placeholder">Tâches Notion et activité GitHub (V0.3).</div>
            <Steam />
            <section className="panel panel-dark nas">
              <div className="panel-head"><h2 className="c">NAS · STOCKAGE</h2><span className="c tag">V0.4</span></div>
              <div className="gauge-bar" aria-hidden="true"><div className="gauge-scale" /></div>
              <p>En attente du NAS.</p>
            </section>
          </div>
        </main>

        <footer className="foot">
          <span className="c">
            <span className={error ? 'live off' : 'live'} />
            {error ? 'SOURCE INJOIGNABLE' : updated ? `MÉTÉO · MAJ ${pad(updated.getHours())}:${pad(updated.getMinutes())}` : 'CHARGEMENT'}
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
