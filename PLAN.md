# Plan : application d’actualités personnelle

Nom : **Briefing**. Version du plan : 6, du 29/12/2026.

> Plan d’origine, gardé comme référence. L’application a évolué depuis : son état exact est dans `docs/`. L’avancement est à jour aux sections 8 et 10.

## 1. Objectif
Être informé en 5 minutes au lieu d’une heure, avec l’info urgente rapidement.

- Un seul utilisateur
- Utilisable au pouce : iPhone, Android, tablette
- Aucune publicité dans l’application
- Lecture dans l’application, sans passer par les sites
- Fonctionnement gratuit par défaut

## 2. Fonctions de la version 1

### Lire
- **Mon briefing** : 10 sujets maximum, 3 lignes chacun, source affichée, puis « Vous êtes à jour » (pas de défilement infini)
- **Il y a un an** : 3 à 5 faits marquants du même jour l’année précédente, monde et France, placés après « Vous êtes à jour »
- **Urgent** : bandeau rouge en haut de l’application
- **Détail** : chapô du média, mode lecture pour les articles en accès libre, résumé IA si un moteur est activé
- **Pourquoi je vois ça** : raison affichée sur chaque sujet (exemple : « 5 sources, thème santé »)

### Trier
- **Thèmes** : activables ou masquables (France, monde, local, économie, tech, santé, matériel médical, sciences, sport, culture, etc.)
- **Tri** : par importance, date ou intérêts
- **Dates** : aujourd’hui, hier, 7 jours, plage au choix
- **Affinage** : 👍 / 👎, mots-clés favoris ou exclus
- **Doublons** : un même événement n’apparaît qu’une fois

### Garder
- **Déjà lus** : onglet séparé, conservé 90 jours
  - Marquage manuel, par bouton ou glissement du doigt
  - Annulation possible, et « tout marquer comme lu »
  - État commun à tous les appareils
  - Un sujet lu qui évolue vraiment revient avec la mention « Mis à jour »
- **Favoris** : conservés sans limite, même une fois lus

### Régler
- **Paramètres** : voir section 3
- **État des sources** : signale un flux en panne ou muet

### Prévu pour la version 2
- Quoi de neuf : n’afficher que ce qui a changé sur un sujet déjà lu
- Suivre un sujet, avec chronologie
- Recherche dans les favoris, les lus et les archives
- Écoute audio du briefing
- Notifications sur le téléphone (Telegram ou ntfy), avec heures de silence de 22 h à 7 h réglables, sauf alertes officielles graves

Hors sujet : comptes multiples, X (payant), contournement des paywalls, IA locale (ressources insuffisantes).

## 3. Menu Paramètres
Accès par une roue dentée. Réglages enregistrés sur le serveur, donc communs aux appareils.

| Rubrique | Réglages | Par défaut |
|---|---|---|
| **Briefing** | Nombre de sujets, heure de préparation (semaine et week-end séparés), bloc « Il y a un an » | 10 sujets, 5 h, affiché |
| **Lieu** | Ville, département ; ajout de plusieurs lieux | Aucun |
| **Thèmes** | Activer, masquer, ordonner | Tous actifs |
| **Sources** | Ajouter, tester, mettre en pause, priorité, pannes | Liste de départ |
| **Mots-clés** | Favoris et exclus | Vide |
| **Lecture** | Taille du texte, mode sombre, passage automatique en « lu » à l’ouverture | Automatique désactivé |
| **IA** | Moteur, dépense du mois, plafond | Aucun moteur |
| **Données** | Durée de conservation, export des favoris et des réglages | 90 jours |
| **Avancé** | Fréquence de collecte, règle d’urgence | Voir section 6 |

### Lieu
- Recherche de la ville par nom ou code postal ; le département est rempli automatiquement
- Le lieu sert à l’actualité locale et à la vigilance météo
- Aucun lieu écrit dans le code
- Tant qu’aucun lieu n’est choisi, le thème local et la vigilance départementale restent inactifs, et l’application invite à le régler
- Quand le lieu change, l’application propose les sources locales correspondantes

Aucune clé ni aucun mot de passe n’est affiché ou saisi dans ce menu.

## 4. Sources
1. Flux RSS des médias, dont les flux « en continu »
2. Alertes officielles (vigilance Météo-France, services publics)
3. Bluesky et Mastodon : liste de comptes fiables choisis à la main

### Médias de départ (liste retenue pour commencer, flux à vérifier à l’étape 1)
| Thème | Médias |
|---|---|
| France et général | franceinfo, Le Monde, Le Figaro, Libération |
| Monde | France 24, RFI, Courrier international |
| Économie | Les Échos, La Tribune |
| Tech | Next, Numerama |
| Santé et matériel médical | ANSM, HAS, TICpharma |
| Sciences | Sciences et Avenir, Futura |
| Sport | L’Équipe |
| Local | Selon le lieu choisi dans les paramètres |

La liste s’ajuste à l’usage : après deux semaines, l’application indique les sources jamais lues ou souvent notées 👎, et propose de les mettre en pause. Rien n’est retiré sans validation.

Un média sans flux utilisable est remplacé. Un article payant n’affiche que son titre et son chapô.

### Source de « Il y a un an »
- La première année : pages quotidiennes du portail d’actualités de Wikipédia en anglais, complétées par une source française à choisir
- Ensuite : les briefings archivés par l’application
- Sans IA, les faits issus de la source anglaise s’affichent en anglais. Priorité donc à la source française.

## 5. Architecture
- **Interface** : application web en Vite, React, TypeScript, avec raccourci sur l’écran d’accueil. Pas de mode hors ligne, qui exigerait le HTTPS.
- **Serveur** : Node et TypeScript (collecte, tri, API) ; il sert aussi l’interface
- **Base** : SQLite, dans un volume Docker persistant
- **Installation** : Docker Compose, un seul conteneur léger, redémarrage automatique
- **Accès** : `http://<adresse de la machine>:<port>`, comme les autres applis. À distance, par le Tailscale déjà en place (sous-réseau et nœud de sortie), sans modifier sa configuration. Pas d’adresse `.ts.net`, pas de Funnel, aucun port ouvert sur Internet.
- **Port** : un seul port libre, réglable dans `.env` (`BRIEFING_PORT`). Avant l’installation, lister les ports déjà pris ; ne jamais modifier le port d’une autre application.
- **IA** : facultative, moteur interchangeable, aucun par défaut

Hors de la maison, Tailscale doit être actif sur le téléphone pour ouvrir l’application.

## 6. Règles de fonctionnement
- **Briefing** : prêt à l’heure choisie dans les paramètres, puis complété à l’ouverture si une info importante est arrivée entre-temps
- **Collecte** : toutes les 2 à 5 minutes pour les sources prioritaires, 15 à 30 minutes pour les autres
- **Urgence** : alerte officielle, ou même événement publié par au moins 3 sources fiables en 30 minutes (à ajuster). Des médias qui reprennent la même dépêche comptent pour une seule source.
- **Conservation** : articles et « Déjà lus » 90 jours ; favoris et briefings quotidiens sans limite. Un favori garde sa propre copie du contenu affiché.
- **Secrets** : uniquement sur le serveur, dans `.env`, jamais dans Git

### IA
L’application doit être complète sans IA :

| Besoin | Sans IA |
|---|---|
| Résumé de 3 lignes | Chapô du média, raccourci proprement |
| Importance | Nombre de sources indépendantes, priorité de la source, fraîcheur |
| Thème | Rubrique du flux et mots-clés |
| Doublons | Ressemblance des titres et des chapôs |

Moteurs activables plus tard, un seul à la fois :
- **Gemini, offre gratuite** : contenus réutilisés par Google, quotas et conditions pour l’Europe à vérifier
- **Claude Haiku 5.5** : environ 0,70 $ par mois pour 50 résumés par jour (estimation), plafond proposé de 1 $

Au plafond, à court de quota ou en cas de panne, l’application revient au chapô du média.

## 7. Fichiers du projet
```
CLAUDE.md
CHANGELOG.md
PLAN.md
docs/
  cahier-des-charges.md
  architecture.md
  decisions.md      (date, choix, raison)
  sources.md        (nom, adresse, thème, priorité, fiabilité)
  exploitation.md   (installation Docker, mise à jour, sauvegarde, restauration)
```

### Contenu de départ de CLAUDE.md
```
# Projet Briefing
Appli d’actualités personnelle, mobile d’abord, sans publicité.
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
(à compléter)
```

### Modèle de CHANGELOG.md
```
# Changelog
## [Non publié]
### Ajouté
### Modifié
### Corrigé
```

## 8. Étapes
| Étape | Contenu | Terminé quand |
|---|---|---|
| 0 | Documentation | Fichiers créés et relus |
| 1 | Vérification des flux, collecte RSS, stockage, doublons, état des sources | Les articles arrivent sans répétition |
| 2 | Choix des ports libres, première installation Docker ; interface au pouce, thèmes, tri, dates, favoris, déjà lus, paramètres de base dont le lieu | Utilisable sur téléphone |
| 3 | Briefing sans IA, « Il y a un an », « Pourquoi je vois ça » | Briefing lisible en 5 minutes |
| 4 | Urgences et vigilance météo dans l’application | Bandeau affiché lors d’une alerte de test |
| 5 | Bluesky et Mastodon | Comptes choisis intégrés |
| 6 | Sauvegarde automatique, export, restauration | Restauration testée |
| 7 | Facultatif : comparaison des moteurs IA sur 20 articles | Choix noté dans decisions.md |

### Avancement au 31/12/2026
| Étape | État | Version |
|---|---|---|
| 0 à 4 | Terminées | — |
| 5 | Terminée ; premier compte Mastodon de départ en 0.8.15 | 0.5.0 |
| 6 | Terminée ; restauration aussi depuis l’application, journal | 0.6.0 à 0.6.3 |
| Hors plan : L’essentiel, filtre anti-pub, repères de confiance, 15 thèmes | Terminé | 0.7.0 |
| Hors plan : recherche (avancée de la version 2), « Tout lu », Brief IA | Terminé | 0.8.0 |
| Hors plan : alertes plus sûres, pannes et contenus piégés | Terminé | 0.8.1 et 0.8.2 |
| Hors plan : L’essentiel allégé, thèmes Économie et Sciences, publicités, confort de lecture | Terminé | 0.8.3 |
| Hors plan : défauts de l’audit du 30/12/2026 | Terminé | 0.8.4 |
| Hors plan : actualisation visible, geste, alertes rouges et orange séparées | Terminé | 0.8.5 |
| Hors plan : alertes manquées ou non vérifiées, d’après l’audit de la 0.8.5 | Terminé | 0.8.6 |
| Hors plan : numéros jamais réutilisés, source supprimée pendant sa collecte, d’après l’audit de la 0.8.5 | Terminé | 0.8.7 |
| Hors plan : contrôle de santé, retour à la version précédente, journal des scripts, d’après l’audit de la 0.8.5 | Terminé | 0.8.8 |
| Hors plan : flux piégé, horloge déréglée, longues périodes, d’après l’audit de la 0.8.5 | Terminé | 0.8.9 |
| Hors plan : export toujours relisible, restauration coupée, d’après l’audit de la 0.8.5 | Terminé | 0.8.10 |
| Hors plan : finitions (tests, fuseau de `/controle`, textes, adresse privée), d’après l’audit de la 0.8.5 | Terminé | 0.8.11 |
| Hors plan : suite de l’audit (anti-pub, messages officiels, thèmes, flux inhabituels) | Terminé | 0.8.12 |
| Hors plan : licence MIT | Terminé | 0.8.13 |
| Hors plan : crues et vigilances météo non situées, signalées | Terminé | 0.8.14 |
| Hors plan : La Quadrature du Net, sans doublon avec une source ajoutée à la main | Terminé | 0.8.15 |
| Hors plan : nombres sur les boutons du menu | Terminé | 0.8.16 |
| 7 | Facultative, non commencée | — |

Pas encore fait : proposer de mettre en pause les sources jamais lues, et toute la version 2.

## 9. Décisions prises
- [x] Nom : Briefing
- [x] Passage en « lu » manuel, automatique en option
- [x] « Déjà lus » conservés 90 jours
- [x] « Il y a un an » : monde et France
- [x] Ville et département réglables dans les paramètres
- [x] Pas de notifications sur le téléphone en version 1
- [x] Installation dans Docker, accès par adresse IP locale et port, Tailscale inchangé
- [x] Pas d’adresse `.ts.net` ni de HTTPS
- [x] Heure du briefing réglable, 5 h par défaut
- [x] Liste de médias de départ, ajustée à l’usage
- [x] Pas d’IA locale ; aucun moteur IA par défaut, donc 0 €

## 10. À vérifier ou à décider
- [x] Vérification des flux des médias : Challenges remplace Les Échos
- [x] Un port libre sur la machine Docker : 8787
- [x] Source française pour « Il y a un an » : archives de franceinfo
- [ ] Conditions générales de franceinfo : non relues
- [x] Vigilance Météo-France : par MeteoAlarm, usage personnel seulement
- [x] Comptes Bluesky et Mastodon : 8 comptes Bluesky, 1 compte Mastodon

## 11. Premier message à donner à Claude Code
> Lis PLAN.md. Pose-moi tes questions s’il reste un point bloquant, puis crée uniquement CLAUDE.md, CHANGELOG.md et le dossier docs/. Ne code rien avant ma validation.
