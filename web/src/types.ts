// Format des fichiers produits par les collecteurs (collectors/*.mjs).
// Le front ne lit que ces JSON : il ne sait pas s'il tourne sur OVH ou sur le NAS.

export interface WeatherData {
  updatedAt: string; // ISO
  location: string;
  current: { temp: number; code: number; wind: number };
  today: { min: number; max: number; rainProb: number; sunrise: string; sunset: string; code: number };
  tomorrow: { min: number; max: number; rainProb: number; code: number };
}

// ---- data/press.json : revue de presse (collectors/press.mjs) ----
export type PressSource = 'lemonde' | 'asi' | 'lesjours';

export interface PressItem {
  id: string; // guid du flux, ou URL nettoyée : sert à repérer les nouveaux titres
  source: PressSource; // le front choisit la couleur et le libellé
  title: string; // texte brut, entités HTML décodées
  url: string; // sans paramètres utm_*
  publishedAt: string; // ISO
}

export interface PressData {
  updatedAt: string;
  items: PressItem[]; // du plus récent au plus ancien, sans doublon, 15 au maximum
}

// ---- data/vigilance.json : vigilance Météo-France, Charente-Maritime (collectors/vigilance.mjs) ----
export type VigilancePhenomenon =
  | 'vent' | 'pluie-inondation' | 'orages' | 'crues' | 'neige-verglas'
  | 'canicule' | 'grand-froid' | 'vagues-submersion';
export type VigilanceLevel = 'jaune' | 'orange' | 'rouge';

export interface VigilanceAlert {
  id: string; // `${phenomenon}-${level}-${begin}` : change si l'alerte change (le front s'en sert pour « fermée »)
  phenomenon: VigilancePhenomenon;
  level: VigilanceLevel;
  day: 'J' | 'J1'; // aujourd'hui ou demain
  begin: string; // ISO, début de la période en jaune ou plus
  end: string; // ISO
}

export interface VigilanceData {
  updatedAt: string;
  bulletinAt: string; // meta.product_datetime de Météo-France
  department: string; // "17"
  alerts: VigilanceAlert[]; // vide = aucune vigilance jaune ou plus ; trié du plus grave au moins grave
}
