# Décisions

Une ligne par choix, la plus récente en bas. Une décision annulée reste dans le tableau, avec un renvoi vers celle qui la remplace.

Les décisions du 29/12/2026 viennent de `PLAN.md`, version 6 ; c’est la date de cette version. « — » : raison non précisée dans le plan.

| Date | Choix | Raison |
|---|---|---|
| 29/12/2026 | Nom : Briefing | — |
| 29/12/2026 | Passage en « lu » manuel, automatique en option | — |
| 29/12/2026 | « Déjà lus » conservés 90 jours | — |
| 29/12/2026 | « Il y a un an » : monde et France | — |
| 29/12/2026 | Ville et département réglables dans les paramètres | Aucun lieu écrit dans le code |
| 29/12/2026 | Pas de notifications sur le téléphone en version 1 | Reportées à la version 2 |
| 29/12/2026 | Installation dans Docker, accès par adresse IP locale et port, Tailscale inchangé | Même fonctionnement que les autres applis |
| 29/12/2026 | Pas d’adresse `.ts.net` ni de HTTPS, donc pas de mode hors ligne | Le mode hors ligne exigerait le HTTPS |
| 29/12/2026 | Heure du briefing réglable, 5 h par défaut | — |
| 29/12/2026 | Liste de médias de départ, ajustée à l’usage | Retirer les sources jamais lues ou mal notées, après validation |
| 29/12/2026 | Pas d’IA locale | Ressources insuffisantes |
| 29/12/2026 | Aucun moteur IA par défaut | Coût de 0 € |
| 29/12/2026 | X exclu | Payant |
| 29/12/2026 | Challenges remplace Les Échos | Flux des Échos refusé (403, 503) |
| 29/12/2026 | Ajout de franceinfo culture | Aucun média pour le thème culture |
| 29/12/2026 | TypeScript exécuté directement par Node 24, sans compilation | Moins d’outils et d’étapes |
| 29/12/2026 | SQLite intégré à Node (`node:sqlite`) | Aucun module à compiler, image Docker plus légère |
| 29/12/2026 | Deux dépendances seulement : `fast-xml-parser` et `entities` | Limiter la maintenance |
| 29/12/2026 | Doublons par mots communs pondérés, seuils 0,26 / 0,45 / 0,18 | Fonctionne sans IA ; seuils réglés sur 601 vrais articles |
| 29/12/2026 | Seuil plus strict au sein d’un même média | Les programmes TV de L’Équipe et les fiches de la HAS se regroupaient à tort |
| 29/12/2026 | Deux flux d’un même média comptent pour une seule source | Ne pas fausser l’importance ni l’urgence |
| 29/12/2026 | Articles de plus de 30 jours ignorés à l’arrivée | La HAS mêle des fiches anciennes aux récentes |
| 29/12/2026 | Page de contrôle limitée au PC (`127.0.0.1`) | Provisoire, remplacée par l’interface à l’étape 2 |
| 29/12/2026 | Test de 24 h et installation Docker avancés avant l’étape 2, sur la machine Docker | Le PC ne reste pas allumé |
| 29/12/2026 | Installation dans `/opt/briefing`, par `install.sh` et `update.sh` | Demande de l’utilisateur |
| 29/12/2026 | Mise à jour précédée d’une sauvegarde, retour automatique à l’ancienne version en cas d’échec | Ne pas perdre les données ni le service |
| 29/12/2026 | Nettoyage après chaque intervention, limité à ce que Briefing a créé | Regagner de l’espace sans toucher aux autres applications |
| 29/12/2026 | Interface adaptée aussi au PC | Tests et usage sur PC |
| 29/12/2026 | 👍 / 👎 et mots-clés réalisés à l’étape 2 | Étape non précisée dans le plan |
| 29/12/2026 | Un sujet lu revient si 2 nouveaux médias en parlent, réglable | Signe simple d’une vraie évolution, sans IA |
| 29/12/2026 | Période par défaut : dernières 24 heures | « Aujourd’hui » serait vide tôt le matin |
| 29/12/2026 | Villes : annuaire officiel geo.api.gouv.fr | Gratuit, sans clé ; seul le nom cherché est envoyé |
| 29/12/2026 | Sources locales : « ici » et France 3 | Un flux par département ou par région, vérifiés pour la métropole |
| 29/12/2026 | Thème lu dans l’adresse de l’article pour les médias généralistes | Plus juste que le thème du flux |
| 29/12/2026 | Trois présentations : téléphone, tablette, PC ; thèmes clair et sombre | Demande de l’utilisateur |
| 29/12/2026 | React sans autre bibliothèque d’interface | Application légère |
| 29/12/2026 | « Il y a un an » : archives quotidiennes de franceinfo | En français et lisibles ; Wikipédia en français n’a qu’environ un fait par jour |
| 29/12/2026 | Mode lecture réalisé à l’étape 3, texte seul | Lire sans passer par les sites, sans publicité |
| 29/12/2026 | Aucun contournement des refus et des articles payants | Règle du plan |
| 29/12/2026 | Briefing : 2 sujets par grande affaire, 30 % par thème | Un gros événement ne doit pas tout occuper ; seuils réglés sur les sujets du jour |
| 29/12/2026 | Ajout « Nouveau » à partir de 4 médias, 3 par jour | N’interrompre que pour l’important |
| 29/12/2026 | `@mozilla/readability` et `linkedom` | Extraire le texte des articles |
| 29/12/2026 | Version `0.étape.correction`, écrite dans `package.json` seulement ; 1.0.0 quand toutes les étapes seront faites | Savoir quelle version tourne sur la machine |
| 29/12/2026 | Vigilance météo par MeteoAlarm, service européen qui relaie Météo-France | Gratuit et sans clé ; l’accès direct demande une clé et les fichiers publics étaient injoignables lors des essais |
| 29/12/2026 | Crues par Vigicrues, complété par la vigilance de Météo-France | Service officiel, avec le nom des cours d’eau |
| 29/12/2026 | Règle d’urgence : 3 médias fiables en 30 minutes et un mot grave | Sans mot grave, 2 bandeaux inutiles en 24 heures lors de la mesure |
| 29/12/2026 | Bandeau pour l’orange et le rouge, simple ligne pour le jaune | Le jaune est fréquent et ne demande pas d’agir |
| 29/12/2026 | 8 comptes Bluesky de départ, aucun compte Mastodon | Comptes officiels ou de presse, publics |
| 29/12/2026 | Lecture par l’accès public de Bluesky et le RSS de Mastodon | Ni compte, ni clé, ni mot de passe |
| 29/12/2026 | Seuls AFP et Mediapart comptent dans la règle d’urgence ; jamais un compte ajouté | Éviter les fausses alertes |
| 29/12/2026 | Un message ne donne pas son titre à un sujet si un média en parle | Titres de presse plus lisibles |
| 29/12/2026 | Étiquette « Idée reçue » conservée dans le titre | Sans elle, l’Insee semblerait affirmer l’idée qu’il corrige |
| 29/12/2026 | X, Facebook, Instagram et tendances Bluesky écartés | Accès fermé ou payant ; tendances centrées sur les États-Unis |
| 29/12/2026 | Sauvegarde chaque nuit, 7 gardées, dans `/opt/briefing/sauvegardes` | Survivre à la perte du volume sans remplir le disque |
| 29/12/2026 | Pas d’envoi vers un cloud ou une autre machine | Demanderait un compte et un mot de passe ; l’export couvre ce besoin |
| 29/12/2026 | Restauration complète par `restore.sh`, pas depuis l’application | L’application doit être arrêtée ; évite une fausse manœuvre au pouce |
| 29/12/2026 | Un import remplace les réglages et complète le reste | Rien n’est perdu parmi les favoris et sources déjà présents |
| 29/12/2026 | Paramètres en 4 groupes, Sauvegarde dans sa propre rubrique | Demande de l’utilisateur : des paramètres bien rangés |
| 29/12/2026 | Restauration aussi depuis l’application ; `restore.sh` reste en secours | Demande de l’utilisateur ; remplace la décision précédente |
| 29/12/2026 | Heure, fréquence et nombre de sauvegardes réglables | Demande de l’utilisateur |
| 29/12/2026 | Paramètres : une liste et une page par réglage, au lieu de volets | Plus simple au pouce ; demande de l’utilisateur |
| 29/12/2026 | Résultat de chaque sauvegarde et restauration dans une fenêtre à fermer | Demande de l’utilisateur ; l’ancien message passait inaperçu |
| 29/12/2026 | Journal dans un fichier à côté des sauvegardes, pas dans la base | Une restauration l’effacerait |
| 29/12/2026 | Restauration comparée à la sauvegarde avant d’être validée | Un écart ne laisse jamais l’application à moitié restaurée |
| 29/12/2026 | Un seul journal, dans sa propre page : sauvegardes, sources et système | Demande de l’utilisateur |
| 29/12/2026 | Noter le début et la fin d’une panne, pas chaque raté | Un journal rempli de ratés isolés serait illisible |
| 29/12/2026 | Heures des crues reprises du bulletin de Météo-France | Vigicrues ne donne pas de durée dans son flux |
| 29/12/2026 | « L’essentiel » affiché par défaut, « Tout voir » à un toucher | Demande de l’utilisateur : pas de sujets sans intérêt ; rien n’est caché définitivement |
| 29/12/2026 | Sujet crypto retenu seulement si un média d’un autre domaine en parle | Cette presse se recopie et vit de partenariats |
| 29/12/2026 | Publicités jugées au titre pour les seules sources spécialisées | Ailleurs, prix et soldes sont de vraies actualités |
| 29/12/2026 | Cinq nouveaux thèmes, placés après celui dont ils sont issus | Garde l’ordre et les masquages choisis |
| 29/12/2026 | Thème par la rubrique puis par les mots ; dans le doute, rien ne bouge | Un sujet mal rangé gêne plus qu’un sujet resté dans France |
| 29/12/2026 | Un repère « Une seule source », sans note de fiabilité | L’application ne vérifie pas les faits |
| 29/12/2026 | README et mode d’emploi séparés de la documentation technique | Demande de l’utilisateur ; un document pour s’en servir, un autre pour s’y retrouver |
| 29/12/2026 | Images de la documentation faites par un outil, avec des données inventées | Dépôt public ; refaites à l’identique à chaque version |
| 30/12/2026 | Un sujet lu quitte le briefing, avec un lien pour le retrouver | Même comportement que dans Actualités ; l’ancien, grisé, déroutait |
| 30/12/2026 | « Tout lu » demande confirmation et ne marque que la vue affichée | Bouton en haut, facile à toucher par erreur |
| 30/12/2026 | La recherche ignore thèmes masqués, mots exclus et filtre anti-pub | Une recherche est volontaire : rien ne doit manquer sans explication |
| 30/12/2026 | Recherche sans index | Assez rapide, et rien à ajouter à la base ni aux sauvegardes |
| 30/12/2026 | Brief IA en priorité normale, non fiable | Beaucoup d’articles, petit média, contenus partenaires |
| 29/12/2026 | Titres réels de la mesure gardés hors du dépôt | Dépôt public ; les tests utilisent des titres inventés |
| 30/12/2026 | Une alerte masquée ne l’est que pour l’épisode en cours | Une nouvelle tempête doit toujours s’afficher |
| 30/12/2026 | Urgence : mots graves élargis, sens figurés écartés, conflits déjà en cours ignorés | 11 grands événements inventés sur 15 étaient manqués |
| 30/12/2026 | Sujet repris par 6 médias en une heure affiché en orange, sans mot grave | Aucune liste de mots ne peut tout prévoir |
| 30/12/2026 | Annoncer les vigilances non vérifiées dans Briefing | L’absence de bandeau pouvait passer pour « tout va bien » |
| 30/12/2026 | Extraction du texte dans un fil séparé, arrêté après 10 secondes | La bibliothèque utilisée peut être bloquée par une page piégée |
| 30/12/2026 | Mise à jour coupée reprise depuis sa version de départ | Git se croyait à jour alors que rien n’avait redémarré |
| 30/12/2026 | Un titre qui annonce une attaque ou des morts n’est écarté que pour un procès, une commémoration, une œuvre ou une image évidente | Manquer un attentat est plus grave qu’une fausse alerte |
| 30/12/2026 | Une dépêche recopiée mot pour mot compte pour un seul média partout | Même règle que pour les alertes ; une dépêche retouchée reste comptée |
| 30/12/2026 | Un organisme officiel n’entre seul dans L’essentiel que s’il informe le public | Fiches de laboratoire et messages d’animation y prenaient la place des nouvelles |
| 30/12/2026 | Un sujet d’Économie ou de Sciences ne change de thème que sur un mot net du titre ou une rubrique précise | Dans le doute, mieux vaut ne rien déplacer |
| 30/12/2026 | Dons, abonnements et guides de fête écartés dans tous les médias | Un média qui parle de lui-même ou conseille un achat ne donne pas une nouvelle |
| 30/12/2026 | « Réessayer » seulement après une panne, jamais après un refus | Un refus du site est respecté |
| 30/12/2026 | Thème masqué ou mot exclu : l’info urgente s’affiche quand même, pas l’actualité importante | Un choix de lecture ne doit pas cacher un danger |
| 30/12/2026 | Un changement de liste est envoyé seul, jamais la liste entière | Un appareil resté ouvert effaçait les choix faits ailleurs |
| 30/12/2026 | Un sujet appartient à tous les jours où un média en a parlé | Une grande nouvelle d’hier disparaissait de « Hier » |
| 30/12/2026 | « Tout lu » suit l’heure de réception du serveur, pas l’heure de publication ni celle du téléphone | Un article arrive souvent après sa publication |
| 30/12/2026 | Info urgente : grave, récent et sérieux, au lieu d’un mot grave | L’ancienne règle manquait 18 événements graves inventés sur 46 et en signalait 19 ordinaires sur 47 |
| 30/12/2026 | 3 médias en 3 heures au lieu de 30 minutes, et rien plus de 12 heures après la première annonce | Mesuré sur de vrais articles : une alerte manquée, deux arrivées un à deux jours trop tard |
| 30/12/2026 | Actualiser relit le serveur, sans lancer de collecte | Les sources ont leur propre rythme ; les solliciter à chaque geste risquerait des refus |
| 30/12/2026 | « Nouveaux sujets » : comparés à la même liste telle qu’elle était à l’affichage précédent | Compter les cartes apparues serait faux : un sujet lu en fait monter un ancien |
| 30/12/2026 | Le rouge compte ses 6 heures depuis que la gravité est connue, et non depuis l’annonce | Un bilan alourdi 7 heures après ne donnait aucune alerte |
| 30/12/2026 | Un sujet déjà lu peut passer au rouge, pas à l’orange | Lire les premiers articles ne doit pas cacher un bilan grave ; « masquer » reste possible |
| 30/12/2026 | Une crue non située est annoncée « non vérifiée » avec le nom de la rivière, même si elle est peut-être loin | Le silence laissait croire qu’il n’y avait aucune crue |
| 30/12/2026 | Seules les alertes en cours comptent comme illisibles, et un nom de département isolé inconnu n’est pas une panne | De vraies levées arrivent sans zone ; un avertissement permanent ne serait plus lu. Le second point est remplacé par la décision « Une zone inconnue en orange ou en rouge » (0.8.14) |
| 30/12/2026 | Numéros tirés de l’heure plutôt que l’option `AUTOINCREMENT` de SQLite | Aucune table à reconstruire, et le compte ne revient pas en arrière après une restauration |
| 30/12/2026 | Le contrôle de santé ignore Internet et les médias | Leur panne ne doit pas annuler une mise à jour réussie |
| 30/12/2026 | Une seule version précédente gardée, retour par commande sans restaurer la base | Peu d’espace disque, et rien de ce qui a été reçu depuis n’est perdu |
| 30/12/2026 | Les scripts écrivent au journal avec les droits de l’application (`setpriv`), sans suivre de lien | L’application peut modifier ce dossier : un lien piégé aurait mené à un fichier de la machine |
| 30/12/2026 | Les dates futures sont ignorées, pas corrigées | Avec une horloge en retard au démarrage, ce sont les bonnes dates qui paraissent futures |
| 30/12/2026 | Période de 31 jours au plus | Une liste de 365 jours bloquait l’application 15 secondes ; 31 jours demandent environ 2 secondes pour 365 000 articles sur le PC de développement |
| 30/12/2026 | Messages Mastodon et Bluesky coupés à 5 000 caractères | Un message de 60 000 caractères bloquait l’application 5,7 secondes ; les vrais sont bien plus courts |
| 30/12/2026 | À l’import, un texte trop long est raccourci, un champ incorrect fait refuser le fichier | Un seul favori ne doit pas bloquer tous les autres ; un fichier piégé ne doit rien modifier |
| 30/12/2026 | Après une coupure, un repère dit quelle base est la bonne | Deviner d’après les fichiers présents pouvait effacer la base ou remettre une vieille |
| 30/12/2026 | `npm test` donne à chaque fichier de tests un dossier temporaire | Les tests ajoutaient de fausses lignes au journal de `donnees/` |
| 30/12/2026 | L’adresse privée reste dans l’historique Git | Inutilisable depuis Internet ; réécrire l’historique gênerait `update.sh` |
| 30/12/2026 | Filtre anti-pub : dans le doute, l’article est gardé | Une publicité de trop gêne moins qu’une actualité perdue |
| 30/12/2026 | Un nom politique ambigu demande un second indice | Faure, Hollande ou Horizons désignent aussi des lieux et des choses |
| 30/12/2026 | Une date en chiffres se lit jour d’abord | L’application est française ; l’ordre américain ne sert que si l’autre est impossible |
| 30/12/2026 | Licence MIT pour le code de Briefing | Courte, connue, compatible avec les dépendances ; elle ne couvre pas les contenus des médias et services consultés |
| 30/12/2026 | Une zone inconnue en orange ou en rouge, en cours, est annoncée « non vérifiée » avec son nom (0.8.14) | Remplace « un nom de département isolé inconnu n’est pas une panne » du 30/12/2026 : une vraie alerte pouvait être perdue en silence. Rien pour le jaune, une levée ou un bulletin terminé, pour éviter un avertissement permanent |
| 30/12/2026 | Une ligne de crue illisible est annoncée avec le nom de la rivière, sans rejeter les autres (0.8.14) | Une rivière en rouge disparaissait dès qu’une autre ligne était lisible |
| 31/12/2026 | La Quadrature du Net parmi les sources de départ, thème Tech, normale et non fiable (0.8.15) | Demande de l’utilisateur ; association qui défend ses positions, premier compte Mastodon de départ |
| 31/12/2026 | Une source de départ est reconnue aussi à son adresse, et celle de l’utilisateur est gardée telle quelle (0.8.15) | Déjà ajoutée à la main, elle serait arrivée en double ; ses réglages et ses articles lui appartiennent |
| 31/12/2026 | Nombres sur Briefing, Actualités et Favoris, pas sur Déjà lus (0.8.16) | Choix de l’utilisateur ; le total des lus ne fait que grandir. Le rouge reste réservé aux problèmes |
| 31/12/2026 | Le nombre d’Actualités suit les filtres choisis, et se calcule moins souvent sur les longues périodes (0.8.16) | Il doit être celui de la liste ; compter 31 jours chaque minute ralentirait l’application |
