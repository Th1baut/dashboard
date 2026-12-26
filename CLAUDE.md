# Dashboard maison — règles du projet

Écran d'accueil pour un iPad 10,9" en paysage (1180×820), installé comme une webapp.
Propriétaire : Thibaut. Langue du projet, des commentaires et des messages de commit : **français**.

## Architecture (à respecter dans toute modification)
- `web/` : le site (Vite + React + TypeScript). Il ne lit **que** des fichiers `data/<bloc>.json`, en **chemin relatif** (`base: './'`). Jamais d'URL absolue, jamais d'appel direct à une API tierce qui demande une clé.
- `collectors/` : scripts Node (ESM, Node ≥ 20, aucune dépendance si possible). Un collecteur = une source = un fichier `data/<bloc>.json`. Usage : `node collectors/<nom>.mjs <dossier-de-sortie>`. En cas d'échec, sortir avec un code d'erreur **sans** écrire de fichier vide : l'ancien JSON reste en ligne.
- Les types partagés des JSON sont dans `web/src/types.ts` : tout nouveau collecteur y déclare son format.
- `.github/workflows/deploy.yml` : phase OVH (GitHub Actions → SFTP vers `www/dashboard` sur l'hébergement gratuit OVH). Ne jamais toucher à `www/` hors de `www/dashboard`.
- Phase NAS (cible, V0.4) : conteneur Docker qui sert le même `web/dist` et lance les mêmes collecteurs, accès Tailscale, sous-domaine `dashboard.thibaut-charron.com` via Cloudflare Tunnel.

## Sécurité
- Clés et mots de passe : uniquement dans les secrets GitHub (puis le `.env` du NAS, non versionné). Jamais dans `web/`, jamais dans un JSON publié, jamais dans un commit.
- Rien de privé sur OVH, sauf l'agenda en lecture et les suggestions de recettes (décision de Thibaut du 06/12/2026) : il n'y va qu'une fois le site déplacé dans un dossier au nom secret (tâche « Adresse secrète », décision de Thibaut, risque de fuite du lien accepté). Les Rappels, les courses et l'écriture d'événements attendent le NAS.
- Exception à « jamais d'appel direct à une API tierce » (décision de Thibaut du 26/12/2026, tâche DSH45) : le noteur de journée envoie {date, note, malade} à un Google Apps Script en lien secret, dont l'URL vient du secret GitHub `MOOD_URL` (variable `VITE_MOOD_URL` au build). Risque accepté : l'URL est lisible dans le JS publié, donc quiconque a l'adresse secrète du site peut écrire de fausses notes dans le Sheet (pas les lire). Valable jusqu'à la bascule NAS, où l'envoi passera par le serveur du NAS.
- Tant que l'adresse secrète n'est pas en place, le site OVH est public : pas de données personnelles dans les JSON (noms d'enfants, adresses, agenda).

## Style (maquettes : https://claude.ai/artifact/AwxNYKzzyNagSXrtWXovMp)
- « Per Aspera à ~35 % » : fond sable `#E8D5C6` avec courbes de niveau, panneaux ardoise `#22303A`, papier `#F4ECE5`, accents bleu `#1F5F8F` et orange `#C8622E`.
- Polices : Barlow Condensed (titres, chiffres, en majuscules), Barlow (texte).
- En-têtes de blocs : le nom seul en majuscules (sans « DIRECTIVE : », choix de Thibaut du 06/12/2026), pas de coins à repères blancs, pas d'emoji (icônes SVG au trait).
- Animations lentes et discrètes (chiffres qui défilent, glissements, pulsations), toutes coupées par `prefers-reduced-motion`.
- Cibles tactiles ≥ 44 px, contraste ≥ 4,5:1.

## Feuille de route
V0.1 socle + météo (fait) · V0.2 presse, Bluesky top 5, Steam (plus bas historique), vigilance + bandeau d'alertes · V0.3 déchets Aytré, projets GitHub/Notion, modes matin/journée/soir · V0.5 adresse secrète + agenda (sur OVH) · V0.6 Courses & repas · V0.4 NAS en dernier (pas de NAS pour l'instant).

## Agents et orchestration automatique (`.claude/agents/`)
architecte (Opus) · dev-front (Sonnet) · integrations (Sonnet) · relecteur (Opus) · nas-devops (Sonnet) · entretien (Haiku).

**La session principale est le chef d'orchestre.** Thibaut décrit ce qu'il veut, sans nommer d'agent : c'est à toi de choisir et d'enchaîner les agents, sans lui demander lequel utiliser. Les agents ne peuvent pas s'appeler entre eux : c'est toi qui passes le relais, en transmettant à chacun le contexte utile (plan, fichiers concernés, résultat de l'agent précédent).

### Qui appeler
| Demande | Agent |
|---|---|
| Nouvelle version, nouveau bloc, nouvelle source, choix technique, question « comment faire ? » | `architecte` |
| Interface, style, mise en page, animation, bloc à afficher | `dev-front` |
| Récupérer des données, brancher ou réparer une API, ajouter une étape au déploiement des données | `integrations` |
| NAS, Docker, Tailscale, Cloudflare, sous-domaine, sauvegardes, problème de déploiement | `nas-devops` |
| Vérifier que tout marche, mettre la doc à jour, ménage, Notion, dépendances | `entretien` |
| Toute modification de code terminée | `relecteur` (toujours) |

### Enchaînements par défaut
1. **Nouvelle fonctionnalité** : `architecte` (plan) → `integrations` (données) → `dev-front` (affichage) → `relecteur`. Si le plan contient une question pour Thibaut, s'arrêter et la lui poser avant de coder.
2. **Petite retouche visuelle** : `dev-front` → `relecteur` (pas besoin de plan).
3. **Source en panne** : `entretien` (diagnostic) → `integrations` (réparation) → `relecteur`.
4. **Travail sur le NAS** : `nas-devops`, avec `architecte` en amont si la décision est lourde. Toute étape difficile à annuler attend l'accord explicite de Thibaut.
5. **Relecture « À reprendre »** : renvoyer les points bloquants à l'agent qui a écrit le code, puis relire à nouveau. Au bout de deux allers-retours sans succès, s'arrêter et exposer le problème à Thibaut.

### Règles
- Les tâches indépendantes (ex. deux collecteurs) peuvent être confiées en parallèle.
- Ne pas appeler d'agent pour une simple question : y répondre directement.

- ## Notion (backlog, boîte à idées, suivi)
Page : https://app.notion.com/p/42dc70aa1b528132a8b4fde1084bea10 (« Dashboard maison »)
- **Backlog** : https://app.notion.com/p/42dc70aa1b5281a8a936df6d8a82ef60 (source `collection://42dc70aa-1b52-81c9-b757-000b99cc1998`)
- **BAI — Boîte à idées** : https://app.notion.com/p/42dc70aa1b5281cdbb0bf265c95577b0 (source `collection://42dc70aa-1b52-81e0-9499-000b2b0e8d9e`)
- **Suivi**, ligne « Dashboard maison » : https://app.notion.com/p/42dc70aa1b52811dafdfdfc34b965cf6

Accès par le serveur MCP Notion (`.mcp.json`). Si les outils Notion ne sont pas disponibles, le dire à Thibaut au lieu de deviner.

### Règles du Backlog
- **Toute nouvelle tâche est reliée à la ligne Suivi « Dashboard maison »** (propriété `Suivi`), sinon elle ne compte pas dans l'avancement.
- Remplir : Titre, Statut, Priorité, Version, Lot, Phase, Agent, Résumé, Risque, Coût (1 à 5), Pour tester (rédigé pour Thibaut, sans jargon), Dépendances.
- **Ordre** : numéro d'exécution (1 = en premier). Une nouvelle tâche s'insère après ses dépendances ; renuméroter les suivantes pour garder une suite continue, sans trou ni doublon.
- Statuts : À faire → En cours (au début du travail) → Live (une fois en ligne, avec la date dans « Mise en ligne ») ; Bloqué (avec la raison dans le Résumé) ; Abandonné.
- Échelle du coût : 1 = moins d'une demi-journée · 2 = un jour · 3 = quelques jours · 4 = une à deux semaines · 5 = davantage, ou une nouvelle surface à sécuriser.

### Circuit de la BAI
1. Thibaut ajoute une entrée (statut « Nouveau »).
2. Claude écrit « Avis de Claude » (critique, suggestions, points à trancher sous forme de questions fermées) et le « Coût », puis passe à « Vu par Claude - À valider ».
3. Thibaut passe à « Validé par Thibaut - À ajouter », « À rechecker par Claude » ou « Rejeté ».
4. Si validé : Claude crée ou met à jour la tâche (règles ci-dessus), la relie dans « Tâche liée », puis passe l'entrée à « Ajouté au backlog ». Si « À rechecker » : Claude complète son avis et repasse à « Vu par Claude - À valider ».
- Ne jamais passer soi-même une entrée à « Validé » ou « Rejeté » : c'est la décision de Thibaut.
- Vérifier la BAI (vue « À traiter par Claude ») au début de chaque session de travail.
- À la fin, résumer pour Thibaut en quelques lignes : ce qui a été fait, par quels agents, ce qui reste à faire de son côté (secrets à créer, fusion, test sur l'iPad).
