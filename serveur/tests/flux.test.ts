import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mots } from '../src/doublons.ts';
import { lireFlux } from '../src/flux.ts';
import { adresseCanonique, datePublication, nettoyerChapo, texteSimple } from '../src/nettoyage.ts';

const maintenant = Date.parse('2026-12-29T18:00:00Z');

test('un résumé rempli de balises jamais fermées est nettoyé aussitôt', () => {
  const debut = Date.now();
  for (const motif of ['<script ', '<style>', '<!--', '<p ', '<a']) texteSimple(motif.repeat(40_000));
  assert.ok(Date.now() - debut < 2000);
  assert.equal(texteSimple('<SCRIPT>x</script >Un <b>mot</b><!-- y --><style>z</style><p>et 3 < 4'), 'Un mot et 3 < 4');
});

test('lit un flux RSS avec CDATA, entités et paramètres de suivi', () => {
  const [a] = lireFlux(`<?xml version="1.0"?><rss><channel><item>
    <title><![CDATA[L&#039;&eacute;t&eacute; <b>arrive</b>]]></title>
    <link>https://x.fr/a?id=3&amp;utm_source=rss#haut</link><guid isPermaLink="false">42</guid>
    <description>&lt;p&gt;Un &amp;amp; deux&lt;/p&gt;&lt;img src="x"&gt;</description>
    <pubDate><![CDATA[ Tue, 29 Dec 2026 17:07:18 +0100 ]]></pubDate></item></channel></rss>`, maintenant);
  assert.deepEqual(a, {
    guid: '42', url: 'https://x.fr/a?id=3', titre: 'L\'été arrive', chapo: 'Un & deux',
    publieLe: Date.parse('2026-12-29T16:07:18Z'),
  });
});

test('lit un flux Atom', () => {
  const [a] = lireFlux(`<feed><entry><title>Titre</title><id>i1</id><link rel="self" href="https://x.fr/self"/>
    <link rel="alternate" href="https://x.fr/1"/><summary>Résumé</summary><updated>2026-12-29T10:00:00Z</updated></entry></feed>`, maintenant);
  assert.equal(a!.url, 'https://x.fr/1');
  assert.equal(a!.chapo, 'Résumé');
});

test('accepte un flux vide et refuse une page web', () => {
  assert.deepEqual(lireFlux('<rss version="2.0"><channel><title>x</title></channel></rss>', maintenant), []);
  assert.throws(() => lireFlux('<html></html>', maintenant), /pas un flux/);
});

test('une date future ou illisible devient l’heure de collecte', () => {
  assert.equal(datePublication('Wed, 30 Dec 2026 08:00:00 +0000', maintenant), maintenant);
  assert.equal(datePublication('', maintenant), maintenant);
});

test('nettoie les textes et refuse les adresses non web', () => {
  assert.equal(texteSimple('5 &lt; 6 et <em>mot</em>,<script>x()</script> fin'), '5 < 6 et mot, fin');
  assert.equal(nettoyerChapo('Publié le 29/12/2026'), '');
  assert.equal(adresseCanonique('javascript:alert(1)'), null);
});

test('réduit un titre à ses mots significatifs', () => {
  assert.deepEqual(mots('Les États-Unis et la Sécurité des œuvres'), ['etat', 'unis', 'securite', 'oeuvre']);
});

const D = '<pubDate>Tue, 29 Dec 2026 10:00:00 +0100</pubDate>';
const rss = (item: string, canal = '') => `<rss xmlns:content="c"><channel><title>T</title>${canal}<item>${item}</item></channel></rss>`;

test('flux inhabituels : titre mis en forme, lien incomplet ou absent, résumé ailleurs', () => {
  const lire = (xml: string) => lireFlux(xml, maintenant, 'https://x.fr/flux/rss.xml').map((a) => [a.titre, a.url, a.chapo]);
  const cas: [string, string[][]][] = [
    [rss(`<title>Le <i>vrai</i> titre &lt;b&gt;gras&lt;/b&gt;</title><link>https://x.fr/1</link>${D}`), [['Le vrai titre gras', 'https://x.fr/1', '']]],
    [rss('<title type="html"><![CDATA[Moins de 5 % : a < b]]></title><link>https://x.fr/2</link><description><p>Un <b>mot</b></p></description>'), [['Moins de 5 % : a < b', 'https://x.fr/2', 'Un mot']]],
    [rss('<title>Sans lien</title><guid isPermaLink="true">https://x.fr/3</guid>'), [['Sans lien', 'https://x.fr/3', '']]],
    [rss('<title>Numéro seul</title><guid isPermaLink="false">https://x.fr/3</guid>'), []],
    [rss('<title>Relatif</title><link>/art/4</link>', '<link>https://y.fr/</link>'), [['Relatif', 'https://y.fr/art/4', '']]],
    [rss('<title>Relatif au flux</title><link>/art/5</link>'), [['Relatif au flux', 'https://x.fr/art/5', '']]],
    [rss('<title>Sans https</title><link>www.x.fr/6</link>'), [['Sans https', 'https://www.x.fr/6', '']]],
    [rss('<title>Piège</title><link>javascript:alert(1)</link>'), []],
    [rss('<title>Encodé</title><link>https://x.fr/7</link><content:encoded><![CDATA[<p>Le texte</p>]]></content:encoded>'), [['Encodé', 'https://x.fr/7', 'Le texte']]],
    ['<feed xml:base="https://z.fr/"><entry><title type="xhtml"><div xmlns="x">Un <b>grand</b> titre</div></title><link href="art/8"/><content type="html">&lt;p&gt;Le texte&lt;/p&gt;</content></entry></feed>',
      [['Un grand titre', 'https://z.fr/art/8', 'Le texte']]],
    ['<atom:feed xmlns:atom="a"><atom:entry><atom:title>Préfixé</atom:title><atom:link href="https://x.fr/9"/></atom:entry></atom:feed>', [['Préfixé', 'https://x.fr/9', '']]],
    [rss('<title>Une photo</title><media:title>Légende</media:title><link>https://x.fr/10</link>', '<atom:link rel="self" href="https://x.fr/flux"/>'), [['Une photo', 'https://x.fr/10', '']]],
  ];
  for (const [xml, attendu] of cas) assert.deepEqual(lire(xml), attendu, xml);
  const long = lire(rss(`<title>Long</title><link>https://x.fr/11</link><content:encoded>${'mot '.repeat(5000)}</content:encoded>`))[0]![2]!;
  assert.ok(long.length <= 501 && long.endsWith('mot…'));
});

test('dates écrites en français, jour en premier ou sans fuseau', () => {
  const lue = (t: string) => new Date(datePublication(t, maintenant)).toISOString().slice(0, 16);
  for (const t of ['Tue, 29 Dec 2026 10:00:00 +0100', 'Tue, 29 Dec 2026 10:00:00 CET', 'Tue, 29 Dec 2026 09:00:00 GMT', 'mar., 29 déc. 2026 10:00:00 +0100', 'mardi 29 décembre 2026 à 10h00',
    '29/12/2026 10:00', '12/29/2026 10:00', '2026-12-29 10:00:00', '2026-12-29T10:00:00+01:00', '2026-12-29T09:00:00.000Z', 'Tue, 29 Dec 2026 04:00:00 EST']) assert.equal(lue(t), '2026-12-29T09:00', t);
  assert.equal(lue('05/12/2026 10:00'), '2026-12-05T09:00', 'le 5 décembre, pas le 12 mai');
  assert.equal(lue('1er août 2026 10:00'), '2026-08-01T08:00', 'heure d’été');
  assert.equal(lue('Sat, 1 Aug 2026 10:00:00 CEST'), '2026-08-01T08:00');
  for (const t of ['45/45/2026', '29 brumaire 2026', 'hier', '31/12/2027 10:00', 'a '.repeat(50_000)]) assert.equal(datePublication(t, maintenant), maintenant, t.slice(0, 30));
});

test('un flux piégé, rempli de CDATA ou de balises ouvertes, est lu aussitôt', () => {
  const debut = Date.now();
  for (const motif of ['<![CDATA[', '<![CDATA[]]>', '<title>', '<b>', '&lt;b', ']]>']) {
    try { lireFlux(rss(`<title>${motif.repeat(20_000)}</title><link>https://x.fr/1</link>`), maintenant); } catch { /* refusé : très bien */ }
  }
  assert.ok(Date.now() - debut < 3000, `${Date.now() - debut} ms`);
});
