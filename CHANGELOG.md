# Changelog

## [Non publié]

### Ajouté
- Documentation de départ (étape 0) : `CLAUDE.md`, `CHANGELOG.md` et dossier `docs/`.
- Étape 1 : collecte de 20 flux, base SQLite, nettoyage des textes, regroupement des doublons, état des sources, conservation de 90 jours.
- Page de contrôle provisoire, accessible depuis le PC seulement.
- Installation Docker dans `/opt/briefing` : `install.sh`, `update.sh`, choix d’un port libre, sauvegarde avant mise à jour, retour arrière, nettoyage limité à Briefing.
- 17 tests automatiques et commande `npm run verifier`.

### Modifié
- Interface prévue aussi pour le PC.
- Installation Docker avancée avant l’étape 2.
- Sources : Challenges remplace Les Échos ; ajout de franceinfo culture.
- `docs/sources.md` : adresses des flux testées, particularités, priorités proposées.
- `docs/exploitation.md` : rappel des ports déjà utilisés par les autres applications Docker.

### Corrigé
