// Collecteur météo : Open-Meteo (gratuit, sans clé) → <sortie>/weather.json
// Usage : node collectors/weather.mjs <dossier-de-sortie>
// Même script en phase OVH (GitHub Actions) et en phase NAS (tâche planifiée).

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const OUT_DIR = process.argv[2] ?? 'web/dist/data';
const PLACE = { name: 'Aytré', lat: 46.1347, lon: -1.1139 };

const url = new URL('https://api.open-meteo.com/v1/forecast');
url.search = new URLSearchParams({
  latitude: String(PLACE.lat),
  longitude: String(PLACE.lon),
  current: 'temperature_2m,weather_code,wind_speed_10m',
  daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset',
  timezone: 'Europe/Paris',
  forecast_days: '2'
}).toString();

export function toWeather(api, now = new Date()) {
  const d = api.daily;
  return {
    updatedAt: now.toISOString(),
    location: PLACE.name,
    current: {
      temp: api.current.temperature_2m,
      code: api.current.weather_code,
      wind: api.current.wind_speed_10m
    },
    today: {
      min: d.temperature_2m_min[0],
      max: d.temperature_2m_max[0],
      rainProb: d.precipitation_probability_max[0] ?? 0,
      sunrise: d.sunrise[0],
      sunset: d.sunset[0],
      code: d.weather_code[0]
    },
    tomorrow: {
      min: d.temperature_2m_min[1],
      max: d.temperature_2m_max[1],
      rainProb: d.precipitation_probability_max[1] ?? 0,
      code: d.weather_code[1]
    }
  };
}

async function main() {
  const res = await fetch(url, { headers: { 'User-Agent': 'dashboard-maison (github.com/Th1baut/dashboard)' } });
  if (!res.ok) throw new Error(`Open-Meteo a répondu ${res.status}`);
  const data = toWeather(await res.json());
  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(join(OUT_DIR, 'weather.json'), JSON.stringify(data, null, 2));
  console.log(`weather.json écrit (${data.current.temp} °C, code ${data.current.code})`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    // On n'interrompt pas le déploiement : l'ancien weather.json reste en ligne.
    console.error('Collecteur météo en échec :', err.message);
    process.exitCode = 1;
  });
}
