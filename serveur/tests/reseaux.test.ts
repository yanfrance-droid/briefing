import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ajouterSource, lireSources, ouvrirBase } from '../src/base.ts';
import { collecterSource } from '../src/collecte.ts';
import { JOUR } from '../src/config.ts';
import { lister } from '../src/evenements.ts';
import { lireFlux } from '../src/flux.ts';
import { adresseCollecte, decouper, lireBluesky, lirePage, themeDrapeaux } from '../src/reseaux.ts';

const T = Date.now();
let numero = 0;
const message = (text: string, plus: { embed?: unknown; reason?: unknown; reply?: unknown; labels?: unknown; age?: number } = {}) => ({
  reason: plus.reason,
  post: {
    uri: `at://did:plc:x/app.bsky.feed.post/m${++numero}`, indexedAt: new Date(T).toISOString(),
    author: { handle: 'afp.com', displayName: 'AFP', labels: plus.labels },
    record: { text, createdAt: new Date(T - (plus.age ?? 0)).toISOString(), reply: plus.reply }, embed: plus.embed,
  },
});
const page = (...feed: unknown[]) => JSON.stringify({ feed });
const PHRASE = 'Un tunnel routier de quatre kilomètres a été ouvert mardi entre deux vallées.';

test('les pages Bluesky et Mastodon sont reconnues, pas les autres sites', () => {
  assert.deepEqual(lirePage('https://bsky.app/profile/AFP.com/post/3n5'), { reseau: 'Bluesky', compte: 'afp.com', url: 'https://bsky.app/profile/afp.com' });
  assert.equal(lirePage(' https://mamot.fr/@LaQuadrature ')?.url, 'https://mamot.fr/@LaQuadrature.rss');
  assert.equal(lirePage('https://mamot.fr/@LaQuadrature.rss')?.compte, 'LaQuadrature@mamot.fr');
  assert.equal(lirePage('https://mamot.fr/@LaQuadrature/11786')?.url, 'https://mamot.fr/@LaQuadrature.rss');
  assert.equal(lirePage('https://piaille.fr/@cnil@social.numerique.gouv.fr')?.url, 'https://social.numerique.gouv.fr/@cnil.rss');
  for (const u of ['https://www.lemonde.fr/rss/en_continu.xml', 'https://bsky.app/', 'n’importe quoi']) assert.equal(lirePage(u), null, u);
  assert.match(adresseCollecte('https://bsky.app/profile/afp.com'), /^https:\/\/public\.api\.bsky\.app\/.*actor=afp\.com&/);
  assert.equal(adresseCollecte('https://x.fr/rss'), 'https://x.fr/rss');
});

test('un message devient un titre et un résumé lisibles', () => {
  assert.deepEqual(decouper('🇨🇺🇺🇸 Le Conseil de sécurité a condamné mardi l’attaque. Washington se défend.\n\n➡️ u.afp.com/Sti6'),
    { titre: 'Le Conseil de sécurité a condamné mardi l’attaque', chapo: 'Washington se défend.' });
  assert.equal(decouper('📢 Toutes les régions sont en #épidémie de #Grippe cet hiver\n\nEn savoir ➕ : urls.fr/NcqXU8')?.titre, 'Toutes les régions sont en épidémie de Grippe cet hiver');
  const long = decouper(`${'Une très longue phrase sans aucune ponctuation '.repeat(5)}.`)!;
  assert.ok(long.titre.length <= 150 && long.titre.endsWith('…') && long.chapo.length > 200);
  for (const vide of ['🎄 Toutes les équipes vous souhaitent un joyeux Noël et de belles fêtes', 'Merci !', '#RejoignezLe Candidatez dès aujourd’hui au concours de recherche']) {
    assert.equal(decouper(vide), null, vide);
  }
});

test('une invitation ne fait pas perdre l’information qui l’accompagne', () => {
  const lu = (m: string) => { const d = decouper(m); return d && `${d.titre} | ${d.chapo}`; };
  const utiles: [string, string][] = [
    ['🔴 Vigilance rouge crues : évitez tout déplacement. Inscrivez-vous à FR-Alert pour être prévenu.', 'Vigilance rouge crues : évitez tout déplacement | '],
    ['La tempête Zorglub traversera le pays vendredi. Elle appelle à la prudence : abonnez-vous à nos notifications ! 📱',
      'La tempête Zorglub traversera le pays vendredi | Elle appelle à la prudence'],
    ['Les hôpitaux inventés sont saturés par la grippe.\nLe saviez-vous ? Le masque réduit la transmission.', 'Les hôpitaux inventés sont saturés par la grippe | Le masque réduit la transmission.'],
    ['Une faille critique touche des pare-feux : corrigez sans attendre. Webinaire demain à 14 h.', 'Une faille critique touche des pare-feux : corrigez sans attendre | '],
    ['Bonne année à tous ! Vigilance orange neige dans douze départements inventés.', 'Vigilance orange neige dans douze départements inventés | '],
  ];
  for (const [m, attendu] of utiles) assert.equal(lu(m), attendu);
  for (const m of ['Webinaire : inscrivez-vous pour découvrir nos nouveaux outils statistiques en ligne.',
    'Save the date : séminaire sur les épidémies de grippe, le 18 novembre à Testville. Inscrivez-vous gratuitement.',
    'Notre équipe reste mobilisée jour et nuit pour vous informer. Bonne année et à bientôt !',
    'Le saviez-vous ? Toute personne peut nous écrire pour poser une question sur nos services.',
    'Attention : participez à notre jeu concours et inscrivez-vous au webinaire du mois prochain.']) assert.equal(lu(m), null, m);
  // Article joint : l'invitation ne reste pas dans le résumé.
  const embed = { external: { uri: 'https://x.fr/tempete', title: 'La tempête Zorglub arrive vendredi' } };
  const [a] = lireBluesky(page(message('Une tempête traversera le pays vendredi après-midi. Abonnez-vous à notre lettre.', { embed })), T);
  assert.deepEqual([a!.titre, a!.chapo], ['La tempête Zorglub arrive vendredi', 'Une tempête traversera le pays vendredi après-midi.']);
});

test('une idée reçue n’est jamais présentée comme un fait', () => {
  assert.equal(decouper('#IdéeReçue | « Les Français travaillent 35 heures par semaine. »\nLa durée habituelle est de 38,9 heures.')?.titre,
    'Idée reçue : « Les Français travaillent 35 heures par semaine. »');
});

test('Bluesky : ni partages, ni réponses, ni comptes fermés ; l’article joint donne le titre', () => {
  const embed = { external: { uri: 'https://x.fr/a?utm_source=b', title: 'Le tunnel des deux vallées est ouvert' } };
  const lus = lireBluesky(page(message(PHRASE, { embed }), message(PHRASE, { embed, age: JOUR }), message(PHRASE, { reason: {} }),
    message(PHRASE, { reply: {} }), message(PHRASE, { labels: [{ val: '!no-unauthenticated' }] }), message(`🇲🇳 ${PHRASE}`)), T);
  assert.deepEqual(lus.map((a) => [a.titre, a.theme]), [['Le tunnel des deux vallées est ouvert', undefined], [PHRASE.slice(0, -1), 'monde']]);
  assert.deepEqual([lus[0]!.url, lus[0]!.publieLe], ['https://x.fr/a', T - JOUR]);
  assert.match(lus[1]!.url, /^https:\/\/bsky\.app\/profile\/afp\.com\/post\/m\d+$/);
  assert.throws(() => lireBluesky('{"error":"x"}', T));
  assert.deepEqual(['🇫🇷 x', '🇫🇷🇩🇪 x', '🇩🇪 x', 'x'].map(themeDrapeaux), ['france', undefined, 'monde', undefined]);
});

test('Mastodon : le titre vient de la première phrase', () => {
  const flux = (generateur: string) => `<rss><channel><generator>${generateur}</generator><item><link>https://mamot.fr/@x/1</link>
    <description>&lt;p&gt;${PHRASE}&lt;/p&gt;&lt;p&gt;Les travaux ont duré &lt;a href="#"&gt;#dix&lt;/a&gt; ans.&lt;/p&gt;</description></item></channel></rss>`;
  assert.deepEqual(lireFlux(flux('Mastodon v5'), T).map((a) => [a.titre, a.chapo]), [[PHRASE.slice(0, -1), 'Les travaux ont duré dix ans.']]);
  assert.equal(lireFlux(flux('Autre'), T).length, 0);
});

test('un message rejoint le sujet d’un média et garde un titre de presse', async () => {
  const base = ouvrirBase(':memory:', []);
  const source = (cle: string, nom: string, url: string) => {
    ajouterSource(base, { cle, nom, media: cle, url, theme: 'france', priorite: 'haute', fiable: true, delaiMuet: JOUR });
    return lireSources(base).find((s) => s.cle === cle)!;
  };
  const reponse = (xml: string) => async () => ({ inchange: false, xml, etag: null, modifieHttp: null, essais: 1 });
  await collecterSource(base, source('afp', 'AFP', 'https://bsky.app/profile/afp.com'), reponse(page(message(`🇨🇭 ${PHRASE}`))));
  await collecterSource(base, source('rts', 'RTS', 'https://rts.ch/rss'), reponse(
    `<rss><channel><item><title>Ouverture du tunnel routier entre deux vallées</title><link>https://rts.ch/a</link><description>Le tunnel de quatre kilomètres a été ouvert mardi.</description></item></channel></rss>`));
  const { evenements } = lister(base, { vue: 'fil', tri: 'date', theme: null, debut: T - JOUR, fin: T + JOUR }, 0, 10);
  assert.equal(evenements.length, 1);
  assert.equal(evenements[0]!.titre, 'Ouverture du tunnel routier entre deux vallées');
  assert.deepEqual(evenements[0]!.medias.toSorted(), ['AFP (Bluesky)', 'RTS']);
});

test('un message démesuré ne bloque pas l’application', () => {
  const debut = performance.now();
  for (const motif of ['a', 'a.', 'a-', '#a', '« ', 'découvrez l’article ', 'A! ']) {
    const long = motif.repeat(Math.ceil(60_000 / motif.length));
    decouper(long);
    lireFlux(`<rss><channel><generator>Mastodon</generator><item><link>https://m.fr/1</link><description>${long}</description></item></channel></rss>`, T);
    lireBluesky(page(message(long)), T);
  }
  const duree = performance.now() - debut;
  assert.ok(duree < 3000, `${Math.round(duree)} ms`);
  assert.equal(decouper(PHRASE)?.titre, PHRASE.slice(0, -1));
});
