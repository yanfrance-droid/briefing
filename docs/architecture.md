# Architecture

État : version 0.8.16, étapes 1 à 6 développées. L’IA (étape 7) ne l’est pas.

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
- Adresse : `http://<adresse de la machine>:<port>`
- Port : un seul, réglable dans `.env` (`BRIEFING_PORT`)
- À distance : par le Tailscale déjà en place, sans modifier sa configuration ; il doit être actif sur le téléphone
- Pas d’adresse `.ts.net`, pas de Funnel, aucun port ouvert sur Internet

Il n’y a pas de connexion par mot de passe : toute personne ayant accès au réseau local ou au Tailscale peut ouvrir l’application.

## Conteneur
- Image `node:24-alpine`, utilisateur sans droits d’administration, système de fichiers en lecture seule
- Données dans le volume `briefing-donnees`
- Port interne fixe (8787) ; seul le port de la machine change, dans `.env`
- `/sante` répond « ok » si la base se lit et si l’interface est complète, sinon une erreur 503, notée une fois au journal. Une panne d’Internet ou d’un média n’y compte pas. Docker et `update.sh` s’en servent ; Docker affiche « unhealthy » mais ne redémarre pas l’application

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
| `reglages` | Paramètres communs aux appareils. Mots-clés, lieux et thèmes changent un par un (`POST /api/reglages/liste`) |
| `etats` | Sujets lus et heure de lecture |
| `favoris` | Favoris avec leur copie ; un retrait est annulable pendant un jour |
| `alertes` | Dernière réponse de chaque service officiel, nombre de bulletins météo illisibles, lignes de crue illisibles, grosses actualités, test, zones des cours d’eau |
| `alertes_masquees` | Alertes fermées et niveau au moment de la fermeture |
| `briefings` | Briefing de chaque jour, avec copie des sujets, sans limite de durée |
| `passe` | Faits de l’année précédente, un enregistrement par jour |
| `avis` | 👍 / 👎, avec thème et titre : ils survivent à la suppression des articles |

## Code du serveur (`serveur/src/`)
| Fichier | Rôle |
|---|---|
| `index.ts` | Démarrage et planification |
| `serveur.ts` | HTTP : interface, page de contrôle, protections |
| `api.ts` | Adresses de l’API |
| `evenements.ts` | Listes, tris, recherche, lus, favoris, avis |
| `alertes.ts` | Vigilance météo, crues, alertes affichées et masquées, services muets ou incertains, un seul passage à la fois |
| `urgences.ts` | Règles « Info urgente » et « Actualité importante » |
| `briefing.ts` | Choix des sujets, préparation, ajouts, archives |
| `passe.ts` | « Il y a un an » |
| `lecture.ts` | Mode lecture : téléchargement, délai |
| `extraction.ts`, `fil-lecture.ts` | Texte d’une page, extrait dans un fil séparé |
| `calendrier.ts` | Jour et heure dans le fuseau de l’application |
| `reglages.ts` | Lecture et contrôle des paramètres |
| `sources.ts` | Gestion et test des sources |
| `lieux.ts` | Recherche de ville, sources locales par département, noms des départements |
| `themes.ts` | Thème d’un article : rubrique de son adresse, puis mots du titre et du résumé |
| `publicite.ts` | Filtre anti-pub |
| `types.ts` | Types partagés avec l’interface |
| `config.ts` | Port, base, fréquences, durées |
| `sources-depart.ts` | Sources de départ, ajoutées au démarrage si ni leur clé ni leur adresse n’est déjà dans la base |
| `base.ts` | Schéma, numéros, transactions, purge |
| `telechargement.ts` | Requêtes HTTP, réessais, redirections, cache (304) |
| `adresses.ts` | Refus des adresses du réseau local |
| `flux.ts`, `nettoyage.ts` | Lecture RSS et Atom, texte, dates, adresses |
| `reseaux.ts` | Pages Bluesky et Mastodon : adresses, tri des messages, titre et résumé |
| `doublons.ts` | Regroupement en événements |
| `collecte.ts` | Collecte et enregistrement |
| `sauvegarde.ts` | Sauvegardes : planification, contrôle, liste, restauration |
| `journal.ts` | Journal, messages d’échec compréhensibles |
| `surveillance.ts` | Pannes en cours, état général, démarrages |
| `echange.ts` | Export et import |
| `restaurer.ts` | Commandes appelées par `restore.sh` |
| `remplacement.ts` | Remplacement du fichier de la base, et reprise après une coupure |
| `etat.ts` | État d’une source |
| `page.ts` | Page de contrôle, sur `/controle` |
| `collecte-unique.ts`, `verifier.ts` | Commandes de contrôle |

## Outils (`outils/`)
| Fichier | Rôle |
|---|---|
| `demo.ts` | Données inventées |
| `captures.ts` | Images de `docs/images/`, sans toucher aux vraies données |
| `nettoyage.sh` | Fonctions communes aux scripts : nettoyage, version, écriture au journal |

## Interface (`interface/src/`)
| Fichier | Rôle |
|---|---|
| `App.tsx` | Navigation, listes, filtres, actions |
| `Journal.tsx` | État général et historique |
| `listes.ts` | Suite d’une liste sans perte ni compteur faux, repères du bouton « retour », message et heure d’actualisation |
| `Tirage.tsx` | Geste « tirer pour actualiser » |
| `periode.ts` | Heures des vigilances en français |
| `Operation.tsx` | Fenêtre : question, attente, réussite ou échec |
| `Carte.tsx` | Carte d’un sujet, gestes et boutons |
| `Secours.tsx` | Message et bouton « Recharger » si l’affichage échoue |
| `Bandeau.tsx` | Alertes en haut des écrans |
| `Briefing.tsx` | Écran du briefing |
| `Detail.tsx` | Articles d’un sujet |
| `Lire.tsx` | Texte d’un article |
| `Parametres.tsx` | Paramètres |
| `Champs.tsx` | Interrupteurs, choix et blocs des paramètres |
| `Donnees.tsx` | Sauvegardes, export et import |
| `icones.tsx` | Icônes |
| `api.ts`, `main.tsx` | Appels au serveur et noms des thèmes ; démarrage |
| `style.css` | Couleurs claires et sombres, trois présentations |

- **Téléphone** : une colonne, commandes en bas.
- **Tablette en portrait** (à partir de 640 px) : deux colonnes, commandes en bas.
- **Tablette en paysage et PC** (à partir de 960 px) : menu à gauche, liste, détail à droite.

La vue (L’essentiel ou Tout voir), la période et le tri sont propres à chaque appareil ; tout le reste est commun.

## Nombres sur les boutons
- `GET /api/nombres` : sujets à lire du dernier briefing et favoris ; avec les filtres d’Actualités (`niveau`, `theme`, `debut`, `fin`), leur nombre de sujets aussi. Mêmes fonctions que les listes, donc mêmes nombres.
- L’onglet affiché prend son nombre dans sa liste, sans nouveau calcul. Les autres sont redemandés après chaque geste, à chaque changement d’onglet et chaque minute quand l’écran est visible.
- Compter Actualités relit tous les articles de la période : environ 0,1 seconde sur 24 heures, 0,6 sur 7 jours et 2,5 sur 31 jours, pour 1 000 articles par jour sur le PC de développement. Sur « 7 derniers jours » et « Dates au choix », ce nombre n’est donc recalculé que toutes les 5 minutes au plus (`PAUSE_LONGUES`).

## Recherche
- `GET /api/evenements?vue=recherche&texte=…` : tous les mots sont exigés, au besoin répartis entre les articles d’un sujet ; un début de mot suffit, accents et pluriel ignorés. Du plus récent au plus ancien.
- Ni index ni colonne : les articles sont relus à chaque recherche, environ 0,3 seconde pour 90 000 articles sur le PC de développement.
- « Déjà lus » : même règle avec `vue=lus&texte=…`. Favoris : dans l’interface, qui les a déjà tous.

## Briefing
- Préparé après la première collecte qui suit l’heure choisie (fuseau de l’application, `BRIEFING_FUSEAU`), sur les dernières 24 heures. Avant cette heure, celui de la veille reste affiché.
- Ordre du tri « Mes intérêts ». Au plus 2 sujets par grande affaire (ressemblance d’au moins 0,12 entre les textes de deux sujets) et 30 % par thème ; la limite de thème cède si les sujets manquent. Un seul sujet de justice et un seul de crypto, sans compter ceux repris par 4 médias.
- Un sujet du briefing précédent ne revient que si de nouveaux médias en parlent.
- Jusqu’à 3 ajouts dans la journée, pour un sujet né après la préparation et repris par 4 médias. Ils s’ajoutent au nombre choisi.

## Alertes
- **Météo et crues** : services officiels interrogés toutes les 10 minutes, et aussitôt après un changement de lieu. Rien n’est demandé sans lieu choisi. Toute la France est reçue ; le tri par département se fait dans l’application.
- **Bulletins** : le plus récent remplace les précédents pour un même département et un même phénomène. Une alerte météo s’arrête à son heure de fin, même si le service ne répond plus ; une crue, 6 heures après la dernière réponse de Vigicrues.
- **Bulletin illisible** : une alerte en cours sans niveau, date d’envoi ou zone est comptée, et une ligne « non vérifiée » s’affiche aussitôt. Si aucun département n’est reconnu ou si rien n’est lisible, la réponse précédente est gardée. Une levée sans zone est normale : MeteoAlarm en envoie chaque jour.
- **Zone inconnue** : une vigilance orange ou rouge en cours, pour une zone qui n’est pas un département connu, affiche « non vérifiée » avec son nom, jusqu’à son heure de fin. Rien pour le jaune, une levée ou un bulletin terminé.
- **Ligne de crue illisible** : orange ou rouge sans code ou sans nom, ou niveau inconnu (`cruesIllisibles`). Elle est nommée, les autres lignes sont gardées. Si aucune n’est lisible, la réponse précédente reste.
- **Une ligne par service** : un service muet n’est jamais aussi annoncé « incertain ». Rien n’est annoncé sans ville. Une zone inconnue suit le réglage météo ou crues, selon le bulletin.
- **Passages** : jamais deux à la fois. Un changement de ville pendant un passage en lance un autre juste après.
- **Cours d’eau** : rattachés aux départements par la commune de leurs stations de mesure, une seule fois. Une réponse vide est redemandée une heure plus tard. Tant qu’une rivière en orange ou en rouge n’a pas de département, une ligne « non vérifiée » la nomme (`incertains`).
- **Grosse actualité** : trois questions, dans `devenuUrgent`. Trois oui donnent une alerte rouge ; un fait grave et récent d’ampleur inconnue, une orange. L’orange est affichée 6 heures depuis l’annonce ; le rouge, 6 heures depuis que la gravité est connue, au plus tard 12 heures après l’annonce. Un rouge terminé est retenu 12 heures de plus sans être affiché, pour ne pas se rallumer. Un sujet déjà lu peut passer au rouge, jamais à l’orange.
  1. **Grave ?** Au moins 2 médias annoncent un événement de la liste. Chaque mot a sa famille (`FAMILLES`) : façons de l’écrire, ce qui le rend sérieux (`office`), ce qui l’en empêche (`sauf`).
  2. **Vient d’arriver ?** 3 médias fiables en 3 heures, au plus 12 heures après le premier titre grave. Écarté si la moitié des titres, 2 au moins, parlent de suites (`SUITE` : enquête, procès, hommages), de ce qui n’a pas eu lieu (`PAS_ARRIVE` : projet déjoué, menace, étude), d’un exercice (`EXERCICE`) ou d’une image (`FIGURE`). Un conflit doit citer un pays ou une armée, et ne pas durer déjà.
  3. **Sérieux ?** Au moins 3 morts, disparus ou victimes, comptés dans les titres (`bilan`), ou une gravité d’office : attentat, forte magnitude, lieu public visé, etc.
- **Mot ajouté par l’utilisateur** : hors des familles, il suffit qu’il soit dans les titres de 2 médias. Un mot retiré arrête la surveillance de sa famille.
- **Actualité importante** : 6 médias fiables en une heure, sans mot grave, sauf en sport. Bandeau orange, qui passe au rouge si le sujet devient grave.
- **Thème masqué ou mot exclu** : retire les actualités importantes (orange), jamais une info urgente (rouge).
- **Réglages** : `alerteActu` montre les rouges, `alerteImportante` les orange. Le choix se fait à l’affichage : une alerte coupée revient si on la réactive avant sa fin.
- **Alerte masquée** : elle le reste pour l’épisode en cours. Elle revient si elle s’aggrave, ou si elle avait disparu depuis 3 heures.
- **Service muet** : après 40 minutes sans réponse, comptées depuis le démarrage ou la dernière restauration, une ligne l’annonce dans Briefing.
- **Limites** : le bandeau n’est visible que dans l’application. La règle repose sur des mots : elle peut manquer un événement ou se tromper. La modifier demande de la mesurer sur de vrais sujets et sur les cas de `cas-urgences.txt` et `alertes.test.ts`.

## Il y a un an
Le briefing archivé du même jour s’il existe, sinon la page d’archives de franceinfo. Les titres proches sont regroupés ; les sujets ayant le plus d’articles sont retenus, 5 au plus, 3 au plus par zone. Limite connue : un sujet anecdotique mais très repris peut apparaître.

## Mode lecture
Le serveur télécharge la page à la demande et n’en garde que le texte, en mémoire, jamais dans la base. Seules les adresses déjà connues de l’application sont acceptées. Un refus du site ou un article payant n’est pas contourné. Une panne (site muet, erreur 5xx) est renvoyée en 503 (`Injoignable`) : l’écran propose alors « Réessayer ». L’extraction se fait dans un fil séparé, arrêté après 10 secondes : une page piégée ne bloque pas l’application.

## Thème d’un sujet
Calculé à l’affichage, jamais enregistré : une règle modifiée s’applique aussitôt aux articles déjà reçus. Dans l’ordre :
1. la rubrique lue dans l’adresse de l’article, si elle est précise ;
2. sinon les mots du titre ; le résumé peut confirmer, jamais décider seul ;
3. un sujet clairement étranger d’une source « France » va dans Monde ; Politique et Justice ne concernent que la France ;
4. dans le doute, le thème de la source est gardé.

Sources Économie : Argent et Bourse ou Crypto d’abord. Un titre qui parle ensuite de prix, d’emploi, d’entreprise ou de taxe (`ECONOMIQUE`) reste en Économie. Sinon, un conflit ou une élection à l’étranger (`CONFLIT`) va dans Monde, et quelques mots nets (`SORTIES`) mènent à Sciences, Tech, Culture ou Santé. Sources Sciences : Santé, Tech ou Environnement, par la rubrique ou par `SORTIES`.

Sources France : une cyberattaque (`CYBER`) va dans Tech, sauf si un mot fort de justice ou de politique l’accompagne. Un nom ambigu (Faure, Hollande, Horizons) demande un second indice ; une pièce, un roman ou une peluche (`OEUVRE`) en demande davantage.

Les sources spécialisées (sport, santé, culture, local) gardent leur thème. Les sources crypto cèdent leurs sujets de Bourse et d’intelligence artificielle. Un sujet prend le thème de la majorité de ses articles.

Mesure du 29/12/2026, sujets réels jugés à la main un par un :
| Thème | Bien rangés | Sur |
|---|---|---|
| Politique | 18 | 19 |
| Justice et faits divers | 19 | 20 |
| Environnement | 31 | 34 |
| Argent et Bourse | 107 | 110 |
| Crypto | 33 | 33 |

Mesure du 30/12/2026 sur 1 035 articles réels : 75 changent de thème avec les règles Économie et Sciences, tous relus un par un. Certains cas restent discutables, comme une grève dans un centre de données rangée en Tech.

Limite connue : les règles préfèrent ne pas déplacer un sujet plutôt que se tromper. Une partie des sujets de politique ou de justice reste donc dans France.

## L’essentiel et filtre anti-pub
- **L’essentiel** : au moins 2 médias, dont un qui n’appartient pas à la presse crypto ; ou organisme officiel (ANSM, HAS, Santé publique France, Météo-France, Insee, ANSSI, AMF), thème local, mot favori. Un organisme seul ne suffit pas pour une fiche de sécurité de l’ANSM non adressée aux patients (`FICHE`, `POUR_TOUS`), ni pour un message de communication (`ANIMATION`), sauf mot d’alerte dans le titre (`ALERTE`).
- **Publicité** : reconnue au dossier de l’adresse ou à la rubrique du flux (colonne `articles.pub`), puis au titre : dons, abonnements et guides de fête dans tous les médias (`PARTOUT`), sauf si le titre parle d’arnaque, de justice, de loi ou de ventes (`ACTUALITE`) ; dans le doute, l’article est gardé. Autres offres pour les seules sources tech, sciences, crypto et finance. Un sujet n’est écarté que si tous ses articles sont commerciaux.
- Mesure du 29/12/2026 : 11 publicités écartées sur 1 175 articles, aucune actualité écartée à tort ; sur 24 heures, 78 sujets dans L’essentiel sur 390.
- Mesure du 30/12/2026 : L’essentiel passe de 86 à 74 sujets sur 3 jours, de 67 à 57 sur 24 heures ; 6 annonces de plus écartées sur 1 035 articles, aucune actualité.
- Mesure du 30/12/2026 (0.8.12), avant et après sur 1 500 articles réels : 7 changent de thème, tous à raison ; les mêmes publicités sont écartées, aucune oubliée repérée ; un message officiel de plus gardé, l’annonce d’une tempête.
- **Limites** : le nombre de médias mesure la reprise d’une information, pas sa véracité. Une publicité non signalée et au titre neutre passe.

## Tris
- **Importance** : nombre de médias indépendants, bonus si une source est prioritaire ; la moitié du poids est perdue en 18 h.
- **Intérêts** : importance, ajustée par les 👍 / 👎 (thème et mots du titre) et les mots favoris.

## Protections
L’application n’a pas de mot de passe. Le serveur refuse les demandes venues d’un autre site web, les noms de domaine extérieurs, et les flux situés sur le réseau local. Chaque redirection est contrôlée de la même façon, 5 au plus.

Reste possible : un site qui changerait d’adresse entre le contrôle et la demande. Le risque est faible, car seules les sources choisies sont interrogées.

## Réseau coupé ou lent
L’interface attend une réponse 15 secondes au plus (davantage pour une lecture, l’ajout d’une source, une sauvegarde ou un import). Après une erreur, elle réessaie toutes les 15 secondes et au retour du réseau. Sans réponse aux demandes d’alertes, Briefing l’indique.

## Collecte
- Toutes les 30 secondes, le serveur lance les sources arrivées à échéance : 5 minutes en priorité haute, 30 en normale ; 4 à la fois.
- Une coupure ou une erreur du serveur distant donne lieu à 3 nouveaux essais ; un refus (403, 404) n’est pas réessayé avant l’échéance suivante.
- Flux inhabituels : un lien incomplet part de l’adresse du site, une date sans fuseau est à l’heure de l’application, « 05/12/2026 » est le 5 décembre. Sans résumé, les 500 premiers caractères de l’article en tiennent lieu.
- Un résumé est lu jusqu’à 100 000 caractères, un flux jusqu’à 1 000 articles.
- Disque plein : l’erreur va au journal, la source n’est pas mise en cause et garde son rythme.
- **En panne** : 3 collectes de suite en échec. **Muette** : aucun article récent dans le délai propre à la source.
- Un article de plus de 30 jours à son arrivée est ignoré.

## Bluesky et Mastodon
- L’adresse de la page suffit. Bluesky est lu par son accès public, sans clé ; Mastodon par le flux RSS de la page.
- Bluesky : réponses et partages écartés, ainsi que les comptes qui refusent la lecture sans connexion. Mastodon : le flux de la page est pris tel quel.
- Vœux, recrutements, rendez-vous et messages trop courts sont écartés. Une invitation (« Inscrivez-vous… ») placée à côté d’une information est seule retirée ; un mot sérieux (vigilance, tempête, épidémie, faille) fait garder le reste. Le tri est imparfait : quelques messages promotionnels passent.
- Titre : celui de l’article joint s’il y en a un, sinon la première phrase du message, coupée à 150 caractères au plus.
- Dans un sujet, l’article d’un média est préféré au message pour le titre affiché.
- Thème des comptes généralistes : les drapeaux du message indiquent France ou Monde.
- Un compte ajouté n’est jamais fiable : il ne compte pas dans la règle d’urgence.

## Regroupement des doublons
1. Même adresse, ou même identifiant dans le même flux : article déjà connu, mis à jour si le texte a changé.
2. Sinon, comparaison des mots du titre (poids 2) et du chapô (poids 1) avec les articles parus à moins de 48 h. Les mots rares comptent davantage.
3. Rattachement si la ressemblance atteint 0,26 avec un autre média, 0,45 au sein du même média, et 0,18 en moyenne avec tout l’événement.

Limite connue : deux articles sur le même fait, mais écrits avec des mots très différents, peuvent rester séparés.

## Sauvegarde, export et import
- Chaque minute, le serveur compare la dernière sauvegarde automatique au dernier moment prévu par les réglages ; un moment manqué est donc rattrapé.
- Copie complète par `VACUUM INTO`, sans arrêt, contrôlée avant d’être gardée. En cas d’échec : avertissement dans Paramètres et nouvel essai une heure plus tard.
- Les copies sont sur le disque de la machine, hors du volume Docker.
- Horloge : une date enregistrée dans le futur est ignorée (`credible`), jamais corrigée dans la base. La conservation se compte depuis le dernier article portant sa propre date, pas depuis l’horloge seule. Un briefing préparé en avance est refait le jour venu.
- Numéros : ceux des nouveaux sujets, sources et favoris sont tirés de l’heure en millisecondes, toujours plus grands que les précédents (`nouveauNumero`). Un numéro supprimé, ou perdu par une restauration, n’est jamais redonné à un autre élément. Les plus anciens, petits, restent valables.
- Source supprimée ou remplacée pendant sa collecte : la réponse est abandonnée, sans trace.
- Restauration dans l’application : la sauvegarde est copiée, mise au format actuel, puis chaque table est remplacée dans une seule transaction. L’état actuel est copié avant. Une collecte commencée avant la restauration n’écrit rien après.
- Contrôle d’une sauvegarde : `integrity_check`, tables présentes, puis même nombre de lignes que la base. Résultat gardé dans `controles.json` ; un fichier modifié depuis est recontrôlé, un par minute.
- Restauration par `restore.sh` : la sauvegarde est copiée et contrôlée à part, l’ancienne base mise dans `avant-restauration`, puis la nouvelle prend sa place d’un seul coup. Le fichier `en-cours` y reste jusque-là : tant qu’il est présent, l’ancienne base fait foi. L’application le vérifie au démarrage, avant d’ouvrir la base.
- Contrôle d’une restauration : chaque table est comparée à la sauvegarde avant de valider la transaction ; un écart annule tout.
- `journal.log`, à côté des sauvegardes et non dans la base, pour survivre à une restauration. Une ligne : date, action, `ok` ou `echec`, détail, séparés par des tabulations, puis nombre de fois et première date si elle s’est répétée dans la journée. Environ 1 000 lignes gardées. Un journal impossible à écrire ne bloque jamais l’opération.
- L’export contient réglages, sources, favoris et avis ; ni les articles, ni les déjà lus, ni les briefings passés.
- À l’import, chaque champ est vérifié et une copie `avant-import.db` est faite. Les réglages sont remplacés ; le reste est ajouté sans doublon. Une source importée n’est jamais fiable et ne peut pas viser le réseau local.

## Surveillance
- Chaque minute, les pannes en cours sont comparées aux précédentes : seuls les débuts et les fins sont notés au journal. Un redémarrage ne répète pas une panne déjà notée.
- Panne : source après 3 échecs de suite ; météo ou crues sans réponse depuis 40 minutes ; moins de 1 Go libre, jusqu’à 1,3 Go.
- Plus de 4 sources à la fois : une seule ligne.
- Un démarrage sans arrêt propre avant lui est noté « Arrêt anormal ».
- Le détail technique des erreurs internes reste dans les logs Docker.

## Contraintes
- Secrets uniquement sur le serveur, dans `.env`, jamais dans Git ni dans l’interface
- Aucun lieu écrit dans le code
- L’application fonctionne entièrement sans IA ; toute panne du moteur ramène au chapô du média
- Un flux en panne ne doit pas bloquer la collecte des autres
