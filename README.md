# Briefing

Application d’actualités personnelle : l’essentiel en 5 minutes, sans publicité et sans intelligence artificielle. Pour téléphone, tablette et PC. Un seul utilisateur, sur sa propre machine.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/presentation-sombre.png">
  <img src="docs/images/presentation.png" alt="Briefing sur PC et sur téléphone, en clair et en sombre">
</picture>

## Ce qu’elle fait
- **Briefing du matin** : 10 sujets au plus, puis « Vous êtes à jour »
- **L’essentiel** : sujets repris par plusieurs médias, sources officielles, actualité locale
- **Tri** : 15 thèmes, doublons regroupés, publicités écartées, mots favoris ou exclus
- **Repère de confiance** : « Officiel », « 5 médias » ou « Une seule source »
- **Alertes** : vigilance météo, crues, grosses actualités
- **Recherche** dans tous les articles conservés
- **Favoris, déjà lus, mode lecture**
- **Sauvegarde** chaque nuit, contrôlée, avec restauration depuis l’application

Elle ne vérifie pas les faits et n’envoie pas de notification sur le téléphone.

## En images
| Le briefing du matin | Un sujet, tous ses médias | Une alerte | Apparence sombre |
|---|---|---|---|
| <img src="docs/images/telephone-briefing.png" alt="Liste des sujets du briefing" width="200"> | <img src="docs/images/telephone-sujet.png" alt="Détail d’un sujet avec les articles de chaque média" width="200"> | <img src="docs/images/telephone-alerte.png" alt="Bandeau de vigilance orange" width="200"> | <img src="docs/images/telephone-actualites-sombre.png" alt="Actualités en apparence sombre" width="200"> |

Sur PC, la liste et le détail sont côte à côte ; sur tablette, les sujets sont sur deux colonnes.

<img src="docs/images/pc-actualites.png" alt="Actualités sur PC, avec un sujet ouvert à droite" width="62%"> <img src="docs/images/tablette-actualites.png" alt="Actualités sur tablette, en deux colonnes" width="27%">

Médias, ville et informations de ces images sont inventés.

## Installer
Il faut une machine Linux avec Git et Docker (Compose v2).
```
sudo git clone https://github.com/yanfrance-droid/briefing.git /opt/briefing
sudo /opt/briefing/install.sh
```
Le script choisit un port libre et ne touche pas aux autres applications. Pour mettre à jour : `sudo /opt/briefing/update.sh`.

L’application n’a pas de mot de passe : la garder sur un réseau privé, sans l’ouvrir sur Internet.

## Documentation
| Document | Contenu |
|---|---|
| [Mode d’emploi](docs/mode-d-emploi.md) | Utiliser l’application |
| [Exploitation](docs/exploitation.md) | Installer, mettre à jour, sauvegarder, dépanner |
| [Cahier des charges](docs/cahier-des-charges.md) | Ce que fait l’application, ce qui reste à faire |
| [Architecture](docs/architecture.md) | Comment elle est construite, règles de tri |
| [Sources](docs/sources.md) | Médias et comptes suivis |
| [Décisions](docs/decisions.md) | Chaque choix et sa raison |
| [Changelog](CHANGELOG.md) | Nouveautés de chaque version |
| [Plan](PLAN.md) | Plan d’origine et avancement |

## Développer
Node 24 minimum.
```
npm install
npm run build
npm start
```
Puis ouvrir http://127.0.0.1:8787. Tests : `npm test` et `npm run types`. Refaire les images : `npm run captures`. Règles du projet : [CLAUDE.md](CLAUDE.md).

## Licence
Le code de Briefing est sous [licence MIT](LICENSE). Elle ne couvre pas les articles, flux, marques et données des médias et services consultés, qui restent soumis à leurs propres conditions.
