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
