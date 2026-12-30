import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lireSources, ouvrirBase, type Base } from '../src/base.ts';
import { lireBriefing, preparer } from '../src/briefing.ts';
import { enregistrer } from '../src/collecte.ts';
import { HEURE } from '../src/config.ts';
import { chercher, lister, marquerLus, rechercher, type Filtres } from '../src/evenements.ts';
import { lireFlux } from '../src/flux.ts';
import { raisonPub } from '../src/publicite.ts';
import { lireReglages, modifierReglages } from '../src/reglages.ts';
import { themeArticle } from '../src/themes.ts';

const T = Date.parse('2026-12-29T02:00:00Z');
let numero = 0;
function publier(base: Base, titre: string, cles: string[], plus: { dossier?: string; pub?: boolean; quand?: number; chapo?: string; url?: string } = {}) {
  for (const cle of cles) {
    const url = plus.url ?? `https://${cle}.fr/${plus.dossier ?? 'divers'}/x/${++numero}.html`;
    const quand = plus.quand ?? T - HEURE;
    enregistrer(base, lireSources(base).find((s) => s.cle === cle)!.id, [{ guid: url, url, titre, chapo: plus.chapo ?? `Vu par ${cle}`, publieLe: quand, pub: plus.pub }], quand);
  }
}
const filtres = (niveau?: Filtres['niveau']): Filtres => ({ vue: 'fil', tri: 'date', theme: null, debut: 0, fin: Number.MAX_SAFE_INTEGER, niveau });
const titres = (base: Base, niveau?: Filtres['niveau']) => chercher(base, filtres(niveau), T).map((e) => e.titre);

test('une dépêche recopiée mot pour mot ne compte que pour un média', () => {
  const base = ouvrirBase(':memory:');
  const depeche = 'Une dépêche inventée, reprise telle quelle par plusieurs rédactions.';
  publier(base, 'Un pont inventé rouvre après dix ans de travaux', ['lemonde', 'rfi', 'france24'], { chapo: depeche });
  assert.deepEqual(chercher(base, filtres('tout'), T).map((e) => [e.medias.length, e.nbArticles, e.essentiel]), [[1, 3, false]]);
  publier(base, 'Un pont inventé rouvre après dix ans de travaux', ['franceinfo'], { chapo: 'Un récit écrit sur place.' });
  assert.deepEqual(chercher(base, filtres('tout'), T).map((e) => [e.medias.length, e.essentiel]), [[2, true]]);
});

test('chaque sujet va dans son thème, et reste en place dans le doute', () => {
  const cas: [string, string, string][] = [
    ['france', 'L’Assemblée nationale rejette le projet de loi', 'politique'],
    ['france', 'Un suspect mis en examen pour meurtre à Lyon', 'justice'],
    ['france', 'Sécheresse : les nappes phréatiques au plus bas', 'environnement'],
    ['france', 'Le lycée Faure rouvre après les travaux', 'france'],
    ['france', 'L’avenue Hollande fermée à la circulation', 'france'],
    ['france', 'Horizons lointains : les Français voyagent plus', 'france'],
    ['france', 'La renaissance d’un village inventé', 'france'],
    ['france', 'Le maréchal-ferrant, un métier qui attire', 'france'],
    ['france', 'Attal remporte le tournoi d’échecs de Nantes', 'france'],
    ['france', 'Gabriel Attal visite une usine', 'politique'],
    ['france', 'Attal annonce sa candidature', 'politique'],
    ['france', 'Faure réélu à la tête du Parti socialiste', 'politique'],
    ['france', 'Un footballeur arrêté par une blessure', 'france'],
    ['france', 'Un homme arrêté par la police à Lyon', 'justice'],
    ['france', 'Le procès-verbal électronique arrive dans les communes', 'france'],
    ['france', 'Le tribunal des élèves, une pièce jouée au collège', 'france'],
    ['france', 'Ours en peluche : une boutique ouvre à Lyon', 'france'],
    ['france', 'Un comédien de théâtre condamné à dix ans de prison après un spectacle', 'justice'],
    ['france', 'Une association victime d’un piratage, plainte déposée', 'tech'],
    ['france', 'Un homme condamné pour le piratage d’une mairie', 'justice'],
    ['economie', 'Une présidentielle sans suspense en Serbie', 'monde'],
    ['economie', 'Deux astronautes réparent la station spatiale', 'sciences'],
    ['sciences', 'Énergies fossiles : la pollution progresse', 'environnement'],
    ['france', 'La fête des voisins revient ce week-end', 'france'],
    ['france', 'Donald Trump reçoit le président ukrainien à Washington', 'monde'],
    ['france', 'En Italie, un homme condamné à dix ans de prison pour meurtre', 'monde'],
    ['france', 'Un Français condamné à dix ans de prison en Italie', 'justice'],
    ['france', 'Le Bitcoin repasse un seuil symbolique', 'crypto'],
    ['economie', 'Le CAC 40 termine en baisse', 'finance'],
    ['economie', 'Une usine de vélos ouvre en Bretagne', 'economie'],
    ['economie', 'La Zorglubie masse ses troupes : Moscou menace d’une frappe', 'monde'],
    ['economie', 'Guerre commerciale : la Chine taxe les vins', 'economie'],
    ['economie', 'Le chinois Zorglub vend ses drones aux agriculteurs', 'economie'],
    ['economie', 'Le budget de l’hôpital progresse de deux milliards', 'economie'],
    ['economie', 'Un vaccin inventé bientôt à l’essai', 'sante'],
    ['economie', 'Une cyberattaque paralyse la mairie de Testville', 'tech'],
    ['economie', 'L’intelligence artificielle menace les emplois de bureau', 'economie'],
    ['economie', 'Le film de l’année sort mercredi', 'culture'],
    ['economie', 'Condamné, il finit en prison puis au cinéma', 'economie'],
    ['economie', 'Le Sénat rejette la motion', 'politique'],
    ['economie', 'Le Sénat vote une taxe sur les colis', 'economie'],
    ['sciences', 'Un vaccin inventé protège des souris', 'sante'],
    ['sciences', 'Une nouvelle comète traverse le ciel', 'sciences'],
    ['monde', 'Présidentielle : Marine Le Pen présente son programme', 'politique'],
    ['monde', 'En Espagne, le Premier ministre présente son gouvernement', 'monde'],
    ['sciences', 'Des géologues datent une ancienne chaîne de montagnes', 'sciences'],
    ['crypto', 'Wall Street : Nvidia entraîne le Nasdaq', 'finance'],
    ['crypto', 'OpenAI présente un nouvel outil', 'tech'],
    ['crypto', 'Ethereum : une mise à jour attendue', 'crypto'],
    ['sport', 'Un joueur mis en examen pour agression', 'sport'],
    ['local', 'Le tribunal juge une affaire de cambriolages', 'local'],
  ];
  for (const [source, titre, attendu] of cas) assert.equal(themeArticle(`https://x.fr/article/${++numero}`, source, titre), attendu, titre);
  assert.equal(themeArticle('https://x.fr/sport/match', 'france', 'Le tribunal condamne un club'), 'sport', 'la rubrique du média passe avant les mots');
  assert.equal(themeArticle('https://x.fr/entreprise/sante/a', 'economie', 'Une usine de comprimés rouvre'), 'economie', 'l’industrie de la santé reste de l’économie');
  assert.equal(themeArticle('https://x.fr/sante/a', 'sciences', 'Bien dormir en hiver'), 'sante');
  assert.equal(themeArticle('https://x.fr/planete/fossile', 'sciences', 'Un fossile de dinosaure identifié'), 'sciences');
});

test('un nouveau thème suit son thème d’origine et reste masqué avec lui', () => {
  const base = ouvrirBase(':memory:');
  const anciens = ['sport', 'france', 'monde', 'local', 'economie', 'tech', 'sante', 'materiel-medical', 'sciences', 'culture'];
  modifierReglages(base, { themes: anciens.map((id) => ({ id, actif: id !== 'economie' })) });
  const { themes } = lireReglages(base);
  assert.deepEqual(themes.map((t) => t.id), ['sport', 'france', 'politique', 'justice', 'monde', 'local', 'economie', 'finance', 'crypto',
    'tech', 'sante', 'materiel-medical', 'sciences', 'environnement', 'culture']);
  assert.deepEqual(themes.filter((t) => !t.actif).map((t) => t.id), ['economie', 'finance', 'crypto']);
});

test('l’essentiel : deux médias, officiel, local ou mot favori ; le reste est compté', () => {
  const base = ouvrirBase(':memory:');
  publier(base, 'Un pont historique rouvre au public', ['lemonde', 'rfi']);
  publier(base, 'Une petite brocante de village', ['lemonde']);
  publier(base, 'Le musée Zorglub agrandi', ['lefigaro']);
  publier(base, 'Bitcoin : nouvelle mise à jour du réseau', ['cryptoast', 'coinacademy']);
  publier(base, 'Bitcoin adopté par une grande banque', ['cryptoast', 'lefigaro']);
  publier(base, 'Mise en garde contre des sites non autorisés', ['amf']);
  modifierReglages(base, { motsFavoris: ['Zorglub'] });
  const vus = titres(base, 'essentiel');
  assert.deepEqual(vus.toSorted(), ['Bitcoin adopté par une grande banque', 'Le musée Zorglub agrandi',
    'Mise en garde contre des sites non autorisés', 'Un pont historique rouvre au public']);
  assert.equal(titres(base).length, 6);
  const liste = lister(base, filtres('essentiel'), 0, 10);
  assert.deepEqual([liste.total, liste.autres, liste.pubs], [4, 2, 0]);
  const amf = chercher(base, filtres(), T).find((e) => e.medias.includes('AMF'))!;
  assert.equal(amf.officiel, true);
  assert.equal(chercher(base, filtres(), T).filter((e) => e.officiel).length, 1);
});

test('l’essentiel : ni fiche technique ni message de communication d’un organisme', () => {
  const base = ouvrirBase(':memory:');
  const securite = (nom: string) => `https://ansm.sante.fr/informations-de-securite/${nom}`;
  publier(base, 'Hémostase – Réactif Zorglub – Testlab', ['ansm-securite'], { url: securite('a'), chapo: 'Information n° 1 destinée aux laboratoires d’analyses' });
  publier(base, 'Pompe Zorglub – Testlab', ['ansm-securite'], { url: securite('b'), chapo: 'Rappel n° 2 destiné aux patients et aux pharmacies' });
  publier(base, 'Retrait d’un médicament contre la toux', ['ansm-actualites']);
  publier(base, 'Découvrez notre nouvelle exposition', ['amf']);
  publier(base, 'Découvrez comment éviter les arnaques aux faux placements', ['amf']);
  assert.deepEqual(titres(base, 'essentiel').toSorted(), ['Découvrez comment éviter les arnaques aux faux placements',
    'Pompe Zorglub – Testlab', 'Retrait d’un médicament contre la toux']);
  assert.equal(titres(base).length, 5, 'rien ne disparaît de « Tout voir »');
});

test('dons, abonnements et guides de fête sont écartés dans tous les médias', () => {
  const raison = (titre: string) => raisonPub({ url: 'https://x.fr/article/1', titre, theme: 'france', pub: null });
  for (const t of ['Soutenez notre journal avant minuit', 'Derniers jours pour découvrir nos abonnements cadeaux', 'Quel vin choisir pour les fêtes ?',
    'Profitez de -50 % sur votre abonnement', 'Abonnement : −50 % pendant un an', 'Offrez un abonnement à vos proches', 'Abonnez-vous à notre lettre',
    'Dix idées cadeaux pour Noël', 'Les restaurants où fêter le Nouvel An']) assert.ok(raison(t), t);
  for (const t of ['Les dons aux associations reculent', 'Arnaque : ces faux messages « faites un don »', 'Pourquoi nos abonnements coûtent plus cher',
    'Abonnez-vous à moins de sucre, dit le ministre', 'Soutenez votre journal : le Sénat vote une aide', 'Les abonnements : -10 % en un an',
    'Le prix du foie gras grimpe avant Noël', '« Soutenez-nous », demandent les pompiers', 'Un incendie ravage un restaurant à Noël',
    'Don du sang : les réserves au plus bas']) assert.equal(raison(t), null, t);
});

test('le filtre anti-pub reconnaît les annonces sans jeter les actualités', () => {
  const raison = (titre: string, theme = 'tech', url = 'https://x.fr/article/1') => raisonPub({ url, titre, theme, pub: null });
  for (const t of ['Bon plan : ce casque chute de prix', 'Cet écran profite de 170 € de remise', 'Cette imprimante est à moins de 500 €',
    'Ce casque Zorglub passe sous les 200 euros', 'Cet aspirateur chute à 1 149 €', 'Offre limitée : ce VPN à 2 € par mois',
    'Soldes : les 10 meilleures offres sur les smartphones', '-40 % sur cette montre connectée', 'Vente flash sur les écrans', 'Une montre utile (en partenariat avec Zorglub)',
    'Les meilleurs VPN de 2027', 'Test du nouveau téléphone Zorglub', 'Jusqu’à 1 million d’euros de récompenses, comment participer ?']) assert.ok(raison(t), t);
  for (const t of ['L’État vise 5 milliards d’euros d’économies', 'Une fusée testée avec succès', 'La meilleure image jamais prise de Mars',
    'Test nucléaire : un pays inventé annonce un essai', 'Test de dépistage du cancer : une méthode validée', 'Test : le ministère essaie une alerte sur les téléphones',
    'Le prix choc de l’électricité inquiète', 'Black Friday : la répression des fraudes alerte', 'Black Friday : les ventes reculent de 5 %', 'Programme de bonus : la plateforme condamnée',
    'Comparatif : l’Europe en retard sur les puces', 'En partenariat avec la NASA, l’ESA lance une sonde', 'L’ESA lance une sonde en partenariat avec la NASA',
    'Cette citadine passe sous les 20 000 euros', 'Le prix des voitures électriques baisse', 'Ethereum teste une nouvelle défense']) assert.equal(raison(t), null, t);
  assert.equal(raison('Cette action passe sous les 10 euros', 'finance'), null);
  assert.equal(raison('Les soldes et le Black Friday divisent les commerçants', 'france'), null, 'les généralistes ne sont pas jugés au titre');
  assert.ok(raison('Un radiateur silencieux', 'france', 'https://x.fr/conso/bons-plans/radiateur'));
});

test('les publicités sont écartées, consultables, et le filtre se coupe', () => {
  const base = ouvrirBase(':memory:');
  publier(base, 'Un radiateur silencieux et compact', ['futura'], { dossier: 'conso/bons-plans' });
  publier(base, 'Une montre à gagner', ['numerama'], { pub: true });
  publier(base, 'Une éclipse visible en janvier', ['futura']);
  assert.deepEqual(titres(base), ['Une éclipse visible en janvier']);
  assert.equal(titres(base, 'pubs').length, 2);
  assert.equal(lister(base, filtres('tout'), 0, 10).pubs, 2);
  modifierReglages(base, { antiPub: false });
  assert.equal(titres(base).length, 3);
  assert.equal(titres(base, 'pubs').length, 0);
});

test('la rubrique publicitaire d’un flux est reconnue', () => {
  const flux = (c: string) => `<rss version="2.0"><channel><item><title>Un titre</title><link>https://x.fr/a</link>${c}</item></channel></rss>`;
  assert.equal(lireFlux(flux('<category>Tech</category><category><![CDATA[Bons plans]]></category>'), T)[0]!.pub, true);
  assert.equal(lireFlux(flux('<category>Tech</category>'), T)[0]!.pub, undefined);
});

test('briefing : un seul sujet de justice et de crypto, jamais de publicité ; une grande affaire passe', () => {
  const base = ouvrirBase(':memory:');
  const lieux = ['Lyon', 'Nantes', 'Rennes', 'Toulouse'];
  const faits = ['Un boulanger mis en examen', 'Procès du notaire ouvert', 'Cambriolage dans une bijouterie', 'Violente agression au marché'];
  for (const [i, f] of faits.entries()) publier(base, `${f} à ${lieux[i]}`, ['lemonde', 'lefigaro']);
  publier(base, 'Verdict historique : ancien préfet condamné par le tribunal', ['lemonde', 'lefigaro', 'liberation', 'rfi', 'france24']);
  publier(base, 'Bitcoin adopté par une grande banque', ['cryptoast', 'lefigaro']);
  publier(base, 'Ethereum change de règles demain', ['coinacademy', 'lefigaro']);
  publier(base, 'Stablecoins : isolé, sans intérêt', ['cryptoast']);
  publier(base, 'Une montre à gagner', ['numerama', 'next'], { pub: true });
  preparer(base, T);
  const { sujets } = lireBriefing(base, null)!;
  assert.equal(sujets.filter((s) => s.theme === 'justice').length, 2, 'la grande affaire et un seul autre');
  assert.ok(sujets.some((s) => s.titre.startsWith('Verdict')));
  assert.equal(sujets.filter((s) => s.theme === 'crypto').length, 1);
  assert.ok(!sujets.some((s) => /montre|isolé/.test(s.titre)));
});

test('la recherche trouve partout, sans accents, même les sujets lus ou écartés', () => {
  const base = ouvrirBase(':memory:');
  publier(base, 'Un vélo électrique traverse les Pyrénées', ['lemonde', 'rfi'], { quand: T - 40 * 24 * HEURE });
  publier(base, 'Bon plan : un vélo pliant en promo', ['numerama'], { pub: true });
  publier(base, 'Un ministre inaugure une école', ['lefigaro']);
  publier(base, 'Le média Zorglub ferme', ['lefigaro'], { quand: T - 3 * HEURE });
  modifierReglages(base, { motsExclus: ['Zorglub'] });
  const trouver = (texte: string) => rechercher(base, texte, 0, 30).evenements.map((e) => e.titre);
  const trouverLus = (texte: string) => chercher(base, { ...filtres(), vue: 'lus', texte }, T).map((e) => e.titre);
  assert.deepEqual(trouver('VELOS'), ['Bon plan : un vélo pliant en promo', 'Un vélo électrique traverse les Pyrénées'], 'du plus récent au plus ancien');
  assert.deepEqual(trouver('pyren rfi'), ['Un vélo électrique traverse les Pyrénées'], 'début de mot et nom de média');
  assert.deepEqual(trouver('velo ecole'), [], 'tous les mots sont exigés');
  assert.deepEqual(trouver('dia'), [], 'pas de milieu de mot');
  assert.deepEqual(trouver('zorglub'), ['Le média Zorglub ferme']);
  assert.deepEqual(trouver('%'), []);
  assert.deepEqual(trouverLus('velo'), []);
  marquerLus(base, rechercher(base, 'pyrenees', 0, 30).evenements.map((e) => e.id!), true, T);
  assert.deepEqual(trouverLus('velo'), ['Un vélo électrique traverse les Pyrénées']);
  assert.equal(trouver('velo').length, 2);
  const page = rechercher(base, 'velo', 1, 1);
  assert.deepEqual([page.total, page.evenements.length], [2, 1]);
  publier(base, 'Le cœur du réseau', ['rfi']);
  assert.deepEqual([trouver('coeur'), trouver('cœur')], [['Le cœur du réseau'], ['Le cœur du réseau']]);
});
