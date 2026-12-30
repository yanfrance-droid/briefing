# Sources

Flux testés le 29/12/2026 depuis le PC de développement : les 25 flux ci-dessous fonctionnent ; Brief IA testé le 30/12/2026. La liste, relue à chaque démarrage, est dans `serveur/src/sources-depart.ts`.

La fiabilité sert à la règle d’urgence et reste ajustable.
- Priorité haute : collecte toutes les 5 minutes ; normale : toutes les 30 minutes.
- Fiabilité « Oui » : la source compte dans la règle d’urgence (3 sources en 3 heures).

## Médias de départ
| Nom | Adresse du flux | Thème | Priorité | Fiabilité |
|---|---|---|---|---|
| franceinfo | https://www.franceinfo.fr/titres.rss | France et général | Haute | Oui |
| Le Monde (en continu) | https://www.lemonde.fr/rss/en_continu.xml | France et général | Haute | Oui |
| Le Figaro (flash) | https://www.lefigaro.fr/rss/figaro_flash-actu.xml | France et général | Haute | Oui |
| Libération | https://www.liberation.fr/arc/outboundfeeds/rss-all/?outputType=xml | France et général | Normale | Oui |
| France 24 | https://www.france24.com/fr/rss | Monde | Haute | Oui |
| RFI | https://www.rfi.fr/fr/rss | Monde | Haute | Oui |
| Courrier international | https://www.courrierinternational.com/feed/all/rss.xml | Monde | Normale | Non |
| La Tribune | https://www.latribune.fr/rss/homepage | Économie | Normale | Oui |
| Challenges | https://www.challenges.fr/rss.xml | Économie | Normale | Non |
| Next | https://next.ink/feed/free | Tech | Normale | Non |
| Numerama | https://www.numerama.com/feed/ | Tech | Normale | Non |
| Brief IA | https://www.briefia.fr/rss.xml | Tech | Normale | Non |
| ANSM (actualités) | https://ansm.sante.fr/rss/actualites | Santé | Normale | Oui |
| ANSM (sécurité) | https://ansm.sante.fr/rss/informations_securite | Matériel médical | Normale | Oui |
| HAS (recommandations) | https://www.has-sante.fr/feed/Rss2.jsp?id=p_3081452 | Santé | Normale | Oui |
| HAS (dispositifs médicaux) | https://www.has-sante.fr/feed/Rss2.jsp?id=p_3081446 | Matériel médical | Normale | Oui |
| TICpharma | https://www.ticpharma.com/FluxRSS | Santé | Normale | Non |
| Sciences et Avenir | https://www.sciencesetavenir.fr/rss.xml | Sciences | Normale | Non |
| Futura | https://www.futura-sciences.com/rss/actualites.xml | Sciences | Normale | Non |
| L’Équipe | https://dwh.lequipe.fr/api/edito/rss?path=/ | Sport | Normale | Non |
| franceinfo culture | https://www.franceinfo.fr/culture.rss | Culture | Normale | Oui |
| BFM Bourse | https://www.tradingsat.com/rssbourse.xml | Argent et Bourse | Normale | Non |
| Le Monde Argent | https://www.lemonde.fr/argent/rss_full.xml | Argent et Bourse | Normale | Non |
| AMF | https://www.amf-france.org/fr/flux-rss/display/21 | Argent et Bourse | Normale | Non |
| Cryptoast | https://cryptoast.fr/feed/ | Crypto | Normale | Non |
| Coin Academy | https://coinacademy.fr/feed/ | Crypto | Normale | Non |

Brief IA date de la version 0.8.0, les cinq dernières de la 0.7.0. « Non » : elles ne déclenchent jamais d’info urgente.

Brief IA publie environ 50 articles par jour. Petit média édité par son fondateur, qui vend aussi des articles partenaires : un sujet qu’il est seul à traiter reste dans « Tout voir ».

Les sources locales dépendent du lieu choisi dans les paramètres : stations « ici » (42 zones) et France 3 (13 régions), listées dans `serveur/src/lieux.ts`. Outre-mer : pas de flux trouvé.

Les Échos a été écarté : aucun flux accessible (erreurs 403 et 503). Challenges le remplace.

Également testés et utilisables : BFM Économie, Le Monde Économie, Le Monde Culture, TICsanté, DSIH.

## Comptes Bluesky et Mastodon de départ
Bluesky : vérifiés le 29/12/2026. Mastodon : La Quadrature du Net, vérifiée le 31/12/2026, dans la liste depuis la 0.8.15.

| Nom | Page | Thème | Priorité | Fiabilité |
|---|---|---|---|---|
| AFP | https://bsky.app/profile/afp.com | France et général | Haute | Oui |
| AFP Factuel | https://bsky.app/profile/factuel.afp.com | France et général | Normale | Non |
| Mediapart | https://bsky.app/profile/mediapart.fr | France et général | Normale | Oui |
| Météo-France | https://bsky.app/profile/meteofrance.com | France et général | Normale | Non |
| Santé publique France | https://bsky.app/profile/santepubliquefrance.fr | Santé | Normale | Non |
| CNRS | https://bsky.app/profile/cnrs.fr | Sciences | Normale | Non |
| Insee | https://bsky.app/profile/insee.fr | Économie | Normale | Non |
| ANSSI | https://bsky.app/profile/anssi-fr.bsky.social | Tech | Normale | Non |
| La Quadrature du Net | https://mamot.fr/@LaQuadrature.rss | Tech | Normale | Non |

La Quadrature du Net est une association qui défend ses positions : un sujet qu’elle est seule à traiter reste dans « Tout voir ».

Une source de départ dont l’adresse a déjà été ajoutée à la main n’est pas ajoutée : celle de l’utilisateur garde ses réglages et ses articles. S’il la supprime, celle de départ arrive au démarrage suivant ; elle peut être mise en pause, pas supprimée.

Une page se copie depuis le navigateur : `https://bsky.app/profile/…` ou `https://serveur/@nom`. X, Facebook et Instagram ne sont pas pris en charge.

## Particularités constatées
| Source | Constat | Conséquence pour la collecte |
|---|---|---|
| HAS | Connexion coupée environ une fois sur deux ou plus | Réessayer avant de signaler une panne |
| HAS | Entrées très anciennes mêlées aux récentes | Ignorer les articles trop anciens |
| ANSM | Le flux ne contient que les publications du jour | Collecter plusieurs fois par jour ; un flux vide n’est pas une panne |
| ANSM (actualités) | Le chapô se limite à « Publié le… » | Afficher le titre seul |
| Sciences et Avenir | Un article daté du lendemain | Ramener une date future à l’heure de collecte |
| Sciences et Avenir | Connexion coupée le 30/12/2026, sur un seul essai depuis le PC de développement | À surveiller dans Paramètres → Sources |
| Futura, Challenges | Date dans un bloc CDATA | Le lecteur de flux doit le gérer |
| AMF | A refusé (403) deux demandes simultanées, puis accepté ; de nouveau refusé le 30/12/2026, sur un seul essai depuis le PC de développement | Une demande à la fois, toutes les 30 minutes |
| Coin Academy | Beaucoup de sujets de Bourse et d’intelligence artificielle | Rangés dans Argent et Bourse ou Tech |
| La Quadrature du Net | Publie parfois une dizaine de messages à la suite | Chaque message peut former un sujet séparé |
| TICpharma | Quelques articles par semaine | Délai « flux muet » propre à chaque source |
| MeteoAlarm | Fins d’alerte souvent envoyées sans zone (5 sur 72 bulletins le 30/12/2026) | Ne pas les prendre pour des bulletins illisibles |
| franceinfo, La Tribune, Next, Numerama, Futura, L’Équipe | Répondent « inchangé » (304) | Éviter de retélécharger le flux |

Presque tous les flux ne donnent qu’un chapô, de 200 à 400 caractères environ : assez pour 3 lignes. Next et Numerama incluent aussi du contenu plus long.

Les conditions d’utilisation des flux n’ont pas été relues média par média.

## Autres sources
| Nom | Usage | Étape | À vérifier |
|---|---|---|---|
| Archives quotidiennes de franceinfo | « Il y a un an », première année | 3 | Conditions générales d’utilisation |
| MeteoAlarm (relais de Météo-France) | Vigilance météo | 4 | Licence proche de CC BY 4.0, conditions supplémentaires pour une rediffusion : usage personnel seulement |
| Vigicrues | Crues | 4 | Conditions générales d’utilisation |
| Autres services publics | Alertes officielles | Non attribuée | Liste à établir |

## Mode lecture (essais du 29/12/2026)
- **Texte récupéré** : franceinfo, ici, RFI, Next, Numerama, Futura, ANSM, TICpharma (début seulement).
- **Selon l’article** (certains payants ou en échec) : Le Figaro, L’Équipe, Challenges, Sciences et Avenir, France 24, HAS.
- **Pas de lecture** : Mediapart, Le Monde, Libération, Courrier international (accès refusé), La Tribune (texte absent de la page).

## Règles
- Un média sans flux utilisable est remplacé.
- Un article payant n’affiche que son titre et son chapô ; aucun contournement de paywall.
- Des médias qui reprennent la même dépêche comptent pour une seule source.
- Aucune source n’est retirée sans validation.
