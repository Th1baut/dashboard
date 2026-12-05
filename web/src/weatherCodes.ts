// Codes météo WMO (utilisés par Open-Meteo) → type d'icône + libellé français.

export type WeatherKind = 'sun' | 'partly' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm';

export function describeWeather(code: number): { kind: WeatherKind; label: string } {
  if (code === 0) return { kind: 'sun', label: 'Ciel dégagé' };
  if (code === 1) return { kind: 'sun', label: 'Plutôt ensoleillé' };
  if (code === 2) return { kind: 'partly', label: 'Belles éclaircies' };
  if (code === 3) return { kind: 'cloud', label: 'Couvert' };
  if (code === 45 || code === 48) return { kind: 'fog', label: 'Brouillard' };
  if (code >= 51 && code <= 57) return { kind: 'rain', label: 'Bruine' };
  if (code >= 61 && code <= 67) return { kind: 'rain', label: 'Pluie' };
  if (code >= 71 && code <= 77) return { kind: 'snow', label: 'Neige' };
  if (code >= 80 && code <= 82) return { kind: 'rain', label: 'Averses' };
  if (code === 85 || code === 86) return { kind: 'snow', label: 'Averses de neige' };
  if (code >= 95) return { kind: 'storm', label: 'Orage' };
  return { kind: 'cloud', label: 'Nuageux' };
}
