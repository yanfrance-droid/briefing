# Projet Briefing
Appli d’actualités personnelle, mobile d’abord, confortable aussi sur PC, sans publicité.
Technique : Vite, React, TypeScript, Node, SQLite, Docker Compose.

## Règles
- Répondre et documenter en français.
- Proposer un plan et attendre ma validation avant de coder.
- Une étape à la fois, testée avant la suivante.
- Après chaque changement : mettre à jour CHANGELOG.md et docs/.
- Noter chaque choix dans docs/decisions.md.
- Aucun secret dans le code ni dans Git.
- L’appli doit fonctionner entièrement sans IA.
- Aucun lieu écrit dans le code : ville et département viennent des paramètres.
- Vérifier que le port est libre avant toute installation ; ne pas toucher aux autres conteneurs.
- Consulter docs/ avant de modifier l’architecture.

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
- `npm run verifier` : répétitions, durée de collecte, sources en défaut
