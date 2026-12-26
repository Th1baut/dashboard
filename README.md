# Dashboard maison

Écran d'accueil pour l'iPad (installable comme une appli), style « Per Aspera à ~35 % ».

- **Aujourd'hui** : publié sur `https://thibaut-charron.com/dashboard/<chemin secret>/` (hébergement OVH gratuit), mis à jour par GitHub Actions.
- **Demain** : le même code tourne sur le NAS (Docker) à l'adresse `dashboard.thibaut-charron.com`.

## Comment ça marche

```
collectors/   scripts Node qui récupèrent les données → un fichier JSON par bloc
web/          le site (Vite + React + TypeScript), qui ne lit que data/*.json
.github/      le déploiement automatique vers OVH
```

Le site ne sait pas où il tourne : il lit toujours `data/<bloc>.json` en chemin relatif.
Sur OVH, c'est GitHub Actions qui lance les collecteurs ; sur le NAS, ce sera une tâche planifiée.

| Bloc | Source | Version |
|---|---|---|
| Horloge, date, mode auto | navigateur | V0.1 |
| Météo Aytré + icônes animées | Open-Meteo (sans clé) | V0.1 |
| Revue de presse | RSS (Le Monde, Arrêt sur images, Les Jours) | V0.2 |
| Vigilance (bandeau d'alertes) | API Météo-France Vigilance, secret `METEOFRANCE_APPLICATION_ID` | V0.2 |
| Bluesky top 5 (10 h) | API Bluesky, secrets `BLUESKY_HANDLE` et `BLUESKY_APP_PASSWORD` | V0.2 |
| Steam (wishlist au plus bas historique Steam) | wishlist Steam + IsThereAnyDeal, secrets `STEAM_ID` et `ITAD_API_KEY` | V0.2 |
| Projets en cours (tâche courante et avancement de chaque base « Backlog ») | API Notion, connexions internes en lecture seule ; secrets `NOTION_TOKEN` (perso) et `NOTION_TOKEN_PRO` (pro, facultatif) | V0.3 |
| Déchets Aytré | open data CdA La Rochelle | V0.3 |
| Agenda perso et enfant (aujourd'hui et demain) | liens « Calendrier public » iCloud, secrets `AGENDA_PERSO_ICS_URLS` et `AGENDA_ENFANT_ICS_URLS` (un lien par ligne, `webcal://` accepté) ; l'agenda pro attend le NAS | V0.5 |
| Recettes de saison (plats, extras, desserts, apéros) | export CSV Google Sheets (tableur partagé par lien, sans clé), secret `RECETTES_SHEET_ID` (partie entre `/d/` et `/edit`) | V0.6 |
| NAS (stockage, services) | Uptime Kuma, API du NAS | V0.4 |
| Agenda, Courses & repas | iCloud, Rappels (raccourcis iOS) | V0.5–V0.6, sur le NAS |

## Déploiement (phase OVH)

Le workflow `.github/workflows/deploy.yml` tourne :
- à chaque push sur `main` ;
- toutes les 30 min de 7 h à 23 h environ ;
- à la demande (onglet **Actions › Construire et déployer › Run workflow**).

Il construit le site, lance les collecteurs et envoie le résultat par SFTP dans `www/dashboard/<chemin secret>/`.
Le site principal (`www/`) n'est pas touché.

**Secrets à créer** (Settings › Secrets and variables › Actions › *Secrets*) :

| Nom | Valeur |
|---|---|
| `OVH_FTP_HOST` | l'hôte FTP OVH (espace client › Hébergement › FTP-SSH) |
| `OVH_FTP_USER` | l'identifiant FTP OVH |
| `OVH_FTP_PASSWORD` | le mot de passe FTP |
| `DASHBOARD_SECRET_PATH` | le chemin secret de la page (voir ci-dessous) |
| `MOOD_URL` | l'adresse du script Google du noteur de journée (voir `apps-script/mood.gs`) |

**Lien secret.** Le dépôt étant public, la page n'est pas protégée par mot de passe mais cachée derrière une adresse
impossible à deviner : `https://thibaut-charron.com/dashboard/<DASHBOARD_SECRET_PATH>/`. Sans ce secret, le déploiement
échoue (rien n'est publié). Générer une valeur longue et aléatoire (16 caractères minimum, lettres, chiffres, `-` et `_` seulement) :

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
```

Ne jamais coller ce lien dans un ticket, un commit ou un message public. Le workflow n'écrit pas le chemin dans les
journaux (la sortie de l'envoi y est volontairement masquée). Changer de lien : changer le secret, relancer le workflow
(l'ancien dossier secret reste sur le serveur : le supprimer à la main en SFTP).

L'ancienne adresse `https://thibaut-charron.com/dashboard/` n'affiche plus qu'une page vide (pas de listing) ; à chaque
déploiement, le workflow supprime les anciens fichiers du site à cet endroit (`assets`, `icons`, `data`, `manifest.webmanifest`).

Si l'envoi échoue en SFTP, créer la **variable** (onglet *Variables*) `OVH_PROTOCOL` = `ftp`.

## Projets Notion

1. Dans chaque compte Notion, créer une connexion interne (capacité « Lire le contenu » seulement) et mettre son jeton
   dans le secret `NOTION_TOKEN` (perso) ou `NOTION_TOKEN_PRO` (pro).
2. Partager la **page** de chaque projet avec la connexion (menu `···` › Connexions), pas seulement la base : le nom
   du projet est le titre de cette page.
3. La base doit s'appeler « Backlog » et avoir les colonnes `Titre`, `Statut` et `Ordre`.

Un projet disparaît du tableau quand il n'a plus de tâche « En cours », « À faire » ou « Bloqué ». Tant que
`NOTION_TOKEN_PRO` est absent, seuls les projets perso sont affichés ; s'il est présent mais ne fonctionne pas, l'ancien
tableau reste en ligne.

## Travailler en local

```bash
node collectors/weather.mjs web/public/data   # récupère la météo pour le dev
cd web && npm install && npm run dev
```

## Sur l'iPad

Ouvrir `https://thibaut-charron.com/dashboard/<DASHBOARD_SECRET_PATH>/` (avec le chemin secret) dans Safari › Partager › **Sur l'écran d'accueil**.
Pour en faire un écran permanent : Réglages › Luminosité › Verrouillage auto › Jamais, et Accès guidé.
