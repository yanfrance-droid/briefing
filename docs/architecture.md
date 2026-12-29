# Architecture

État : serveur de collecte développé (étape 1), avec son installation Docker. Interface et API : étape 2.

## Vue d’ensemble
```
Flux RSS, alertes officielles, Bluesky, Mastodon
                    │
                    ▼
┌─────────── conteneur unique ───────────┐
│ Serveur Node + TypeScript              │
│   collecte → doublons → tri → API      │
│   sert aussi l’interface               │
│                   │                    │
│                   ▼                    │
│   SQLite (volume Docker persistant)    │
└────────────────────────────────────────┘
                    │  HTTP, port BRIEFING_PORT
                    ▼
Téléphone ou tablette (réseau local ou Tailscale)
```

## Composants
| Élément | Choix |
|---|---|
| Interface | Application web Vite, React, TypeScript ; raccourci sur l’écran d’accueil |
| Serveur | Node et TypeScript : collecte, tri, API, et service de l’interface |
| Base | SQLite, dans un volume Docker persistant |
| Installation | Docker Compose, un seul conteneur léger, redémarrage automatique |
| IA | Facultative, moteur interchangeable, aucun par défaut |

Pas de mode hors ligne : il exigerait le HTTPS.

## Accès réseau
- Adresse : `http://192.168.0.59:<port>`
- Port : un seul, réglable dans `.env` (`BRIEFING_PORT`)
- À distance : par le Tailscale déjà en place, sans modifier sa configuration ; il doit être actif sur le téléphone
- Pas d’adresse `.ts.net`, pas de Funnel, aucun port ouvert sur Internet

Le plan ne prévoit pas de connexion par mot de passe : toute personne ayant accès au réseau local ou au Tailscale peut ouvrir l’application.

## Conteneur
- Image `node:24-alpine`, utilisateur sans droits d’administration, système de fichiers en lecture seule
- Données dans le volume `briefing-donnees`
- Port interne fixe (8787) ; seul le port de la machine change, dans `.env`
- `/sante` répond « ok » : Docker s’en sert pour surveiller l’application

## Données à conserver
| Donnée | Durée |
|---|---|
| Articles | 90 jours (réglable) |
| Déjà lus | 90 jours (réglable) |
| Favoris, avec copie du contenu affiché | Sans limite |
| Briefings quotidiens | Sans limite ; ils alimentent « Il y a un an » après la première année |
| Paramètres | Sans limite, communs aux appareils |
| Sources et leur état | Sans limite |

### Tables
Dates en millisecondes UTC.

| Table | Contenu |
|---|---|
| `sources` | Flux, réglages, dernier succès, échecs de suite, dernière erreur |
| `articles` | Titre, chapô, adresse, dates, source, événement ; adresse unique |
| `evenements` | Regroupe les articles sur un même fait |
| `collectes` | Historique des collectes, conservé 30 jours |

## Code du serveur (`serveur/src/`)
| Fichier | Rôle |
|---|---|
| `index.ts` | Démarrage, planification, page de contrôle |
| `config.ts` | Port, base, fréquences, durées |
| `sources-depart.ts` | Liste ajoutée au premier démarrage |
| `base.ts` | Schéma, transactions, purge |
| `telechargement.ts` | Requêtes HTTP, réessais, cache (304) |
| `flux.ts`, `nettoyage.ts` | Lecture RSS et Atom, texte, dates, adresses |
| `doublons.ts` | Regroupement en événements |
| `collecte.ts` | Collecte et enregistrement |
| `etat.ts` | État d’une source |
| `page.ts` | Page de contrôle provisoire |
| `collecte-unique.ts`, `verifier.ts` | Commandes de contrôle |

## Collecte
- Toutes les 30 secondes, le serveur lance les sources arrivées à échéance : 5 minutes en priorité haute, 30 en normale ; 4 à la fois.
- Une coupure ou une erreur du serveur distant donne lieu à 3 nouveaux essais ; un refus (403, 404) n’est pas réessayé avant l’échéance suivante.
- **En panne** : 3 collectes de suite en échec. **Muette** : aucun article récent dans le délai propre à la source.
- Un article de plus de 30 jours à son arrivée est ignoré.

## Regroupement des doublons
1. Même adresse, ou même identifiant dans le même flux : article déjà connu, mis à jour si le texte a changé.
2. Sinon, comparaison des mots du titre (poids 2) et du chapô (poids 1) avec les articles parus à moins de 48 h. Les mots rares comptent davantage.
3. Rattachement si la ressemblance atteint 0,26 avec un autre média, 0,45 au sein du même média, et 0,18 en moyenne avec tout l’événement.

Limite connue : deux articles sur le même fait, mais écrits avec des mots très différents, peuvent rester séparés.

## Contraintes
- Secrets uniquement sur le serveur, dans `.env`, jamais dans Git ni dans l’interface
- Aucun lieu écrit dans le code
- L’application fonctionne entièrement sans IA ; toute panne du moteur ramène au chapô du média
- Un flux en panne ne doit pas bloquer la collecte des autres
