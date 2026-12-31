# Changelog

## [0.8.16] - 31/12/2026

### Ajouté
- Nombres sur les boutons du menu : sujets à lire dans Briefing et dans Actualités, total des favoris. Celui des problèmes, sur Paramètres, ne change pas.
- 1 test automatique de plus, 138 au total.

## [0.8.15] - 31/12/2026

### Ajouté
- La Quadrature du Net parmi les sources de départ : page Mastodon, thème Tech, priorité normale, jamais comptée pour une info urgente.
- 4 tests automatiques de plus, 137 au total.

### Corrigé
- Une source de départ dont l’adresse a déjà été ajoutée à la main n’est plus ajoutée une deuxième fois, au démarrage comme après une restauration. Celle de l’utilisateur garde ses réglages et ses articles.

## [0.8.14] - 30/12/2026

### Corrigé
- Crues : une rivière en orange ou en rouge sans code, ou une ligne au niveau illisible, n’est plus ignorée en silence. Les autres lignes sont gardées et « Vigilance crues non vérifiée » s’affiche, avec le nom de la rivière s’il est lisible.
- Météo : une vigilance orange ou rouge en cours pour une zone inconnue n’est plus ignorée en silence. Les départements reconnus sont gardés et « Vigilance météo non vérifiée » nomme la zone.

### Ajouté
- 2 tests automatiques de plus, 133 au total.

## [0.8.13] - 30/12/2026

### Ajouté
- Licence MIT : chacun peut utiliser, modifier et partager le code de Briefing. Elle ne couvre pas les articles, flux, marques et données des médias et services consultés.

## [0.8.12] - 30/12/2026

### Corrigé
- Un message officiel n’est plus perdu parce qu’il se termine par une invitation (« Abonnez-vous aux notifications ») : seule cette phrase est retirée.
- Filtre anti-pub : des actualités comme « Test nucléaire » ou « Black Friday : les ventes reculent » ne sont plus écartées ; les offres claires (« -50 % sur votre abonnement », « Ce casque passe sous les 200 euros ») le sont.
- Thèmes : un nom ambigu (Faure, Hollande, Attal, Horizons, Renaissance) ne suffit plus pour Politique. Une cyberattaque va dans Tech, une élection à l’étranger dans Monde.
- Sources ajoutées : titres mis en forme, liens incomplets, dates en français ou sans fuseau, résumés placés ailleurs et flux Atom préfixés sont lus correctement.

### Ajouté
- 4 tests automatiques de plus, 131 au total.

## [0.8.11] - 30/12/2026

### Corrigé
- La page `/controle` suit le fuseau horaire choisi (`BRIEFING_FUSEAU`), au lieu de toujours afficher l’heure de Paris.
- Le mode d’emploi précise que les sources locales proposées avec une ville comptent pour les infos urgentes, et reprend les mots exacts de l’écran (« Vous êtes à jour »).
- L’adresse privée de la machine n’est plus dans la documentation publique.
- Tests : un échec au hasard supprimé, et plus rien d’écrit dans `donnees/`.

### Ajouté
- 2 tests automatiques de plus, 127 au total : fuseau de `/controle`, aucune adresse privée dans la documentation.

## [0.8.10] - 30/12/2026

### Corrigé
- Un favori au texte très long, ou regroupant plus de 500 articles, ne fait plus refuser tout le fichier à l’import : il est raccourci.
- `restore.sh` coupé en cours de route ne peut plus effacer la base, ni remettre plus tard une vieille base.
- `restore.sh` interrompu (Ctrl+C, connexion perdue) remet l’état d’avant et redémarre Briefing. Après une coupure de courant, le relancer suffit.

### Ajouté
- Chaque export est relu aussitôt ; s’il devait être refusé à l’import, une ligne du journal le dit.
- 4 tests automatiques de plus, 125 au total.

## [0.8.9] - 30/12/2026

### Modifié
- Dates au choix : 31 jours au plus à la fois. L’autre date s’ajuste, avec un message. Les périodes anciennes et la recherche restent accessibles.
- « Actualiser » ne calcule plus la liste deux fois : environ deux fois moins d’attente sur une longue période.

### Corrigé
- Horloge de la machine en avance, puis corrigée : la collecte, les alertes, la sauvegarde automatique et le briefing du jour reprennent aussitôt, au lieu d’attendre la date fausse.
- Une horloge en avance n’efface plus d’articles trop tôt.
- Un article ou une alerte daté du futur ne reste plus en tête pendant des jours.
- Un message démesuré d’une page Mastodon ne bloque plus l’application.

### Ajouté
- Une ligne au journal quand l’heure de la machine recule de plus de 10 minutes.
- 7 tests automatiques de plus, 121 au total.

## [0.8.8] - 30/12/2026

### Ajouté
- `sudo /opt/briefing/update.sh --precedente` revient à la version d’avant la dernière mise à jour, sans toucher aux données. Utilisable à partir de la mise à jour qui suivra celle-ci.
- 1 test automatique de plus, 114 au total.

### Modifié
- La version précédente reste sur la machine jusqu’à la mise à jour suivante.
- Une mise à jour n’est réussie que si la nouvelle version répond, avec une base lisible et une interface complète. Sinon, l’ancienne est remise.

### Corrigé
- Le contrôle de santé répondait toujours « ok », même avec une base illisible ou sans interface.

### Sécurité
- Les scripts écrivent au journal sans droits d’administrateur et refusent les liens, qui pouvaient mener à un autre fichier de la machine.

## [0.8.7] - 30/12/2026

### Corrigé
- Après une restauration, un appareil resté ouvert pouvait marquer comme lu, noter ou retirer un autre sujet ou favori que celui affiché. Un numéro n’est plus jamais redonné.
- Après la suppression d’une source, une info importante pouvait manquer dans le briefing du jour.
- Une source supprimée pendant sa collecte ne laisse plus d’articles sous une autre source, ni d’erreur au journal.
- « Annuler » après « Tout lu » fonctionne aussi sur une très longue liste.

### Ajouté
- 5 tests automatiques de plus, 113 au total.

## [0.8.6] - 30/12/2026

### Corrigé
- Une alerte orange passe au rouge même si le bilan s’alourdit plus de 6 heures après les premiers articles, jusqu’à 12 heures après l’annonce. Le rouge reste affiché 6 heures à partir de ce moment, une seule fois par sujet.
- Un sujet déjà lu peut devenir une « Info urgente ». Il ne donne toujours pas d’alerte orange.
- Une crue orange ou rouge dont le département n’a pas pu être trouvé n’est plus passée sous silence : « Vigilance crues non vérifiée » s’affiche, avec le nom de la rivière.
- Des bulletins météo illisibles ne sont plus pris pour une absence d’alerte : « Vigilance météo non vérifiée » s’affiche, et ce qui est lisible est gardé. Une vigilance sans heure de début vaut dès son envoi.
- Quand un service officiel est très lent, une ancienne réponse ne remplace plus la plus récente.
- Sur PC, les lignes « non vérifiée » sont alignées avec les sujets.

### Ajouté
- 6 tests automatiques de plus, 108 au total.

## [0.8.5] - 30/12/2026

### Ajouté
- Tirer la liste vers le bas l’actualise, sur téléphone et tablette. Une flèche suit le doigt.
- Après une actualisation demandée, un message donne le résultat : nombre de nouveaux sujets, « Rien de nouveau » ou « Serveur injoignable ».
- L’heure de la dernière actualisation est affichée en haut de chaque liste.
- 3 tests automatiques de plus, 102 au total.

### Modifié
- L’icône « Actualiser » tourne pendant le chargement.
- « Grosses actualités » devient deux réglages : « Infos urgentes » (rouge) et « Actualités importantes » (orange). Si l’ancien réglage était coupé, les deux le restent.

## [0.8.4] - 30/12/2026

### Modifié
- Nouvelle règle « Info urgente ». Un mot grave ne suffit plus : l’événement doit être grave, venir d’arriver et être sérieux (victimes, danger ou forte ampleur). Un événement grave d’ampleur inconnue s’affiche en orange.
- Les 3 médias peuvent publier en 3 heures au lieu de 30 minutes. Un événement annoncé depuis plus de 12 heures ne déclenche plus d’alerte tardive.
- 4 événements surveillés de plus : tempête, glissement de terrain, mouvement de foule, pandémie. Une liste de mots personnalisée n’est pas modifiée.

### Corrigé
- Après avoir lu des sujets, « Afficher la suite » pouvait annoncer « Vous êtes à jour » alors que des sujets restaient à lire, et le compteur était faux. Même défaut dans « Déjà lus ».
- « Tout lu » marquait aussi des sujets reçus après l’affichage de la liste, donc jamais vus.
- Un appareil resté ouvert effaçait les mots-clés, villes ou thèmes changés sur un autre. Seul le changement est envoyé, et les réglages sont relus au retour dans l’application puis chaque minute.
- Plusieurs réglages changés très vite sur un réseau lent : aucun n’est perdu.
- Un sujet d’hier disparaissait de « Hier » dès qu’un média en reparlait aujourd’hui.
- Un thème masqué ou un mot exclu empêchait une « Info urgente » de s’afficher. Les actualités importantes, en orange, respectent toujours ces choix.
- Après une restauration, « Météo injoignable » et « Crues injoignables » s’affichaient à tort. Les vigilances sont maintenant redemandées aussitôt.
- Une actualité masquée revenait après 3 heures quand aucune ville n’était choisie.
- Une connexion coupée ou une adresse mal écrite ne laisse plus de fausse erreur au journal.
- Un appui sur « retour » pouvait rester sans effet sur PC, après une recherche. Texte « de aujourd’hui » corrigé dans les vigilances.

### Ajouté
- 10 tests automatiques de plus, 99 au total, et 93 événements inventés pour contrôler la règle d’alerte.

## [0.8.3] - 30/12/2026

### Modifié
- « L’essentiel » ne garde plus les fiches techniques de l’ANSM destinées aux laboratoires et aux soignants, ni les messages de communication des organismes officiels. Ils restent dans « Tout voir ». Une alerte ou un rappel adressé aux patients y reste.
- Les sujets des sources Économie et Sciences vont dans Monde, Politique, Tech, Santé, Culture, Sciences ou Environnement quand leur titre ou leur rubrique le dit clairement.
- Le filtre anti-pub écarte aussi, dans tous les médias, les appels aux dons, les offres d’abonnement et les guides d’achat de fête.
- Sujets lus plus lisibles, noms des onglets un peu plus grands sur téléphone.
- « Lire ici » propose « Réessayer » quand le site ne répond pas. Un refus du site ou un article payant ne le propose pas.
- « Vous êtes à jour » remplace « Tu es à jour ».

### Ajouté
- 3 tests automatiques de plus, 89 au total.

### Corrigé
- Le bouton « retour » du téléphone quittait l’application pendant une recherche ; il ferme maintenant la recherche.
- « Exercice attentat : de faux morts » déclenchait une « Info urgente ». Une attaque survenue pendant un exercice reste signalée.

## [0.8.2] - 30/12/2026

### Corrigé
- Des alertes graves étaient manquées quand le titre citait un cinéma, un match, la Bourse, une série ou des survivants : « Attentat pendant un match » ne donnait rien. Ces mots ne bloquent plus un titre qui annonce une attaque ou des morts. Les procès, commémorations, films et « explosion des prix » restent écartés.
- « Le président condamne l’attentat » était pris pour un jugement, et « fusillade lors d’un anniversaire » pour une commémoration.
- Une dépêche recopiée mot pour mot ne compte plus que pour un média dans « 5 médias », dans le tri par importance, « L’essentiel » et « Mis à jour ». Tous les articles restent visibles dans le sujet.

### Ajouté
- 1 test automatique de plus, 86 au total, et 15 titres de plus pour les alertes.

## [0.8.1] - 30/12/2026

### Ajouté
- Pendant la lecture d’un article, sur téléphone et tablette, l’alerte la plus grave reste affichée sur une ligne.
- Briefing signale quand la météo ou les crues n’ont pas pu être vérifiées, au lieu de laisser croire que tout va bien.
- « Actualité importante », en orange : un sujet repris par 6 médias fiables en une heure, même sans mot grave.
- 11 tests automatiques de plus, 85 au total.

### Modifié
- « Info urgente » reconnaît davantage d’événements (tirs, effondrement, avion ou train accidenté, incendie meurtrier, mort du président, etc.) et écarte les sens figurés, comme « explosion des prix ». Une liste de mots graves modifiée à la main est conservée telle quelle.
- Alerte de crue : 3 cours d’eau nommés, puis le nombre des autres.

### Corrigé
- Une alerte masquée cachait aussi toutes les suivantes du même type et du même niveau, même des mois plus tard.
- Ouverte sans réseau, l’application restait sans alertes ni réglages après « Réessayer ». Elle se rétablit maintenant seule.
- Un serveur muet laissait l’écran sur « Chargement… » sans fin.
- Une mise à jour coupée était ensuite annoncée « déjà à jour » alors que l’ancienne version tournait. Elle reprend au lancement suivant.
- Un cours d’eau reçu sans département n’était plus jamais recherché. Un bulletin sans heure de fin était ignoré, et un changement de format de Vigicrues passait pour « aucune crue ».
- Disque plein : le message le dit, et les sources ne sont plus mises en cause.

### Sécurité
- Un flux piégé pouvait bloquer l’application ; le nettoyage des textes est maintenant immédiat, et « Lire ici » s’arrête après 10 secondes.
- Une redirection vers le réseau local est refusée, pour les flux comme pour les articles.

## [0.8.0] - 30/12/2026

### Ajouté
- Recherche dans Actualités, Favoris et Déjà lus (loupe en haut), sans tenir compte des accents. Dans Actualités, elle couvre tous les articles conservés, même lus, masqués ou écartés.
- Bouton « Tout lu » en haut de Briefing et d’Actualités. Il demande confirmation et s’annule pendant quelques secondes.
- Source Brief IA, dans Tech.
- 2 tests automatiques de plus, 74 au total.
- Documentation : README et mode d’emploi, avec des images aux données inventées (`npm run captures`).

### Modifié
- Briefing : un sujet lu quitte la liste ; « Voir les sujets lus », en bas, les retrouve. Le nombre de sujets restant à lire est affiché.
- « Tout marquer comme lu » n’est plus dans le panneau Période et tri, remplacé par « Tout lu ».
- CLAUDE.md, PLAN.md et docs/ remis en accord avec l’application.

### Corrigé
- « Annuler », après un « tout marquer comme lu », rechargeait la mauvaise liste si l’on avait changé d’onglet ou de vue.
- « Tout marquer comme lu » pouvait marquer un sujet publié après l’affichage de la liste.

## [0.7.0] - 29/12/2026

### Ajouté
- Actualités : vue « L’essentiel », affichée par défaut. Elle garde les sujets repris par au moins 2 médias, les organismes officiels, les actualités locales et les mots favoris. « Tout voir » montre le reste.
- Filtre anti-pub : bons plans, articles sponsorisés, guides d’achat et tests de produits sont écartés. Il se coupe dans Paramètres → Filtre anti-pub ; ce qu’il écarte reste consultable en bas de « Tout voir ».
- Repère sur chaque sujet : « Officiel », « 5 médias » ou « Une seule source ».
- Cinq thèmes : Politique, Justice et faits divers, Environnement, Argent et Bourse, Crypto. Les articles déjà reçus y sont rangés aussitôt.
- Cinq sources : BFM Bourse, Le Monde Argent, AMF, Cryptoast, Coin Academy.
- 7 tests automatiques de plus, 72 au total.

### Modifié
- Thème d’un article : la rubrique du média, puis les mots du titre et du résumé si elle est trop vague. Un sujet clairement étranger classé en France passe dans Monde.
- Un nouveau thème se place après celui dont il est issu, et reste masqué si celui-ci l’était.
- Briefing : un seul sujet de justice et un seul de crypto, sauf s’il est repris par 4 médias ; aucune publicité ; pas de sujet crypto cité par la seule presse crypto.

### Corrigé
- Sur téléphone, un titre contenant une très longue suite de caractères n’élargit plus la page.

## [0.6.3] - 29/12/2026

### Ajouté
- Paramètres → Journal : état général (« Tout fonctionne » ou problèmes en cours), historique avec filtres Tout, Erreurs, Sources, Système, Sauvegardes, et téléchargement.
- Au journal : sources en panne et rétablies avec la durée, météo ou crues injoignables, disque presque plein, démarrages, arrêts anormaux et erreurs internes.
- Repère rouge sur l’onglet Paramètres tant qu’un problème est en cours.
- Une erreur répétée tient sur une ligne avec un compteur ; une coupure d’Internet fait une seule ligne pour toutes les sources.
- Raisons des pannes en français simple.
- 6 tests automatiques de plus, 65 au total.

### Modifié
- Vigilances : « demain, toute la journée » au lieu de « demain, de 0 h à minuit », « jusqu’à demain soir minuit ».
- Le journal quitte la page Sauvegarde.

### Corrigé
- Les crues affichent la durée du bulletin de Météo-France ; aucune heure n’était indiquée.

## [0.6.2] - 29/12/2026

### Ajouté
- Fenêtre de résultat au centre de l’écran, « réussie » ou « échec » avec la raison, pour les sauvegardes, restaurations, vérifications, imports et suppressions.
- Contrôle après chaque sauvegarde : fichier lisible, même nombre de lignes que l’application dans chaque table.
- Contrôle après chaque restauration : contenu comparé à la sauvegarde ; au moindre écart, l’état d’avant est conservé.
- État « Vérifiée », « Abîmée » ou « À vérifier » sur chaque sauvegarde, et bouton « Vérifier ». Une copie abîmée ne peut pas être restaurée.
- Journal dans Paramètres → Sauvegarde, à télécharger, tenu aussi par `update.sh` et `restore.sh`.
- 3 tests automatiques de plus, 59 au total.

### Corrigé
- Le résultat d’une restauration s’affichait en haut de la page, hors de l’écran.
- `update.sh` contrôle le contenu de sa sauvegarde, et plus seulement sa présence.

## [0.6.1] - 29/12/2026

### Ajouté
- Sauvegarde automatique réglable : active ou non, chaque jour ou chaque semaine, heure, nombre gardé.
- Liste des sauvegardes avec date, origine, taille et dossier ; chacune se restaure, se télécharge ou se supprime.
- Restauration depuis l’application, sans l’arrêter, avec un bouton « Annuler ».
- 3 tests automatiques de plus, 56 au total.

### Modifié
- Paramètres refaits : une liste courte avec des icônes, une page par réglage ; sur PC, liste et réglage côte à côte.
- « Lieu » devient « Ma ville » ; l’ajout d’une source passe en haut de la page Sources.
- Une sauvegarde manuelle ne remplace plus celle du jour et reste jusqu’à sa suppression.

## [0.6.0] - 29/12/2026

### Ajouté
- Étape 6 : sauvegarde automatique chaque nuit dans `/opt/briefing/sauvegardes`, 7 gardées, rattrapée au redémarrage si la machine était éteinte.
- Paramètres → Sauvegarde : date de la dernière sauvegarde, avertissement en cas de problème, « Sauvegarder maintenant ».
- Export des réglages, sources, favoris et 👍 / 👎 dans un fichier ; import avec aperçu, confirmation et sauvegarde préalable.
- `restore.sh` : retour complet à une sauvegarde, état actuel copié avant et remis en cas d’échec.
- 5 tests automatiques de plus, 53 au total.

### Modifié
- Paramètres rangés en 4 groupes : Contenu, Briefing et alertes, Affichage, Mes données.
- « Données » devient « Conservation ».

## [0.5.0] - 29/12/2026

### Ajouté
- Étape 5 : les pages publiques Bluesky et Mastodon se suivent comme les autres sources, sans compte ni mot de passe.
- 8 comptes de départ sur Bluesky : AFP, AFP Factuel, Mediapart, Météo-France, Santé publique France, CNRS, Insee, ANSSI.
- Paramètres → Sources : coller l’adresse d’une page Bluesky ou Mastodon pour l’ajouter.
- « Bluesky » ou « Mastodon » affiché à côté du nom.
- 6 tests automatiques de plus, 48 au total.

### Modifié
- Règle d’urgence : une source ajoutée ne compte jamais, même si elle porte le nom d’un média fiable.

## [0.4.1] - 29/12/2026

### Corrigé
- Écran vide au retour sur l’onglet Briefing depuis un autre onglet.

### Ajouté
- Écran de secours avec un bouton « Recharger » si l’affichage échoue.

## [0.4.0] - 29/12/2026

### Ajouté
- Étape 4 : bandeau orange ou rouge en haut de tous les écrans pour la vigilance météo, les crues et les grosses actualités.
- Vigilance jaune : une ligne discrète dans le briefing.
- Une alerte masquée revient seulement si elle s’aggrave, ou lors d’un nouvel épisode.
- Rubrique « Alertes » dans Paramètres : chaque type s’active ou se coupe, liste des mots graves, alerte de test.
- 42 tests automatiques.

## [0.3.1] - 29/12/2026

### Ajouté
- Numéro de version dans Paramètres et à la fin de `install.sh` et `update.sh`.

## [0.3.0] - 29/12/2026

Étapes 0 à 3.

### Ajouté
- Étape 3 : « Mon briefing », écran d’accueil avec 10 sujets au maximum, équilibrés entre affaires et thèmes, puis « Tu es à jour ».
- Heure de préparation en semaine et le week-end ; une info importante arrivée ensuite s’ajoute, signalée « Nouveau ».
- « Pourquoi je vois ça » sur chaque sujet, « Il y a un an » après le briefing, archives des briefings.
- Mode lecture : « Lire ici » affiche le texte des articles en accès libre.
- Étape 2 : application pour téléphone, tablette et PC, en clair ou sombre. Actualités, favoris, déjà lus, paramètres.
- Gestes : glisser à droite pour « lu », à gauche pour « favori », avec annulation. Raccourcis clavier sur PC.
- Thèmes, périodes, tri par importance, date ou intérêts, 👍 / 👎, mots-clés favoris et exclus.
- Retour d’un sujet lu avec la mention « Mis à jour ».
- Choix de la ville et sources locales proposées (« ici » et France 3) ; ajout, test, pause et suppression de sources.
- Documentation de départ (étape 0) : `CLAUDE.md`, `CHANGELOG.md` et dossier `docs/`.
- Étape 1 : collecte de 20 flux, base SQLite, nettoyage des textes, regroupement des doublons, état des sources, conservation de 90 jours.
- Page de contrôle provisoire, accessible depuis le PC seulement.
- Installation Docker dans `/opt/briefing` : `install.sh`, `update.sh`, choix d’un port libre, sauvegarde avant mise à jour, retour arrière, nettoyage limité à Briefing.
- 35 tests automatiques et commande `npm run verifier`.

### Modifié
- Interface prévue aussi pour le PC.
- Installation Docker avancée avant l’étape 2, faite le 29/12/2026 sur le port 8787.
- Sources : Challenges remplace Les Échos ; ajout de franceinfo culture.
- `docs/sources.md` : adresses des flux testées, particularités, priorités proposées.
- `docs/exploitation.md` : rappel des ports déjà utilisés par les autres applications Docker.

### Corrigé
- `update.sh` : la sauvegarde échouait et arrêtait la mise à jour, sans rien modifier.
