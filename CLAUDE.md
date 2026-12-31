# Projet Briefing
Appli d’actualités personnelle, mobile d’abord, confortable aussi sur PC, sans publicité.
Technique : Vite, React, TypeScript, Node, SQLite, Docker Compose.

## Règles
- Répondre et documenter en français.
- Proposer un plan et attendre ma validation avant de coder.
- Une étape à la fois, testée avant la suivante.
- Après chaque changement : mettre à jour CHANGELOG.md et docs/, dont le mode d’emploi si l’écran ou un réglage change ; README.md et ce fichier s’ils sont concernés.
- Noter chaque choix dans docs/decisions.md.
- Aucun secret dans le code ni dans Git.
- L’appli doit fonctionner entièrement sans IA.
- Aucun lieu écrit dans le code : ville et département viennent des paramètres.
- Vérifier que le port est libre avant toute installation ; ne pas toucher aux autres conteneurs.
- Consulter docs/ avant de modifier l’architecture.

## État
Étapes 1 à 6 terminées, plus la qualité de l’information (0.7.0), la recherche (0.8.0), la fiabilité des alertes (0.8.1, 0.8.2) et le tri affiné (0.8.3), les défauts d’audit et la nouvelle règle d’alerte (0.8.4), l’actualisation visible (0.8.5), les alertes manquées ou non vérifiées (0.8.6), les numéros jamais réutilisés (0.8.7), le contrôle de santé et le retour à la version précédente (0.8.8), l’horloge déréglée et les longues périodes (0.8.9), les exports et restaurations sûrs (0.8.10), les finitions de l’audit (0.8.11), les messages officiels, l’anti-pub, les thèmes et les flux inhabituels (0.8.12), la licence MIT (0.8.13), les vigilances non situées (0.8.14), La Quadrature du Net (0.8.15), les nombres sur les boutons (0.8.16). Étape 7 (IA) facultative, non commencée. Détail dans PLAN.md.

## Où trouver quoi
| Besoin | Fichier |
|---|---|
| Ce que l’appli doit faire | `docs/cahier-des-charges.md` |
| Fonctionnement, tables, rôle de chaque fichier, seuils | `docs/architecture.md` |
| Pourquoi un choix a été fait | `docs/decisions.md` |
| Flux, particularités et refus constatés | `docs/sources.md` |
| Installation, sauvegarde, pannes | `docs/exploitation.md` |
| Usage, pour l’utilisateur | `docs/mode-d-emploi.md` |

- `serveur/src/` : serveur, collecte, tri ; `serveur/tests/` : tests ; `interface/src/` : écrans
- `install.sh`, `update.sh`, `restore.sh`, `outils/nettoyage.sh` : scripts de la machine Docker

## À savoir avant de modifier
- Version dans `package.json` et `package-lock.json` seulement ; un test exige que la première version de CHANGELOG.md soit la même.
- Le thème d’un sujet est calculé à l’affichage (`themes.ts`), jamais enregistré. Après un réglage des mots, mesurer sur de vrais articles.
- Une colonne ajoutée à la base : la créer aussi pour les bases existantes dans `base.ts`, et essayer la restauration d’une ancienne sauvegarde.
- Un nouvel élément de `sources`, `evenements` ou `favoris` prend son numéro avec `nouveauNumero` (`base.ts`), jamais celui de SQLite.
- La règle « Info urgente » (`urgences.ts`) : la mesurer sur de vrais sujets, et garder les cas de `cas-urgences.txt` et `alertes.test.ts`.
- Une date enregistrée comparée à l’heure actuelle passe par `credible` (`config.ts`) : elle peut être dans le futur. Cas à garder : `horloge.test.ts`.
- Un nouveau réglage : `types.ts`, `reglages.ts` (défaut et contrôle), puis `Parametres.tsx`.
- Un nouveau thème : `themes.ts`, `interface/src/api.ts` (nom), `style.css` (couleur claire et sombre).
- Tests : un fichier lancé seul doit garder `--import ./serveur/tests/preparation.ts`, sinon il écrit dans `donnees/`.
- Dépôt public : ni adresse privée de la machine, ni ville de l’utilisateur, ni titres réels d’articles dans les tests ou les images.
- `remplacement.ts` : l’ordre des écritures protège la base en cas de coupure ; garder le test qui coupe après chacune.
- Scripts : les variables de `nettoyage.sh` sont partagées, ne pas réutiliser leurs noms.
- Scripts : rien n’est écrit avec les droits d’administrateur dans `sauvegardes/`, que l’application peut modifier ; passer par `noter`.
- Refus d’un site (403) et articles payants : jamais contournés.
- Contrôler les écrans sur téléphone (375 px), tablette et PC, en clair et en sombre.

## Commandes
Node 24 minimum. TypeScript est exécuté directement par Node, sans compilation.
- `npm install` : installer les dépendances
- `npm run build` : construire l’interface dans `dist/`, avant `npm start`
- `npm start` : serveur, collecte et application (http://127.0.0.1:8787, contrôle sur `/controle`)
- `npm run dev` : interface en développement (http://127.0.0.1:5173), à côté de `npm start`
- `npm run collecte` : une seule collecte de toutes les sources
- `npm test` : tests automatiques
- `npm run types` : contrôle des types
- `sudo ./install.sh` et `sudo ./update.sh` : sur la machine Docker seulement, dans `/opt/briefing`
- `sudo ./restore.sh` : secours, sur la machine Docker, si l’application ne démarre plus
- `npm run captures` : refaire les images de `docs/images/` avec des données inventées, après `npm run build` (Chrome ou Edge nécessaire)
- `npm run verifier` : répétitions, durée de collecte, sources en défaut
