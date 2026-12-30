import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { ajouterSource, lireSources, nouveauNumero, ouvrirBase, purger, type Source } from '../src/base.ts';
import { adresseLocale } from '../src/adresses.ts';
import { collecterEcheances, collecterSource, enregistrer } from '../src/collecte.ts';
import { HEURE, JOUR } from '../src/config.ts';
import { etatSource } from '../src/etat.ts';
import type { ArticleRecu } from '../src/flux.ts';
import { pageControle } from '../src/page.ts';
import type { SourceDepart } from '../src/sources-depart.ts';
import { supprimerSource } from '../src/sources.ts';
import { ErreurCollecte, telecharger, type Reponse } from '../src/telechargement.ts';

const maintenant = Date.now();
const source = (cle: string, media = cle): SourceDepart => ({
  cle, nom: cle, media, url: `https://${cle}.test/rss`, theme: 'france', priorite: 'normale', fiable: true, delaiMuet: JOUR,
});
const nouvelleBase = () => ouvrirBase(':memory:', [source('a'), source('b'), source('a-bis', 'a')]);
const article = (url: string, titre: string, chapo = '', plus: Partial<ArticleRecu> = {}): ArticleRecu =>
  ({ guid: url, url, titre, chapo, publieLe: maintenant - HEURE, ...plus });
const compter = (base: ReturnType<typeof nouvelleBase>, table: string) =>
  Number(base.prepare(`SELECT count(*) AS n FROM ${table}`).get()!.n);
const id = (base: ReturnType<typeof nouvelleBase>, cle: string) => lireSources(base).find((s) => s.cle === cle)!.id;
const reponse = (xml: string): Reponse => ({ inchange: false, xml, etag: null, modifieHttp: null, essais: 1 });
const rss = (items: string) => `<rss><channel>${items}</channel></rss>`;

test('un article déjà reçu n’est pas enregistré deux fois', () => {
  const base = nouvelleBase();
  const recus = [article('https://x.fr/1', 'Premier titre')];
  enregistrer(base, id(base, 'a'), recus, maintenant);
  assert.equal(enregistrer(base, id(base, 'a'), recus, maintenant).nouveaux, 0);
  // Même adresse dans un autre flux du même média.
  assert.equal(enregistrer(base, id(base, 'a-bis'), [article('https://x.fr/1', 'Premier titre', '', { guid: 'z' })], maintenant).nouveaux, 0);
  // Même identifiant mais adresse changée.
  assert.equal(enregistrer(base, id(base, 'a'), [article('https://x.fr/1-bis', 'Premier titre', '', { guid: 'https://x.fr/1' })], maintenant).nouveaux, 0);
  assert.equal(compter(base, 'articles'), 1);
});

test('un titre corrigé met l’article à jour', () => {
  const base = nouvelleBase();
  enregistrer(base, id(base, 'a'), [article('https://x.fr/1', 'Avant')], maintenant);
  assert.equal(enregistrer(base, id(base, 'a'), [article('https://x.fr/1', 'Après')], maintenant).modifies, 1);
  assert.equal(base.prepare('SELECT titre FROM articles').get()!.titre, 'Après');
});

test('les articles trop anciens sont ignorés', () => {
  const base = nouvelleBase();
  const b = enregistrer(base, id(base, 'a'), [article('https://x.fr/1', 'Vieux', '', { publieLe: maintenant - 31 * JOUR })], maintenant);
  assert.deepEqual([b.nouveaux, b.ignores], [0, 1]);
});

test('deux médias sur le même fait forment un seul événement', () => {
  const base = nouvelleBase();
  enregistrer(base, id(base, 'a'), [
    article('https://x.fr/1', 'La SNCF va relever les tarifs de ses TGV Inoui de 1,5 % en 2027'),
    article('https://x.fr/2', 'Le grand magasin BHV ferme ses portes à Paris'),
  ], maintenant);
  enregistrer(base, id(base, 'b'), [article('https://y.fr/1', 'SNCF : Inoui augmente ses tarifs de 1,5 %, Ouigo reste stable')], maintenant);
  assert.equal(compter(base, 'articles'), 3);
  assert.equal(compter(base, 'evenements'), 2);
});

test('deux faits semblables éloignés de plus de 48 h restent séparés', () => {
  const base = nouvelleBase();
  const titre = 'Séisme de magnitude 6 au large du Japon';
  enregistrer(base, id(base, 'a'), [article('https://x.fr/1', titre, '', { publieLe: maintenant - 5 * JOUR })], maintenant);
  enregistrer(base, id(base, 'b'), [article('https://y.fr/1', titre)], maintenant);
  assert.equal(compter(base, 'evenements'), 2);
});

test('la purge supprime après 90 jours, avec l’événement vide', () => {
  const base = nouvelleBase();
  enregistrer(base, id(base, 'a'), [article('https://x.fr/1', 'Ancien')], maintenant);
  assert.equal(purger(base, maintenant + 400 * JOUR), 0, 'aucun article plus récent : l’horloge est peut-être en avance');
  enregistrer(base, id(base, 'a'), [article('https://x.fr/sans-date', 'Sans date', '', { publieLe: maintenant + 400 * JOUR })], maintenant + 400 * JOUR);
  assert.equal(purger(base, maintenant + 400 * JOUR), 0, 'un article sans date ne prouve rien');
  base.exec("DELETE FROM articles WHERE titre = 'Sans date'");
  const recent = (jours: number) => enregistrer(base, id(base, 'a'),
    [article(`https://x.fr/${jours}`, `Récent ${jours}`, '', { publieLe: maintenant + jours * JOUR })], maintenant + jours * JOUR + HEURE);
  recent(80);
  assert.equal(purger(base, maintenant + 80 * JOUR + HEURE), 0);
  recent(91);
  assert.equal(purger(base, maintenant + 91 * JOUR + HEURE), 1);
  assert.equal(compter(base, 'evenements'), 2);
});

test('un flux en panne ne bloque pas les autres et passe en panne au 3e échec', async () => {
  const base = nouvelleBase();
  const charger = async (url: string) => {
    if (url.includes('//b.')) throw new ErreurCollecte('Réponse HTTP 403', 1);
    return reponse(rss(`<item><title>Titre</title><link>${url}/1</link></item>`));
  };
  for (let i = 0; i < 3; i++) await collecterEcheances(base, true, charger);
  const etats = Object.fromEntries(lireSources(base).map((s) => [s.cle, etatSource(s)]));
  assert.deepEqual(etats, { a: 'ordre', 'a-bis': 'ordre', b: 'panne' });
  assert.equal(await collecterEcheances(base, false, charger), 0, 'aucune source n’est encore à échéance');
});

test('un flux vide est accepté, puis signalé muet après le délai', async () => {
  const base = nouvelleBase();
  await collecterSource(base, lireSources(base)[0]!, async () => reponse(rss('')));
  const s = lireSources(base)[0] as Source;
  assert.equal(etatSource(s), 'ordre');
  assert.equal(etatSource(s, Date.now() + 2 * JOUR), 'muette');
});

test('une page web à la place du flux est une erreur', async () => {
  const base = nouvelleBase();
  await collecterSource(base, lireSources(base)[0]!, async () => reponse('<html><body>Bloqué</body></html>'));
  assert.match(lireSources(base)[0]!.derniere_erreur!, /pas un flux/);
});

test('le téléchargement réessaie après une coupure, pas après un refus', async (t) => {
  let appels = 0;
  const serveur = createServer((q, r) => {
    appels++;
    if (q.url === '/refus') r.writeHead(403).end();
    else if (q.url === '/cache') r.writeHead(q.headers['if-none-match'] === '"v1"' ? 304 : 200).end();
    else if (appels === 1) q.socket.destroy();
    else r.writeHead(200, { etag: '"v1"' }).end('<rss/>');
  });
  await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
  t.after(() => serveur.close());
  const racine = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
  const vide = { etag: null, modifieHttp: null };
  const r = await telecharger(racine, vide, { pauses: [1, 1], locale: async () => false });
  assert.deepEqual([r.xml, r.etag, r.essais], ['<rss/>', '"v1"', 2]);
  assert.equal((await telecharger(`${racine}/cache`, { ...vide, etag: '"v1"' }, { locale: async () => false })).inchange, true);
  appels = 0;
  await assert.rejects(telecharger(`${racine}/refus`, vide, { pauses: [1, 1], locale: async () => false }), /403/);
  assert.equal(appels, 1);
});

test('une redirection vers le réseau local est refusée, une boucle aussi', async (t) => {
  let interne = 0;
  const serveur = createServer((q, r) => {
    if (q.url === '/interne') interne++;
    r.writeHead(q.url === '/interne' ? 200 : 302, { location: q.url === '/boucle' ? '/boucle' : '/interne' }).end('secret');
  });
  await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
  t.after(() => serveur.close());
  const racine = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
  const demander = (chemin: string, locale: (u: URL) => Promise<boolean>) => telecharger(racine + chemin, { etag: null, modifieHttp: null }, { pauses: [], locale });
  await assert.rejects(demander('/', async (u) => u.pathname === '/interne'), /réseau local/);
  assert.equal(interne, 0, 'l’adresse interne n’a jamais été appelée');
  await assert.rejects(demander('/boucle', async () => false), /Trop de redirections/);
  assert.equal((await demander('/', async () => false)).xml, 'secret', 'une redirection normale est suivie');
  await assert.rejects(telecharger(racine, { etag: null, modifieHttp: null }, { pauses: [] }), /réseau local/);
});

test('les écritures détournées d’une adresse locale sont refusées', async () => {
  for (const u of ['http://127.0.0.1/', 'http://192.168.0.1/', 'http://[::1]/', 'http://[::ffff:192.168.0.1]/', 'http://[64:ff9b::c0a8:1]/',
    'http://[2002:c0a8:1::]/', 'http://100.64.0.1/', 'http://2130706433/', 'http://[fd00::1]/']) assert.ok(await adresseLocale(new URL(u)), u);
  for (const u of ['http://9.9.9.9/', 'http://[2606:4700::1111]/', 'http://[64:ff9b::909:909]/']) assert.ok(!await adresseLocale(new URL(u)), u);
});

test('disque plein : la source n’est pas mise en cause et garde son rythme', async () => {
  const base = nouvelleBase();
  let essais = 0;
  const plein = async () => { essais++; throw new Error('database or disk is full'); };
  await collecterEcheances(base, true, plein);
  const premiers = essais;
  assert.ok(premiers > 0);
  assert.ok(lireSources(base).every((s) => s.echecs === 0));
  await collecterEcheances(base, false, plein);
  assert.equal(essais, premiers, 'pas de nouvel essai immédiat');
});

test('la page de contrôle neutralise le code contenu dans un titre', () => {
  const base = nouvelleBase();
  enregistrer(base, id(base, 'a'), [article('https://x.fr/1', '<script>alert(1)</script>')], maintenant);
  assert.ok(!pageControle(base).includes('<script'));
});

test('la page de contrôle suit le fuseau choisi', () => {
  const code = `const { pageControle } = await import(${JSON.stringify(new URL('../src/page.ts', import.meta.url).href)});
    const { ouvrirBase } = await import(${JSON.stringify(new URL('../src/base.ts', import.meta.url).href)});
    console.log(pageControle(ouvrirBase(':memory:'), Date.parse('2026-12-29T12:00:00Z')));`;
  const produite = (BRIEFING_FUSEAU: string) => /produite le ([^.]+)\./.exec(String(execFileSync(process.execPath, ['--input-type=module', '-e', code],
    { env: { ...process.env, BRIEFING_FUSEAU } })))?.[1];
  assert.deepEqual(['Europe/Paris', 'Asia/Tokyo'].map(produite), ['29/12/2026 13:00', '29/12/2026 21:00']);
});

test('source supprimée pendant sa collecte : rien n’est écrit, ni sous une autre source', async () => {
  for (const remplacee of [false, true]) {
    for (const echec of [false, true]) {
      const base = nouvelleBase();
      ajouterSource(base, source('perso-ancienne'));
      let repondre = () => {};
      const attente = new Promise<void>((ok) => { repondre = ok; });
      const collecte = collecterSource(base, lireSources(base).find((s) => s.cle === 'perso-ancienne')!, async () => {
        await attente;
        if (echec) throw new ErreurCollecte('HTTP 500', 4);
        return { ...reponse(rss('<item><title>Un article</title><link>https://x.fr/1</link></item>')), etag: 'ancien' };
      });
      const ancien = id(base, 'perso-ancienne');
      supprimerSource(base, ancien);
      if (remplacee) ajouterSource(base, source('perso-nouvelle'));
      repondre();
      await collecte;
      assert.deepEqual(['articles', 'evenements', 'collectes'].map((t) => compter(base, t)), [0, 0, 0], `remplacée ${remplacee}, échec ${echec}`);
      if (!remplacee) continue;
      const s = lireSources(base).find((x) => x.cle === 'perso-nouvelle')!;
      assert.ok(s.id > ancien);
      assert.deepEqual([s.etag, s.echecs, s.derniere_tentative], [null, 0, null]);
    }
  }
});

test('un numéro n’est jamais redonné, même si l’horloge recule', (t) => {
  const base = nouvelleBase();
  const creer = () => { const n = nouveauNumero(base, 'evenements'); base.prepare('INSERT INTO evenements (id, cree_le) VALUES (?, 0)').run(n); return n; };
  const vus = Array.from({ length: 2000 }, creer);
  base.exec('DELETE FROM evenements');
  vus.push(creer());
  t.mock.method(Date, 'now', () => maintenant - 30 * JOUR);
  vus.push(creer());
  base.exec('DELETE FROM evenements');
  vus.push(creer());
  assert.ok(vus.every((n, i) => Number.isSafeInteger(n) && (i === 0 || n > vus[i - 1]!)));
});
