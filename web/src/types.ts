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
export type PressSource = string; // id d'un journal de config/reglages.json

export interface PressItem {
  id: string; // guid du flux, ou URL nettoyée : sert à repérer les nouveaux titres
  source: PressSource; // le front choisit la couleur et le libellé
  title: string; // texte brut, entités HTML décodées
  url: string; // sans paramètres utm_*
  publishedAt: string; // ISO
}

export interface PressData {
  updatedAt: string;
  sources?: Record<string, { nom: string; court: string }>; // libellés par id (absent des anciens JSON : afficher l'id en majuscules)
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

// ---- data/bluesky.json : top 5 des abonnements sur 10 h (collectors/bluesky.mjs) ----
export interface BlueskyPost {
  uri: string; // at://… (identifiant unique)
  url: string; // https://bsky.app/profile/<handle>/post/<rkey> : ouvre l'appli Bluesky sur l'iPad
  authorName: string; // nom affiché (ou handle si vide)
  authorHandle: string;
  createdAt: string; // ISO, pour « il y a 3 h »
  text: string; // texte brut, coupé à 300 caractères
  likes: number;
  reposts: number;
}

export interface BlueskyData {
  updatedAt: string;
  windowHours: number; // 10
  top?: number; // taille du classement (réglage bluesky), absent des anciens JSON : 5
  followed?: BlueskyPost[]; // 0 à 5, auteurs suivis seulement, même classement (absent des anciens JSON)
  posts: BlueskyPost[]; // 0 à 5, déjà classés (likes + reposts décroissants), sans les posts de followed ; rang = position + 1
}

// ---- data/steam.json : jeux de la wishlist au plus bas historique Steam (collectors/steam.mjs) ----
export interface SteamDeal {
  appid: number;
  title: string;
  url: string; // https://store.steampowered.com/app/<appid>/
  image: string; // header_image renvoyé par Steam (CDN Steam, pas de copie sur OVH)
  price: number; // prix actuel en euros
  regular: number; // prix normal en euros
  cut: number; // réduction en %
  historyLow: number; // plus bas historique sur Steam (storeLow ITAD), en euros
  expiry: string | null; // fin de la promo si connue (ISO)
}

export interface SteamData {
  updatedAt: string;
  deals: SteamDeal[]; // vide = carrousel masqué ; trié par réduction décroissante
}

// ---- data/github.json : activité des dépôts publics (collectors/github.mjs) ----
export interface GithubRepo {
  name: string;
  url: string;                 // html_url
  description: string | null;
  pushedAt: string;            // ISO
  lastCommit: { message: string; date: string; url: string } | null; // message : 1re ligne, 100 caractères max
  openIssues: number;          // hors pull requests
  openPulls: number;
}

export interface GithubData {
  updatedAt: string;
  repos: GithubRepo[]; // dépôt dashboard seul (question 6 : A), hors forks et archivés, plus récemment poussé d'abord
}

// ---- data/waste.json : collecte des déchets, secteur Aytré (collectors/waste.mjs) ----
export type WasteKind = 'ordures' | 'emballages';

export interface WastePickup {
  kind: WasteKind;
  date: string; // AAAA-MM-JJ, en heure de Paris
  from: string; // "05:00"
  to: string;   // "13:00"
  fallback?: true; // calculé par les règles de secours (hors open data) : à vérifier
  holiday?: true; // jour férié français : passage théorique, à vérifier
}

export interface WasteData {
  updatedAt: string;
  sector: string;          // "Aytré" : secteur de toute la commune, jamais d'adresse
  pickups: WastePickup[];  // passages des 14 prochains jours (aujourd'hui compris), triés par date puis heure
  knownUntil: string;      // AAAA-MM-JJ : dernier jour calculé (open data, puis règles de secours) ; au-delà, inconnu
}

// ---- data/agenda.json : aujourd'hui et demain (collectors/agenda.mjs) ----
export type AgendaCal = 'pro' | 'perso' | 'enfant'; // pro = bleu #1F5F8F, perso = orange #C8622E, enfant = violet

export interface AgendaEvent {
  id: string;      // empreinte courte (hash de UID + début), jamais l'UID brut
  cal: AgendaCal;
  title: string;   // 80 caractères max
  start: string;   // ISO avec décalage, heure de Paris ; AAAA-MM-JJ si journée entière
  end: string;     // idem ; pour une journée entière, date de fin exclue (convention iCalendar)
  allDay: boolean;
  editable?: true; // perso et non répété : modifiable depuis l'iPad (écran actif sur le NAS seulement)
}

// Entrées de l'écriture d'agenda (serveur/caldav.mjs, POST api/agenda sur le NAS). Dates : même format qu'AgendaEvent.
export type AgendaEcriture =
  | { action: 'create'; title: string; start: string; end: string; allDay: boolean }
  | { action: 'update'; id: string; title: string; start: string; end: string; allDay: boolean }
  | { action: 'delete'; id: string };

export interface AgendaData {
  updatedAt: string;
  days: string[];        // aujourd'hui, demain et après-demain, Paris (AAAA-MM-JJ)
  events: AgendaEvent[]; // journées entières d'abord, puis par heure de début
  missing?: AgendaCal[]; // agenda configuré mais illisible à ce passage
}

// ---- data/notion.json : prochaines tâches du Backlog « Dashboard maison » (collectors/notion.mjs) ----
export type TaskStatus = 'À faire' | 'En cours'; // les Bloqué ne sont jamais dans `next`

export interface NotionTask {
  order: number;          // propriété « Ordre »
  title: string;
  status: TaskStatus;
  version: string | null; // "V0.3"
  agent: string | null;   // "integrations"
  url: string;            // page Notion (ne s'ouvre que pour un membre de l'espace)
}

export interface NotionData {
  updatedAt: string;
  next: NotionTask[]; // 0 à 3 tâches À faire ou En cours, « Ordre » croissant (les Bloqué sont sautées et comptées)
  done: number;       // tâches Live
  total: number;      // toutes les tâches sauf Abandonné
  blocked: number;    // tâches Bloqué
}

// ---- data/reglages.json : copie de config/reglages.json (collectors/reglages.mjs) ----
export type Jour = 'lundi' | 'mardi' | 'mercredi' | 'jeudi' | 'vendredi' | 'samedi' | 'dimanche';

export interface Journal {
  id: string;     // minuscules, chiffres, tirets ; sert aussi de classe CSS (couleur)
  nom: string;    // "Le Monde"
  court: string;  // "MONDE", étiquette dans la revue de presse
  url: string;    // flux RSS en https
  max?: number;   // plafond de titres pour ce journal
}

export interface ReglesSecours {
  bac: WasteKind;
  jour: Jour;
  semaines: 'paires' | 'impaires' | 'toutes'; // semaine ISO, comme l'open data
  de: string;     // "05:00"
  a: string;      // "13:00"
}

export interface ReglagesData {
  updatedAt: string;
  presse: { journaux: Journal[] };
  bluesky: { fenetreHeures: number; top: number; prioritaires: string[] };
  modes: { matin: number; journee: number; soir: number }; // heures de début, 0 à 23
  collecte: { secteur: string; joursAffiches: number; secours: ReglesSecours[] };
}

// Recettes (collectors/recettes.mjs → data/recettes.json), tâche 33
export type Saison = 'hiver' | 'printemps' | 'ete' | 'automne';

export interface Recette {
  id: string;     // empreinte du nom normalisé
  nom: string;    // 80 caractères max
  lien?: string;  // https seulement
}

export interface RecettesData {
  updatedAt: string;
  saison: Saison;
  plats: Recette[]; // plats de la saison, sans doublon, triés par nom
  extras: { titre: string; recettes: Recette[] }[]; // « Pour <Prénom> », Dessert, Apéro, dans l'ordre d'affichage
}
