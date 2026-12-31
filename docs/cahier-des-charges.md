# Cahier des charges

Source : `PLAN.md`, version 6 du 29/12/2026. Ce document dit **ce que fait** l’application ; `architecture.md` dit comment, et `mode-d-emploi.md` comment s’en servir.

État au 31/12/2026, version 0.8.16 : étapes 0 à 6 développées. Ce qui ne l’est pas est signalé.

## Objectif
Être informé en 5 minutes au lieu d’une heure, avec l’info urgente rapidement.

- Un seul utilisateur
- Utilisable au pouce : iPhone, Android, tablette
- Confortable aussi sur PC : largeur de l’écran exploitée, souris et clavier (tout geste du doigt a son bouton)
- Aucune publicité
- Lecture dans l’application, sans passer par les sites
- Gratuit par défaut, et complet sans IA

## Version 1

### Lire
| Fonction | Attendu | Étape |
|---|---|---|
| Mon briefing | 10 sujets maximum, 3 lignes chacun, source affichée, puis « Vous êtes à jour » ; pas de défilement infini | 3 |
| Il y a un an | 3 à 5 faits du même jour l’année précédente, monde et France, après « Vous êtes à jour » | 3 |
| Pourquoi je vois ça | Raison affichée sur chaque sujet (« 5 sources, thème santé ») | 3 |
| Urgent | Bandeau rouge en haut de l’application | 4 |
| Détail | Chapô du média, mode lecture pour les articles en accès libre, résumé IA si un moteur est activé | 3 (résumé IA : 7) |

Un article payant n’affiche que son titre et son chapô.

### Trier
| Fonction | Attendu | Étape |
|---|---|---|
| Doublons | Un même événement n’apparaît qu’une fois | 1 |
| Thèmes | Activables ou masquables | 2 |
| Tri | Par importance, date ou intérêts | 2 |
| L’essentiel | Sujets repris par 2 médias, informations officielles, sujets locaux ou choisis par un mot favori ; le reste dans « Tout voir » | 0.7.0 |
| Filtre anti-pub | Publicités écartées, consultables ; se coupe | 0.7.0 |
| Repère de confiance | « Officiel », nombre de médias ou « Une seule source » | 0.7.0 |
| Recherche | Dans Actualités (tous les articles conservés), Favoris et Déjà lus | 0.8.0 |
| Nombres sur les boutons | Sujets à lire (Briefing, Actualités), favoris, problèmes en cours (Paramètres) | 0.8.16 |
| Tout lu | Marque la vue affichée, après confirmation, annulable | 0.8.0 |
| Dates | Aujourd’hui, hier, 7 jours, plage au choix de 31 jours au plus | 2 |
| Affinage | 👍 / 👎, mots-clés favoris ou exclus | 2 |

### Garder
- **Déjà lus** (étape 2) : onglet séparé, conservé 90 jours
  - Marquage manuel, par bouton ou glissement du doigt
  - Annulation possible, et « tout marquer comme lu »
  - État commun à tous les appareils
  - Un sujet qui évolue vraiment revient avec la mention « Mis à jour »
- **Favoris** (étape 2) : conservés sans limite, même une fois lus, avec leur propre copie du contenu affiché

### Paramètres
Accès par le dernier onglet. Réglages enregistrés sur le serveur, donc communs aux appareils. Aucune clé ni aucun mot de passe n’y est affiché ou saisi.

| Rubrique | Réglages | Par défaut |
|---|---|---|
| Briefing | Nombre de sujets, heure de préparation (semaine et week-end séparés), bloc « Il y a un an » | 10 sujets, 5 h, affiché |
| Lieu | Ville, département ; plusieurs lieux possibles | Aucun |
| Thèmes | Activer, masquer, ordonner | Tous actifs |
| Filtre anti-pub | Activer ou couper | Actif |
| Sources | Ajouter, tester, mettre en pause, priorité, pannes | Liste de départ |
| Mots-clés | Favoris et exclus | Vide |
| Lecture | Taille du texte, mode sombre, passage automatique en « lu » à l’ouverture | Automatique désactivé |
| IA (non développé, étape 7) | Moteur, dépense du mois, plafond | Aucun moteur |
| Conservation | Durée de conservation des articles | 90 jours |
| Sauvegarde | Fréquence, heure, nombre gardé, restauration, vérification, téléchargement, export et import | Chaque jour à 3 h 30, 7 gardées |
| Journal | État général, historique, filtres, téléchargement | Sans réglage |
| Alertes | Météo, crues, grosses actualités, mots graves, alerte de test | Toutes actives |

**Lieu**
- Recherche par nom ou code postal ; le département est rempli automatiquement
- Sert à l’actualité locale et à la vigilance météo
- Aucun lieu écrit dans le code
- Sans lieu choisi : thème local et vigilance départementale inactifs, et l’application invite à le régler
- Quand le lieu change, l’application propose les sources locales correspondantes

**État des sources** (étape 1) : signale un flux en panne ou muet.

## Règles de fonctionnement
- **Briefing** : prêt à l’heure choisie, complété à l’ouverture si une info importante est arrivée entre-temps
- **Collecte** : toutes les 5 minutes pour les sources prioritaires, 30 minutes pour les autres
- **Urgence** : alerte officielle, ou même événement publié par au moins 3 sources fiables en 3 heures, s’il est grave (liste réglable), récent et sérieux : victimes, danger ou forte ampleur. Sans mot grave, un sujet repris par 6 sources fiables en une heure est affiché en orange. Des médias qui reprennent la même dépêche comptent pour une seule source.
- **Conservation** : articles et « Déjà lus » 90 jours ; favoris et briefings quotidiens sans limite
- **Sources** (non développé) : après deux semaines, l’application propose de mettre en pause celles jamais lues ou souvent notées 👎. Rien n’est retiré sans validation.

### Sans IA
| Besoin | Méthode |
|---|---|
| Résumé de 3 lignes | Chapô du média, raccourci proprement |
| Importance | Nombre de sources indépendantes, priorité de la source, fraîcheur |
| Thème | Rubrique du flux et mots-clés ; 15 thèmes |
| Fiabilité | Nombre de médias, organisme officiel ; aucune vérification des faits |
| Publicité | Écartée d’après le média, puis le titre ; consultable |
| Doublons | Ressemblance des titres et des chapôs |

### Avec IA (facultatif, étape 7)
Un seul moteur à la fois. Au plafond, à court de quota ou en cas de panne, retour au chapô du média.

## Version 2
- Quoi de neuf : n’afficher que ce qui a changé sur un sujet déjà lu
- Suivre un sujet, avec chronologie
- Recherche dans les anciens briefings (faite en 0.8.0 pour les actualités, les favoris et les lus)
- Écoute audio du briefing
- Notifications sur le téléphone (Telegram ou ntfy), silence de 22 h à 7 h réglable, sauf alertes officielles graves

## Hors sujet
Comptes multiples, X (payant), contournement des paywalls, IA locale.

## Étapes
| Étape | Contenu | Terminé quand |
|---|---|---|
| 0 | Documentation | Fichiers créés et relus |
| 1 | Vérification des flux, collecte RSS, stockage, doublons, état des sources | Les articles arrivent sans répétition |
| 1 (fin) | Installation Docker avancée, pour le test de 24 h sur la machine Docker | 24 h de collecte sans répétition |
| 2 | Interface au pouce, thèmes, tri, dates, favoris, déjà lus, paramètres de base dont le lieu | Utilisable sur téléphone et sur PC |
| 3 | Briefing sans IA, « Il y a un an », « Pourquoi je vois ça » | Briefing lisible en 5 minutes |
| 4 | Urgences et vigilance météo | Bandeau affiché lors d’une alerte de test |
| 5 | Bluesky et Mastodon | Comptes choisis intégrés |
| 6 | Sauvegarde automatique, export, restauration | Restauration testée |
| 7 | Facultatif : comparaison des moteurs IA sur 20 articles | Choix noté dans `decisions.md` |

## Points à préciser
Aucun n’est bloquant.

| Point | Avant l’étape |
|---|---|
| Sources locales d’outre-mer : aucun flux trouvé pour l’instant | Non attribuée |
| Conditions d’utilisation de franceinfo pour « Il y a un an » : `robots.txt` ne l’interdit pas, conditions générales non relues | Non attribuée |
