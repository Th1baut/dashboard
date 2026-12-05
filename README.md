# Dashboard maison

Écran d'accueil pour l'iPad (installable comme une appli), style « Per Aspera à ~35 % ».

- **Aujourd'hui** : publié sur `https://thibaut-charron.com/dashboard/` (hébergement OVH gratuit), mis à jour par GitHub Actions.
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
| Revue de presse, Bluesky, Steam, vigilance | RSS, Bluesky, Steam, Météo-France | V0.2 |
| Déchets Aytré, projets GitHub/Notion | open data CdA La Rochelle, Notion | V0.3 |
| NAS (stockage, services) | Uptime Kuma, API du NAS | V0.4 |
| Agenda, Courses & repas | iCloud, Rappels (raccourcis iOS) | V0.5–V0.6, sur le NAS |

## Déploiement (phase OVH)

Le workflow `.github/workflows/deploy.yml` tourne :
- à chaque push sur `main` ;
- toutes les 30 min de 7 h à 23 h environ ;
- à la demande (onglet **Actions › Construire et déployer › Run workflow**).

Il construit le site, lance les collecteurs et envoie le résultat par SFTP dans `www/dashboard`.
Le site principal (`www/`) n'est pas touché.

**Secrets à créer** (Settings › Secrets and variables › Actions › *Secrets*) :

| Nom | Valeur |
|---|---|
| `OVH_FTP_HOST` | `ftp.cluster129.hosting.ovh.net` |
| `OVH_FTP_USER` | `thibarn` |
| `OVH_FTP_PASSWORD` | le mot de passe FTP |

Si l'envoi échoue en SFTP, créer la **variable** (onglet *Variables*) `OVH_PROTOCOL` = `ftp`.

## Travailler en local

```bash
node collectors/weather.mjs web/public/data   # récupère la météo pour le dev
cd web && npm install && npm run dev
```

## Sur l'iPad

Ouvrir `https://thibaut-charron.com/dashboard/` dans Safari › Partager › **Sur l'écran d'accueil**.
Pour en faire un écran permanent : Réglages › Luminosité › Verrouillage auto › Jamais, et Accès guidé.
