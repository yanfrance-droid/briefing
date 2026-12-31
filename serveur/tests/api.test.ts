import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { lireSources, ouvrirBase, purger } from '../src/base.ts';
import { preparer } from '../src/briefing.ts';
import { enregistrer } from '../src/collecte.ts';
import { ajouterSuite, ajusterDates, annoncer, heureActualisation, repereMort } from '../../interface/src/listes.ts';
import { HEURE, JOUR, MINUTE } from '../src/config.ts';
import { contient } from '../src/evenements.ts';
import { sourcesLocales } from '../src/lieux.ts';
import { creerServeur, hoteAccepte } from '../src/serveur.ts';
import { sourcesDepart } from '../src/sources-depart.ts';
import { themeArticle } from '../src/themes.ts';
import type { Briefing, Evenement, EvenementDetail, Liste, Nombres, Reglages, SourceLocale, SourceVue } from '../src/types.ts';

const base = ouvrirBase(':memory:');
const serveur = creerServeur(base, 'dossier-absent');
await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
after(() => serveur.close());
const port = (serveur.address() as AddressInfo).port;

async function api<T = unknown>(methode: string, chemin: string, corps?: unknown): Promise<{ code: number; contenu: T }> {
  const r = await fetch(`http://127.0.0.1:${port}/api/${chemin}`, methode === 'GET' ? {} : {
    method: methode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps ?? {}),
  });
  return { code: r.status, contenu: await r.json() as T };
}

let numero = 0;
function publier(cle: string, titre: string, plus: { chapo?: string; dossier?: string; publieLe?: number; collecte?: number } = {}): number {
  const source = lireSources(base).find((s) => s.cle === cle)!;
  const url = `https://${cle}.fr/${plus.dossier ?? 'divers'}/${++numero}.html`;
  const collecte = plus.collecte ?? Date.now() - HEURE;
  enregistrer(base, source.id, [{ guid: url, url, titre, chapo: plus.chapo ?? `Vu par ${source.cle}`, publieLe: plus.publieLe ?? collecte }], collecte);
  return Number(base.prepare('SELECT evenement_id AS e FROM articles WHERE url = ?').get(url)!.e);
}
const fil = async (p = '') => (await api<Liste>('GET', `evenements?vue=fil${p}`)).contenu.evenements;
const lus = async () => (await api<Liste>('GET', 'evenements?vue=lus')).contenu.evenements;

test('le parcours lu, annulation et retour « Mis à jour »', async () => {
  const titre = 'Un séisme frappe la ville de Lisbonne au Portugal';
  const id = publier('lemonde', titre, { dossier: 'international/article' });
  assert.equal((await fil()).find((e) => e.id === id)?.theme, 'monde');

  await api('POST', 'lus', { ids: [id], lu: true });
  assert.ok(!(await fil()).some((e) => e.id === id));
  assert.ok((await lus()).some((e) => e.id === id));
  await api('POST', 'lus', { ids: [id], lu: false });
  assert.ok((await fil()).some((e) => e.id === id));

  await api('POST', 'lus', { ids: [id], lu: true });
  // Lu il y a une seconde, plutôt que des articles datés du futur : ils fausseraient les tests suivants.
  base.exec('UPDATE etats SET lu_le = lu_le - 1000');
  const apres = Date.now();
  assert.equal(publier('rfi', titre, { collecte: apres, publieLe: Date.now() }), id);
  assert.ok(!(await fil()).some((e) => e.id === id), 'un seul nouveau média ne suffit pas');
  publier('lefigaro', titre, { collecte: apres, publieLe: Date.now() });
  const revenu = (await fil()).find((e) => e.id === id);
  assert.equal(revenu?.misAJour, true);
  assert.equal(revenu?.medias.length, 3);
  assert.ok(!(await lus()).some((e) => e.id === id));
});

test('un favori survit à la suppression des articles et son retrait s’annule', async () => {
  const id = publier('next', 'Une nouvelle puce quantique dévoilée', { publieLe: Date.now() - 20 * JOUR });
  const { favori } = (await api<{ favori: number }>('PUT', `evenements/${id}/favori`)).contenu;
  publier('rfi', 'Un article bien plus récent', { publieLe: Date.now() + 74 * JOUR, collecte: Date.now() + 75 * JOUR });
  purger(base, Date.now() + 75 * JOUR);
  base.exec("DELETE FROM articles WHERE titre = 'Un article bien plus récent'");
  const lire = async () => (await api<EvenementDetail[]>('GET', 'favoris')).contenu;
  const [f] = await lire();
  assert.equal(f!.id, null);
  assert.equal(f!.articles[0]!.titre, 'Une nouvelle puce quantique dévoilée');
  await api('PATCH', `favoris/${favori}`, { retire: true });
  assert.equal((await lire()).length, 0);
  await api('PATCH', `favoris/${favori}`, { retire: false });
  assert.equal((await lire()).length, 1);
});

test('les tris : importance, date, intérêts', async () => {
  const collecte = Date.now() - 2 * HEURE;
  const gros = publier('franceinfo', 'Grève massive des contrôleurs aériens à Orly', { collecte });
  publier('lefigaro', 'Contrôleurs aériens : grève massive à Orly', { collecte });
  const recent = publier('lequipe', 'Victoire surprise au marathon de Valence', { collecte: Date.now() - 60_000 });
  const rang = async (tri: string, id: number) => (await fil(`&tri=${tri}`)).findIndex((e) => e.id === id);
  assert.ok(await rang('importance', gros) < await rang('importance', recent));
  assert.ok(await rang('date', recent) < await rang('date', gros));
  assert.ok(await rang('interets', gros) < await rang('interets', recent));
  await api('PUT', `evenements/${recent}/avis`, { valeur: 1 });
  await api('PUT', `evenements/${gros}/avis`, { valeur: -1 });
  assert.ok(await rang('interets', recent) < await rang('interets', gros));
});

test('dates, thèmes masqués et mots exclus filtrent la liste', async () => {
  const id = publier('numerama', 'Le casque audio Zorglub est disponible', { publieLe: Date.now() - 3 * JOUR });
  const present = async (p = '') => (await fil(p)).some((e) => e.id === id);
  assert.equal(await present(), true);
  assert.equal(await present(`&debut=${Date.now() - JOUR}`), false);
  assert.equal(await present('&theme=tech'), true);
  assert.equal(await present('&theme=sport'), false);
  await api('PATCH', 'reglages', { motsExclus: ['ZORGLUB'] });
  assert.equal(await present(), false);
  await api('PATCH', 'reglages', { motsExclus: [], themes: [{ id: 'tech', actif: false }] });
  assert.equal(await present(), false);
  const { contenu } = await api<Reglages>('PATCH', 'reglages', { themes: [{ id: 'tech', actif: true }] });
  assert.equal(contenu.themes[0]!.id, 'tech');
  assert.equal(contenu.themes.length, 15);
  assert.equal(await present(), true);
});

test('les réglages incorrects sont refusés', async () => {
  for (const r of [{ conservation: 1 }, { inconnu: 1 }, { __proto__x: 1 }, { lieux: [{ nom: 1 }] }, { luAuto: 'oui' }]) {
    assert.equal((await api('PATCH', 'reglages', r)).code, 400);
  }
});

test('« tout marquer comme lu » respecte les filtres et s’annule', async () => {
  const id = publier('lequipe', 'Finale de la coupe de curling samedi soir');
  const autre = publier('futura', 'Une comète verte visible à l’œil nu');
  const { ids } = (await api<{ ids: number[] }>('POST', 'lus/tout?theme=sport')).contenu;
  assert.ok(ids.includes(id) && !ids.includes(autre));
  await api('POST', 'lus', { ids, lu: false });
  assert.ok((await fil()).some((e) => e.id === id));
});

test('la recherche exige un mot raisonnable', async () => {
  const id = publier('futura', 'Un nénuphar géant fleurit en serre');
  const trouves = (await api<{ total: number; evenements: { id: number }[] }>('GET', 'evenements?vue=recherche&texte=nenuphar')).contenu;
  assert.deepEqual([trouves.total, trouves.evenements[0]!.id], [1, id]);
  for (const p of ['vue=recherche', 'vue=recherche&texte=%20', `vue=recherche&texte=${'a'.repeat(101)}`, 'vue=autre']) {
    assert.equal((await api('GET', `evenements?${p}`)).code, 400, p);
  }
});

test('sources : pause, protection et refus du réseau local', async () => {
  const s = (await api<SourceVue[]>('GET', 'sources')).contenu[0]!;
  const modifiees = (await api<SourceVue[]>('PATCH', `sources/${s.id}`, { active: false })).contenu;
  assert.equal(modifiees.find((x) => x.id === s.id)!.etat, 'pause');
  assert.equal((await api('DELETE', `sources/${s.id}`)).code, 400);
  for (const url of ['http://127.0.0.1/x', 'http://192.168.0.1/rss', 'http://[::1]/', 'http://[::ffff:10.0.0.1]/', 'file:///etc/passwd', 'abc']) {
    assert.equal((await api('POST', 'sources/essai', { url })).code, 400, url);
  }
});

test('le lieu propose les sources locales de son département', async () => {
  const lieu = { code: '35238', nom: 'Rennes', codePostal: '35000', departement: 'Ille-et-Vilaine', codeDepartement: '35', codeRegion: '53' };
  assert.deepEqual((await api('GET', 'sources-locales')).contenu, []);
  await api('PATCH', 'reglages', { lieux: [lieu] });
  assert.deepEqual((await api<SourceLocale[]>('GET', 'sources-locales')).contenu.map((s) => s.nom), ['ici Armorique', 'France 3 Bretagne']);
  assert.ok(!sourcesDepart.some((s) => s.theme === 'local'), 'aucun lieu dans la liste de départ');
  assert.deepEqual(sourcesLocales({ ...lieu, codeDepartement: '974', codeRegion: '04' }), []);
});

test('les demandes venues d’un autre site sont refusées', async () => {
  const r = await fetch(`http://127.0.0.1:${port}/api/lus`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{"ids":[1],"lu":true}' });
  assert.equal(r.status, 400);
  const code = await new Promise((ok) => request({ port, host: '127.0.0.1', path: '/api/reglages', headers: { Host: 'pirate.com' } }, (x) => { x.resume(); ok(x.statusCode); }).end());
  assert.equal(code, 403);
  assert.ok(hoteAccepte('192.168.0.1:8787') && hoteAccepte('serveur') && hoteAccepte('localhost:8787') && !hoteAccepte('192.168.0.1.pirate.com'));
  assert.equal((await fetch(`http://127.0.0.1:${port}/..%2fpackage.json`)).status, 404);
});

test('la version affichée est celle du changelog', async () => {
  const { version } = (await api<{ version: string }>('GET', 'version')).contenu;
  const changelog = readFileSync(new URL('../../CHANGELOG.md', import.meta.url), 'utf8');
  assert.equal(/^## \[(\d+\.\d+\.\d+)\]/m.exec(changelog)?.[1], version);
});

test('rubriques et mots-clés', () => {
  assert.equal(themeArticle('https://x.fr/societe/sante/titre-1.html', 'france'), 'sante');
  assert.equal(themeArticle('https://x.fr/fr/am%C3%A9riques/titre', 'france'), 'monde');
  assert.equal(themeArticle('https://x.fr/article/titre', 'monde'), 'monde');
  assert.equal(themeArticle('https://x.fr/sport/titre', 'local'), 'local');
  assert.ok(contient('Les hôpitaux de Paris', 'hopitaux') && contient('Un œuf', 'oeufs') && !contient('Parisien', 'Paris') && !contient('texte', '!'));
});

test('« Tout lu » laisse à lire ce qui a été reçu après l’affichage', async () => {
  const vu = publier('futura', 'Un phare breton rallumé par des bénévoles');
  const { le } = (await api<Liste>('GET', 'evenements?vue=fil')).contenu;
  // Publié avant l'affichage, mais reçu une minute après.
  const tardif = publier('lefigaro', 'Une girafe naine recensée en Namibie', { publieLe: le! - 5 * MINUTE, collecte: le! + MINUTE });
  const { ids } = (await api<{ ids: number[] }>('POST', `lus/tout?vu=${le}`)).contenu;
  await api('POST', 'lus', { ids, lu: false });
  assert.deepEqual([ids.includes(vu), ids.includes(tardif)], [true, false]);
});

test('un sujet d’hier reste dans « Hier » quand il continue aujourd’hui', async () => {
  const minuit = Date.now() - 2 * HEURE;
  const id = publier('lemonde', 'Traité de pêche au thon signé à Portbrume', { publieLe: minuit - HEURE });
  assert.equal(publier('lefigaro', 'Traité de pêche au thon signé à Portbrume hier', { publieLe: minuit + HEURE }), id);
  const dans = async (debut: number, fin: number) => (await fil(`&debut=${debut}&fin=${fin}`)).some((e) => e.id === id);
  assert.deepEqual([await dans(minuit - JOUR, minuit), await dans(minuit, minuit + JOUR), await dans(minuit - 2 * JOUR, minuit - JOUR)], [true, true, false]);
});

test('deux appareils changent la même liste sans rien effacer', async () => {
  const changer = async (c: object) => (await api<Reglages>('POST', 'reglages/liste', c));
  await changer({ liste: 'motsExclus', ajouter: 'curling' });
  assert.deepEqual((await changer({ liste: 'motsExclus', ajouter: ' pétanque ' })).contenu.motsExclus, ['curling', 'pétanque']);
  assert.deepEqual((await changer({ liste: 'motsExclus', retirer: 'curling' })).contenu.motsExclus, ['pétanque']);
  await changer({ liste: 'motsExclus', retirer: 'pétanque' });

  const depart = (await api<Reglages>('GET', 'reglages')).contenu.themes;
  await changer({ liste: 'themes', id: depart[1]!.id, actif: false });
  const { themes } = (await changer({ liste: 'themes', id: depart[2]!.id, deplacer: -1 })).contenu;
  assert.deepEqual(themes.slice(0, 3), [depart[0], depart[2], { ...depart[1], actif: false }]);
  assert.equal((await changer({ liste: 'themes', id: depart[0]!.id, deplacer: -1 })).contenu.themes[0]!.id, depart[0]!.id, 'déjà en tête');
  await api('PATCH', 'reglages', { themes: depart });

  const lieu = { code: '99001', nom: 'Portbrume', codePostal: '99000', departement: 'Brume', codeDepartement: '99', codeRegion: '99' };
  await changer({ liste: 'lieux', ajouter: lieu });
  assert.equal((await changer({ liste: 'lieux', ajouter: lieu })).contenu.lieux.filter((l) => l.code === '99001').length, 1);
  assert.ok(!(await changer({ liste: 'lieux', retirer: '99001' })).contenu.lieux.some((l) => l.code === '99001'));
  for (const c of [{}, { liste: 'conservation' }, { liste: 'themes', id: 'x' }, { liste: 'lieux', ajouter: { nom: 1 } }, { liste: 'motsExclus', ajouter: 3 }]) {
    assert.equal((await changer(c)).code, 400, JSON.stringify(c));
  }
});

test('suite de la liste : ni sujet perdu, ni compteur faux, même après des lectures', () => {
  const sujets = (de: number, a: number) => Array.from({ length: a - de }, (_, i) => ({ id: de + i + 1 }) as Evenement);
  // 65 sujets, 30 affichés, 10 lus : le serveur en compte 55, dont 20 déjà à l'écran.
  const suite = ajouterSuite(sujets(0, 30), 20, { total: 55, evenements: sujets(30, 60) })!;
  assert.deepEqual([suite.total, suite.evenements.length], [65, 60]);
  assert.equal(suite.total - 10, 55, 'reste annoncé');
  assert.equal(ajouterSuite(sujets(0, 30), 30, { total: 31, evenements: sujets(29, 30) }), null, 'un sujet est arrivé plus haut');
  assert.equal(repereMort({ recherche: true }, false), true);
  assert.equal(repereMort({ recherche: true }, true), false);
  assert.equal(repereMort({ detail: true }, true), true);
  assert.equal(repereMort(null, false), false);
});

test('adresse mal écrite ou envoi interrompu : refusés sans erreur au journal', async (t) => {
  const erreurs = t.mock.method(console, 'error', () => {});
  assert.equal((await fetch(`http://127.0.0.1:${port}/%`)).status, 400);
  await new Promise<void>((ok) => {
    const r = request({ port, host: '127.0.0.1', path: '/api/lus', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': 500 } });
    r.on('error', () => ok());
    r.write('{"ids"');
    setTimeout(() => r.destroy(), 50);
  });
  await new Promise((ok) => setTimeout(ok, 100));
  assert.equal(erreurs.mock.callCount(), 0);
});

test('actualiser : compte ce qui est arrivé, et rien d’autre', async () => {
  publier('futura', 'Un lagon turquoise photographié par des drones');
  const lire = async (depuis: number, niveau = 'tout') => (await api<Liste>('GET', `evenements?vue=fil&niveau=${niveau}&nouveauxDepuis=${depuis}`)).contenu;
  const { le } = await lire(0);
  // Un test précédent a laissé un article daté d'une minute plus tard.
  const reste = (await lire(le!)).nouveaux!;
  const plus = { publieLe: le! - 5 * MINUTE, collecte: le! + 1 };
  const id = publier('lemonde', 'Une librairie flottante accoste à Portbrume', plus);
  assert.deepEqual([(await lire(le!)).nouveaux, (await lire(le!, 'essentiel')).nouveaux], [reste + 1, 0]);
  // Repris par un deuxième média, il entre dans « L'essentiel » : il y est nouveau.
  assert.equal(publier('lefigaro', 'Une librairie flottante accoste à Portbrume ce matin', plus), id);
  assert.equal((await lire(le!, 'essentiel')).nouveaux, 1);
  await api('POST', 'lus', { ids: [id], lu: true });
  assert.equal((await lire(le!)).nouveaux, reste, 'lu entre-temps');
  assert.equal((await api<Liste>('GET', 'evenements?vue=fil')).contenu.nouveaux, undefined);
  assert.equal((await api('GET', 'evenements?vue=fil&nouveauxDepuis=x')).code, 400);
});

test('nombres sur les boutons : toujours ceux des listes', async (t) => {
  const neuve = ouvrirBase(':memory:');
  const autre = creerServeur(neuve, 'dossier-absent');
  await new Promise<void>((ok) => autre.listen(0, '127.0.0.1', ok));
  t.after(() => autre.close());
  const adresse = `http://127.0.0.1:${(autre.address() as AddressInfo).port}/api/`;
  const lire = async <T>(chemin: string) => (await fetch(adresse + chemin)).json() as Promise<T>;
  const envoyer = async (method: string, chemin: string, corps: unknown = {}) =>
    (await fetch(adresse + chemin, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) })).json() as Promise<any>;
  const FILTRES = ['niveau=essentiel', 'niveau=tout', 'niveau=tout&theme=sport', `niveau=tout&debut=${Date.now() - JOUR}`, `niveau=tout&debut=${Date.now() - 6 * JOUR}&fin=${Date.now() - JOUR}`];
  /** Les nombres, après avoir vérifié qu'ils égalent les listes pour chaque filtre. */
  const nombres = async () => {
    const { briefing } = await lire<{ briefing: Briefing | null }>('briefing');
    const favoris = (await lire<EvenementDetail[]>('favoris')).length;
    const aLire = briefing?.sujets.filter((e) => !e.lu && e.id !== null).length ?? 0;
    const fils: number[] = [];
    for (const f of FILTRES) {
      const n = await lire<Nombres>(`nombres?${f}`);
      assert.deepEqual(n, { briefing: aLire, fil: (await lire<Liste>(`evenements?vue=fil&${f}`)).total, favoris }, f);
      fils.push(n.fil!);
    }
    return [aLire, fils, favoris];
  };
  assert.deepEqual(await nombres(), [0, [0, 0, 0, 0, 0], 0], 'base vide');

  const ids: number[] = [];
  const recevoir = (cle: string, titre: string, publieLe = Date.now() - HEURE) => {
    const url = `https://${cle}.fr/${++numero}.html`;
    enregistrer(neuve, lireSources(neuve).find((s) => s.cle === cle)!.id, [{ guid: url, url, titre, chapo: '', publieLe }], Date.now() - HEURE);
    ids.push(Number(neuve.prepare('SELECT evenement_id AS e FROM articles WHERE url = ?').get(url)!.e));
  };
  recevoir('lemonde', 'Un pont géant relie deux îles');
  recevoir('rfi', 'Un pont géant relie deux îles du nord');
  recevoir('lequipe', 'Handball : une finale renversante');
  recevoir('next', 'Une puce quantique dévoilée');
  recevoir('next', 'Un vieux robot remis en marche', Date.now() - 3 * JOUR);
  preparer(neuve);
  const [aLire, fils] = await nombres() as [number, number[]];
  assert.deepEqual(fils, [1, 4, 1, 3, 1]);
  assert.ok(aLire >= 1);

  await envoyer('POST', 'lus', { ids: [ids[0]], lu: true });
  assert.deepEqual(await nombres(), [aLire - 1, [0, 3, 1, 2, 1], 0], 'sujet lu');
  await envoyer('POST', 'lus', { ids: [ids[0]], lu: false });
  assert.deepEqual(await nombres(), [aLire, [1, 4, 1, 3, 1], 0], 'annulation');
  const { favori } = await envoyer('PUT', `evenements/${ids[2]}/favori`);
  assert.equal((await nombres())[2], 1);
  await envoyer('PATCH', `favoris/${favori}`, { retire: true });
  assert.equal((await nombres())[2], 0, 'favori retiré');
  const { themes } = await lire<Reglages>('reglages');
  await envoyer('PATCH', 'reglages', { themes: themes.map((x) => ({ ...x, actif: x.id !== 'sport' })) });
  assert.deepEqual((await nombres())[1], [1, 3, 0, 2, 1], 'thème masqué');
  assert.deepEqual(Object.keys(await lire<Nombres>('nombres')), ['briefing', 'favoris'], 'sans filtre : Actualités n’est pas compté');
  assert.equal((await fetch(`${adresse}nombres?debut=0`)).status, 400, 'période trop longue refusée');
});

test('actualiser : message et heure', () => {
  assert.deepEqual([undefined, 0, 1, 3].map((n) => annoncer(n)), ['Liste à jour', 'Rien de nouveau', '1 nouveau sujet', '3 nouveaux sujets']);
  const le = (jour: number, h: number, m: number) => new Date(2026, 11, jour, h, m).getTime();
  assert.equal(heureActualisation(le(30, 21, 4), le(30, 23, 0)), 'à 21 h 04');
  assert.equal(heureActualisation(le(29, 23, 50), le(30, 0, 5)), 'hier à 23 h 50');
  assert.match(heureActualisation(le(20, 8, 0), le(30, 0, 5)), /^le 20 déc\.? à 8 h 00$/);
});

test('« Annuler » accepte une très longue liste, les autres demandes restent limitées', async () => {
  const id = publier('rfi', 'Un phare centenaire rallumé à Portbrume');
  await api('POST', 'lus', { ids: [id], lu: true });
  const ids = [...Array.from({ length: 100_000 }, (_, i) => Date.now() + JOUR + i), id];
  assert.equal((await api('POST', 'lus', { ids, lu: false })).code, 200);
  assert.ok(!(await lus()).some((e) => e.id === id));
  assert.equal((await api('PATCH', 'reglages', { motsFavoris: ['x'.repeat(200_000)] })).code, 400);
});

test('le contrôle de santé échoue si l’interface ou la base manque, et se rétablit', async (t) => {
  const d = mkdtempSync(join(tmpdir(), 'briefing-sante-'));
  const b = ouvrirBase(':memory:');
  const s = creerServeur(b, d);
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  t.after(() => { s.close(); rmSync(d, { recursive: true, force: true }); });
  const erreurs = t.mock.method(console, 'error', () => {});
  const sante = async () => (await fetch(`http://127.0.0.1:${(s.address() as AddressInfo).port}/sante`)).status;
  assert.equal(await sante(), 503, 'interface absente');
  const lignes = erreurs.mock.callCount();
  assert.ok(lignes > 0);
  writeFileSync(join(d, 'index.html'), '<script src="/assets/a.js"></script><link href="/assets/a.css">');
  mkdirSync(join(d, 'assets'));
  writeFileSync(join(d, 'assets/a.js'), '');
  assert.equal(await sante(), 503, 'interface incomplète');
  assert.equal(erreurs.mock.callCount(), lignes, 'une seule ligne par panne');
  writeFileSync(join(d, 'assets/a.css'), '');
  assert.equal(await sante(), 200);
  b.close();
  assert.equal(await sante(), 503, 'base illisible');
  assert.ok(erreurs.mock.callCount() > lignes);
});

test('une période de plus de 31 jours est refusée, et l’écran ajuste l’autre date', async () => {
  const demander = async (debut: number, fin?: number) => (await api('GET', `evenements?vue=fil&debut=${debut}${fin ? `&fin=${fin}` : ''}`)).code;
  const T = Date.now();
  assert.equal(await demander(T - 31 * JOUR), 200);
  assert.equal(await demander(T - 200 * JOUR, T - 169 * JOUR), 200, 'une période ancienne reste accessible');
  assert.equal(await demander(T - 32 * JOUR), 400);
  assert.equal(await demander(T - 200 * JOUR, T - 160 * JOUR), 400);
  assert.equal(await demander(0), 400);
  assert.equal((await api('POST', `lus/tout?vue=fil&debut=${T - 60 * JOUR}`)).code, 400);

  assert.deepEqual(ajusterDates('2026-12-01', '2026-12-31', 'du'), { du: '2026-12-01', au: '2026-12-31', limite: false });
  assert.deepEqual(ajusterDates('2026-11-30', '2026-12-31', 'du'), { du: '2026-11-30', au: '2026-12-30', limite: true });
  assert.deepEqual(ajusterDates('2026-02-01', '2026-12-31', 'au'), { du: '2026-12-01', au: '2026-12-31', limite: true });
  assert.deepEqual(ajusterDates('2026-12-20', '2026-12-10', 'du'), { du: '2026-12-20', au: '2026-12-20', limite: false });
  assert.deepEqual(ajusterDates('2026-12-20', '2026-12-10', 'au'), { du: '2026-12-10', au: '2026-12-10', limite: false });
});

test('un export qui serait refusé à l’import est donné, et signalé au journal', async (t) => {
  const erreurs = t.mock.method(console, 'error', () => {});
  assert.equal((await api('GET', 'export')).code, 200);
  assert.equal(erreurs.mock.callCount(), 0);
  const { lastInsertRowid } = base.prepare("INSERT INTO avis (valeur, le, theme, titre) VALUES (1, 0, 'theme-disparu', 'x')").run();
  assert.equal((await api('GET', 'export')).code, 200);
  assert.match(String(erreurs.mock.calls[0]?.arguments[0]), /^Export : échec\. Ce fichier serait refusé/);
  base.prepare('DELETE FROM avis WHERE id = ?').run(lastInsertRowid);
});

test('dépôt public : aucune adresse privée dans la documentation', () => {
  const racine = new URL('../../', import.meta.url);
  const pages = [racine, new URL('docs/', racine)].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.md')).map((f) => new URL(f, d)));
  assert.ok(pages.length > 5);
  for (const page of pages) {
    const trouvee = /\b(10\.\d+|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\.\d+\.\d+\b/.exec(readFileSync(page, 'utf8'));
    assert.equal(trouvee?.[0], undefined, page.pathname);
  }
});
