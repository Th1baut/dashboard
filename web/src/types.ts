// Format des fichiers produits par les collecteurs (collectors/*.mjs).
// Le front ne lit que ces JSON : il ne sait pas s'il tourne sur OVH ou sur le NAS.

export interface WeatherData {
  updatedAt: string; // ISO
  location: string;
  current: { temp: number; code: number; wind: number };
  today: { min: number; max: number; rainProb: number; sunrise: string; sunset: string; code: number };
  tomorrow: { min: number; max: number; rainProb: number; code: number };
}
