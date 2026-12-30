import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs, { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { ajouterSource, lireSources, ouvrirBase, type Base } from '../src/base.ts';
import { collecterSource, enregistrer } from '../src/collecte.ts';
import { HEURE, JOUR, MINUTE } from '../src/config.ts';
import { apercu, exporter, importer } from '../src/echange.ts';
import { preparer, lireBriefing } from '../src/briefing.ts';
import { ajouterFavori, donnerAvis, lister as listerSujets, listerFavoris, marquerLus, retirerFavori } from '../src/evenements.ts';
import { FICHIER_JOURNAL, journalTexte, lireJournal, noter, raison } from '../src/journal.ts';
import { remplacer, reprendre, revenir, terminer } from '../src/remplacement.ts';
import { lireReglages, modifierReglages } from '../src/reglages.ts';
import { sourcesDepart } from '../src/sources-depart.ts';
import { supprimerSource } from '../src/sources.ts';
import { etatDonnees, lister, restaurer, sauvegarder, sauvegarderSiBesoin, supprimer, verifier, verifierSuivante } from '../src/sauvegarde.ts';

const dossier = mkdtempSync(join(tmpdir(), 'briefing-'));
after(() => rmSync(dossier, { recursive: true, force: true }));
const MIDI = Date.parse('2026-12-20T12:00:00Z');
const accepter = async (url: string) => url;

const dernieres = (d: string, n = 1) => lireJournal(d).slice(0, n).map((l) => `${l.titre}. ${l.detail}`);

function publier(base: Base, url: string, titre: string): number {
  enregistrer(base, lireSources(base).find((s) => s.cle === 'rfi')!.id, [{ guid: url, url, titre, chapo: '', publieLe: Date.now() }], Date.now());
  return Number(base.prepare('SELECT evenement_id AS e FROM articles WHERE url = ?').get(url)!.e);
}
const fichier = (base: Base) => JSON.parse(JSON.stringify(exporter(base))) as Record<string, any>;
function remplie(): Base {
  const base = ouvrirBase(':memory:');
  modifierReglages(base, { motsFavoris: ['espace'], nbSujets: 5 });
  base.exec("UPDATE sources SET active = 0 WHERE cle = 'futura'");
  base.prepare(`INSERT INTO sources (cle, nom, media, url, theme, priorite, fiable, delai_muet, ajoutee_le)
    VALUES ('perso-1', 'Mon flux', 'x.fr', 'https://x.fr/rss', 'tech', 'normale', 1, ?, 0)`).run(7 * JOUR);
  ajouterFavori(base, publier(base, 'https://rfi.fr/1', 'Un tunnel ouvre entre deux vallées'));
  donnerAvis(base, publier(base, 'https://rfi.fr/2', 'La recette du gâteau aux noix'), 1);
  return base;
}

const noms = (d: string) => lister(d).map((s) => s.nom).sort();

test('sauvegarde automatique : heure, fréquence, nombre gardé et état', () => {
  const d = join(dossier, 'auto');
  const base = remplie();
  modifierReglages(base, { sauvegardesGardees: 3 });
  const a = (iso: string) => sauvegarderSiBesoin(base, Date.parse(iso), d);
  assert.equal(a('2026-12-20T12:00:00Z'), true, 'aucune copie : faite aussitôt');
  assert.equal(a('2026-12-21T02:29:00Z'), false, 'avant 3 h 30, heure de Paris');
  assert.equal(a('2026-12-21T02:30:00Z'), true);
  assert.equal(a('2026-12-21T20:00:00Z'), false);
  modifierReglages(base, { sauvegardeHeure: '22:15' });
  assert.equal(a('2026-12-21T21:14:00Z'), false);
  assert.equal(a('2026-12-21T21:15:00Z'), true, 'nouvelle heure prise en compte le jour même');
  assert.equal(a('2026-12-22T21:15:00Z'), true);
  assert.deepEqual(noms(d), ['auto-2026-12-21-0330.db', 'auto-2026-12-21-2215.db', 'auto-2026-12-22-2215.db']);

  // Le 22/12/2026 est un mardi.
  modifierReglages(base, { sauvegardeFrequence: 'semaine', sauvegardeJour: 4, sauvegardeHeure: '08:00' });
  assert.equal(a('2026-12-24T06:59:00Z'), false);
  assert.equal(a('2026-12-24T07:00:00Z'), true);
  assert.equal(a('2026-12-30T12:00:00Z'), false);
  assert.equal(a('2027-01-02T12:00:00Z'), true, 'jeudi manqué, rattrapé');
  modifierReglages(base, { sauvegardeAuto: false });
  assert.equal(a('2027-03-01T12:00:00Z'), false);
  assert.equal(etatDonnees(base, Date.now() + 30 * JOUR, d).probleme, null);

  modifierReglages(base, { sauvegardeAuto: true });
  assert.equal(etatDonnees(base, Date.now(), d).probleme, null);
  assert.equal(etatDonnees(base, Date.now() + 9 * JOUR, d).probleme, 'retard');
  writeFileSync(join(dossier, 'bloque'), '');
  assert.throws(() => sauvegarderSiBesoin(base, MIDI, join(dossier, 'bloque')));
  assert.equal(etatDonnees(base, Date.now(), d).probleme, 'echec');
  assert.equal(a('2027-03-01T12:00:00Z'), true);
  assert.equal(etatDonnees(base, Date.now(), d).probleme, null);
});

test('les sauvegardes manuelles restent, et se suppriment une par une', () => {
  const d = join(dossier, 'manuelles');
  const base = remplie();
  for (let i = 0; i < 5; i++) sauvegarder(base, MIDI + i * 1000, d);
  sauvegarderSiBesoin(base, MIDI, d);
  assert.equal(lister(d).filter((s) => s.origine === 'manuelle').length, 5);
  supprimer('manuelle-20261220-130001.db', d);
  assert.equal(lister(d).length, 5);
  writeFileSync(join(dossier, 'secret.db'), 'x');
  for (const nom of ['../secret.db', 'absente.db', '']) assert.throws(() => supprimer(nom, d), /n’existe plus/);
  assert.ok(existsSync(join(dossier, 'secret.db')));
});

test('restauration depuis l’application : tout revient, et s’annule', async () => {
  const d = join(dossier, 'appli');
  const base = remplie();
  const contenu = () => JSON.stringify([exporter(base, 0), base.prepare('SELECT id, titre, evenement_id FROM articles ORDER BY id').all()]);
  const avant = contenu();
  sauvegarder(base, MIDI, d);
  modifierReglages(base, { motsFavoris: ['autre'] });
  publier(base, 'https://rfi.fr/3', 'Un nouveau musée ouvre ses portes à Lyon');
  base.exec('DELETE FROM favoris');
  const apres = contenu();

  // Une collecte partie avant la restauration ne doit rien écrire après.
  let repondre = () => {};
  const attente = new Promise<void>((ok) => { repondre = ok; });
  const rfi = lireSources(base).find((s) => s.cle === 'rfi')!;
  const collecte = collecterSource(base, rfi, async () => {
    await attente;
    return { inchange: false, xml: '<rss><channel><item><title>Article arrivé trop tard</title><link>https://rfi.fr/9</link></item></channel></rss>', etag: 'x', modifieHttp: null, essais: 1 };
  });
  restaurer(base, 'manuelle-20261220-130000.db', MIDI + 5000, d);
  repondre();
  await collecte;
  assert.equal(contenu(), avant);
  assert.equal(base.prepare('PRAGMA foreign_keys').get()!.foreign_keys, 1);
  assert.deepEqual(base.prepare('PRAGMA foreign_key_check').all(), []);
  assert.deepEqual(noms(d), ['avant-restauration-20261220-130005.db', 'manuelle-20261220-130000.db']);
  assert.deepEqual(readdirSync(d).filter((f) => f.includes('tmp')), []);
  assert.match(dernieres(d)[0]!, /^Restauration : réussite\. État du .* remis : 2 articles, 1 favori et 36 sources$/);

  restaurer(base, 'avant-restauration-20261220-130005.db', MIDI + 9000, d);
  assert.equal(contenu(), apres);
  writeFileSync(join(d, 'manuelle-1.db'), 'x'.repeat(5000));
  assert.throws(() => restaurer(base, 'manuelle-1.db', MIDI, d), /Le fichier est abîmé/);
  assert.deepEqual(dernieres(d), ['Restauration : échec. le fichier est abîmé']);
  assert.equal(contenu(), apres);
});

test('une sauvegarde d’une ancienne version se restaure', () => {
  const d = join(dossier, 'ancienne');
  const base = remplie();
  sauvegarder(base, MIDI, d);
  const vieille = new DatabaseSync(join(d, 'manuelle-20261220-130000.db'));
  vieille.exec('ALTER TABLE articles DROP COLUMN theme; DROP TABLE alertes_masquees');
  vieille.close();
  modifierReglages(base, { motsFavoris: ['autre'] });
  restaurer(base, 'manuelle-20261220-130000.db', MIDI, d);
  assert.deepEqual(lireReglages(base).motsFavoris, ['espace']);
  publier(base, 'https://rfi.fr/4', 'Les abeilles reviennent dans les villes');
});

test('la restauration remplace la base, et sait revenir en arrière', () => {
  const chemin = join(dossier, 'restauration', 'briefing.db');
  const copies = join(dossier, 'copies');
  const outil = (...a: string[]) => execFileSync(process.execPath, ['serveur/src/restaurer.ts', ...a],
    { env: { ...process.env, BRIEFING_BASE: chemin, BRIEFING_SAUVEGARDES: copies }, stdio: 'pipe' });
  const mots = () => {
    const b = ouvrirBase(chemin);
    const m = lireReglages(b).motsFavoris;
    b.close();
    return m;
  };
  const base = ouvrirBase(chemin);
  modifierReglages(base, { motsFavoris: ['avant'] });
  sauvegarderSiBesoin(base, MIDI, copies);
  modifierReglages(base, { motsFavoris: ['après'] });
  base.close();

  outil('remplacer', 'auto-2026-12-20-1300.db');
  assert.deepEqual(mots(), ['avant']);
  outil('revenir');
  assert.deepEqual(mots(), ['après']);
  writeFileSync(join(copies, 'abimee.db'), 'x'.repeat(5000));
  assert.throws(() => outil('remplacer', 'abimee.db'));
  assert.throws(() => outil('remplacer', '../restauration/briefing.db'));
  assert.deepEqual(mots(), ['après']);
  assert.ok(!existsSync(join(dossier, 'restauration', 'avant-restauration')));
});

test('export puis import dans une base neuve, sans doublon au deuxième import', async () => {
  const f = fichier(remplie());
  const base = ouvrirBase(':memory:');
  assert.deepEqual({ ...apercu(base, f), exporteLe: 0 }, { exporteLe: 0, sources: 1, favoris: 1, avis: 1, conservationReduite: null });
  assert.deepEqual(await importer(base, f, accepter), { ecartees: [] });
  const verifier = () => {
    assert.deepEqual([lireReglages(base).motsFavoris, lireReglages(base).nbSujets], [['espace'], 5]);
    assert.equal(lireSources(base).find((s) => s.cle === 'futura')!.active, 0);
    const perso = lireSources(base).filter((s) => s.nom === 'Mon flux');
    assert.deepEqual(perso.map((s) => s.fiable), [0], 'jamais fiable sur la foi du fichier');
    assert.deepEqual(listerFavoris(base).map((e) => e.titre), ['Un tunnel ouvre entre deux vallées']);
    assert.equal(base.prepare('SELECT count(*) AS n FROM avis').get()!.n, 1);
  };
  verifier();
  await importer(base, f, accepter);
  verifier();
  retirerFavori(base, listerFavoris(base)[0]!.favori!, true);
  await importer(base, f, accepter);
  verifier();
});

const QUADRATURE = 'https://mamot.fr/@LaQuadrature.rss';
const quadrature = (base: Base) => lireSources(base).filter((s) => s.url === QUADRATURE);
/** Base d'avant la 0.8.15 : l'adresse y est ajoutée à la main, avec d'autres réglages que ceux de départ. */
function ajouteeALaMain(chemin = ':memory:'): Base {
  const base = ouvrirBase(chemin, sourcesDepart.filter((s) => s.url !== QUADRATURE));
  ajouterSource(base, { cle: 'perso-0a1b2c3d-0000-4000-8000-000000000001', nom: 'Ma Quadrature', media: 'LaQuadrature@mamot.fr', url: QUADRATURE,
    theme: 'politique', priorite: 'haute', fiable: false, delaiMuet: 30 * JOUR });
  base.prepare('UPDATE sources SET active = 0 WHERE url = ?').run(QUADRATURE);
  enregistrer(base, quadrature(base)[0]!.id, [1, 2].map((n) => ({ guid: `${n}`, url: `https://mamot.fr/${n}`, titre: `Message inventé ${n}`, chapo: '', publieLe: Date.now() })), Date.now());
  return base;
}
const reglagesDe = (base: Base) => quadrature(base).map((s) => [s.nom, s.theme, s.priorite, s.active, s.fiable]);
const MIENS = [['Ma Quadrature', 'politique', 'haute', 0, 0]];
const messages = (base: Base) => base.prepare('SELECT id, source_id, url FROM articles ORDER BY id').all().map((a) => ({ ...a }));

test('source de départ déjà ajoutée à la main : ni doublon, ni réglage ou article perdu', () => {
  const chemin = join(dossier, 'deja', 'briefing.db');
  const ancienne = ajouteeALaMain(chemin);
  const avant = [quadrature(ancienne), messages(ancienne)];
  ancienne.close();
  for (const demarrage of ['premier', 'deuxième']) {
    const base = ouvrirBase(chemin);
    assert.deepEqual([quadrature(base), messages(base)], avant, `${demarrage} démarrage`);
    assert.equal(lireSources(base).length, sourcesDepart.length, 'les autres sources sont là');
    base.close();
  }
});

test('installation neuve : La Quadrature du Net une seule fois, normale et non fiable', () => {
  const chemin = join(dossier, 'neuve', 'briefing.db');
  for (const _ of [1, 2]) {
    const base = ouvrirBase(chemin);
    assert.deepEqual(quadrature(base).map((s) => s.cle), ['mastodon-laquadrature']);
    assert.deepEqual(reglagesDe(base), [['La Quadrature du Net', 'tech', 'normale', 1, 0]]);
    assert.equal(lireSources(base).length, sourcesDepart.length);
    base.close();
  }
});

test('import d’un export où une source de départ avait été ajoutée à la main : réglages remis, sans doublon', async () => {
  const export1 = fichier(ajouteeALaMain());
  const chemin = join(dossier, 'import-depart', 'briefing.db');
  const neuve = ouvrirBase(chemin);
  for (const essai of ['premier import', 'deuxième import']) {
    assert.equal(apercu(neuve, export1).sources, 0, essai);
    assert.deepEqual(await importer(neuve, export1, accepter), { ecartees: [] });
    assert.deepEqual(reglagesDe(neuve), MIENS, essai);
  }
  neuve.close();
  const relue = ouvrirBase(chemin);
  assert.deepEqual(reglagesDe(relue), MIENS, 'après un redémarrage');
  relue.close();
});

test('restauration d’une sauvegarde où une source de départ avait été ajoutée à la main : la même, sans doublon', () => {
  const d = join(dossier, 'restauration-depart');
  const ancienne = ajouteeALaMain();
  sauvegarder(ancienne, MIDI, d);
  const base = ouvrirBase(':memory:');
  restaurer(base, 'manuelle-20261220-130000.db', MIDI + 5000, d);
  assert.deepEqual(reglagesDe(base), MIENS);
  assert.deepEqual([quadrature(base), messages(base)], [quadrature(ancienne), messages(ancienne)]);
});

test('un favori très long ou très suivi n’empêche pas de relire l’export', async () => {
  const base = remplie();
  const lemonde = lireSources(base).find((s) => s.cle === 'lemonde')!.id;
  const T = Date.now();
  const titre = `Un phare rallumé ${'très '.repeat(1200)}`;
  enregistrer(base, lemonde, [{ guid: 'l', url: `https://lemonde.fr/${'a'.repeat(6000)}`, titre, chapo: 'b'.repeat(60_000), publieLe: T }], T);
  const suivi = publier(base, 'https://rfi.fr/suivi', 'Un volcan se réveille');
  const ajouter = base.prepare(`INSERT INTO articles (source_id, evenement_id, guid, url, titre, chapo, publie_le, collecte_le) VALUES (?, ?, ?, ?, 'Volcan', '', ?, ?)`);
  for (let i = 0; i < 600; i++) ajouter.run(lemonde, suivi, `v${i}`, `https://lemonde.fr/v${i}`, T - i * 1000, T);
  const long = Number(base.prepare("SELECT evenement_id AS e FROM articles WHERE guid = 'l'").get()!.e);
  ajouterFavori(base, long);
  ajouterFavori(base, suivi);
  donnerAvis(base, long, 1);
  const f = fichier(base);
  const neuve = ouvrirBase(':memory:');
  for (let i = 0; i < 2; i++) await importer(neuve, f, accepter);
  const favoris = listerFavoris(neuve);
  assert.equal(favoris.length, 3);
  assert.equal(neuve.prepare('SELECT count(*) AS n FROM avis').get()!.n, 2);
  const [a, b] = ['Un phare', 'Un volcan'].map((d) => favoris.find((e) => e.titre.startsWith(d) || e.titre === 'Volcan' && d === 'Un volcan')!);
  assert.deepEqual([a!.titre.length, a!.articles[0]!.chapo.length, a!.articles[0]!.url.length], [5000, 50_000, 6019]);
  assert.equal(b!.articles.length, 500);
  assert.ok(b!.articles[0]!.publieLe >= b!.articles[499]!.publieLe);
  // Dans la base d'origine, un titre raccourci reste reconnu.
  await importer(base, f, accepter);
  assert.equal(base.prepare('SELECT count(*) AS n FROM avis').get()!.n, 2);
});

test('un favori importé reste lié au sujet encore présent', async () => {
  const f = fichier(remplie());
  const base = ouvrirBase(':memory:');
  const id = publier(base, 'https://rfi.fr/1', 'Un tunnel ouvre entre deux vallées');
  await importer(base, f, accepter);
  assert.equal(listerFavoris(base)[0]!.id, id);
});

test('un fichier incorrect ou piégé ne modifie rien', async () => {
  const base = ouvrirBase(':memory:');
  const avant = JSON.stringify(exporter(base, 0));
  const pieges: ((f: Record<string, any>) => void)[] = [
    (f) => { f.application = 'autre'; }, (f) => { f.format = 2; }, (f) => { f.favoris = null; },
    (f) => { f.favoris[0].sujet.articles[0].url = 'javascript:alert(1)'; }, (f) => { f.favoris[0].sujet.articles = []; },
    (f) => { f.reglages.nbSujets = 1000; }, (f) => { f.sources[0].theme = 'x'; }, (f) => { f.avis[0].valeur = 50; },
  ];
  for (const pieger of pieges) {
    const f = fichier(remplie());
    pieger(f);
    await assert.rejects(importer(base, f, accepter), /fichier|Réglage/, String(pieger));
  }
  assert.equal(JSON.stringify(exporter(base, 0)), avant);

  const local = fichier(remplie());
  local.sources.find((s: { cle: string }) => s.cle === 'perso-1').url = 'http://192.168.0.1/rss';
  assert.deepEqual(await importer(base, local), { ecartees: ['Mon flux'] });
  assert.ok(!lireSources(base).some((s) => s.url.includes('192.168')));
});

test('chaque sauvegarde est contrôlée, et une copie abîmée est repérée', () => {
  const d = join(dossier, 'controles');
  const base = remplie();
  assert.equal(sauvegarder(base, MIDI, d), '2 articles, 1 favori et 36 sources');
  const nom = 'manuelle-20261220-130000.db';
  assert.equal(lister(d)[0]!.controle?.ok, true);
  assert.deepEqual(dernieres(d), ['Sauvegarde manuelle : réussite. 2 articles, 1 favori et 36 sources']);

  // Quelques octets changés au milieu du fichier.
  const octets = readFileSync(join(d, nom));
  octets.fill(0x5a, 4096, 4096 * 3);
  writeFileSync(join(d, nom), octets);
  assert.equal(lister(d)[0]!.controle, null, 'modifiée : à recontrôler');
  verifierSuivante(d);
  assert.equal(lister(d)[0]!.controle?.ok, false);
  assert.match(dernieres(d)[0]!, /^Vérification : échec/);
  const lignes = lireJournal(d).length;
  verifierSuivante(d);
  assert.equal(lireJournal(d).length, lignes, 'contrôlée une seule fois');
  assert.equal(verifier(nom, d).ok, false);
  assert.throws(() => restaurer(base, nom, MIDI, d));
  assert.equal(listerFavoris(base).length, 1);
});

test('une restauration dont le contenu ne correspond pas est annulée', () => {
  const d = join(dossier, 'ecart');
  const base = remplie();
  sauvegarder(base, MIDI, d);
  modifierReglages(base, { motsFavoris: ['autre'] });
  // Panne simulée : une ligne disparaît pendant la copie.
  base.exec("CREATE TRIGGER panne AFTER INSERT ON main.favoris BEGIN DELETE FROM favoris WHERE id = NEW.id; END");
  assert.throws(() => restaurer(base, 'manuelle-20261220-130000.db', MIDI, d), /ontenu différent/);
  assert.deepEqual(lireReglages(base).motsFavoris, ['autre']);
  assert.equal(listerFavoris(base).length, 1);
  assert.match(dernieres(d)[0]!, /^Restauration : échec/);
});

test('le journal reste lisible, limité et sans danger', () => {
  const d = join(dossier, 'journal');
  assert.deepEqual(lireJournal(d), []);
  noter('import', false, 'deux\nlignes\tet tabulation', d, MIDI);
  writeFileSync(join(d, FICHIER_JOURNAL), 'ligne abîmée\n2026-12-20T13:00:00Z\tmise-a-jour\tok\tVersion 0.6.2 installée\n', { flag: 'a' });
  assert.deepEqual(dernieres(d, 9), ['Mise à jour réussie. Version 0.6.2 installée', 'Import : échec. deux lignes et tabulation']);
  assert.match(journalTexte(d), /20\/12\/2026 14:00:00 \| OK \| Mise à jour réussie/);
  writeFileSync(join(d, FICHIER_JOURNAL), '2026-12-20T13:00:00Z\timport\tok\tx\n'.repeat(1300));
  noter('import', true, 'dernière', d);
  assert.ok(lireJournal(d).length <= 1000);
  assert.deepEqual(dernieres(d), ['Import : réussite. dernière']);
  assert.equal(raison(new Error('ENOSPC: no space left on device')), 'le disque de la machine est plein');
});

test('après une restauration, un appareil resté ouvert n’agit jamais sur un autre sujet', () => {
  const d = join(dossier, 'numeros');
  const base = remplie();
  sauvegarder(base, MIDI, d);
  const vieux = publier(base, 'https://rfi.fr/20', 'Une baleine remonte la Loire');
  const favori = ajouterFavori(base, vieux);
  restaurer(base, 'manuelle-20261220-130000.db', MIDI, d);
  const neuf = publier(base, 'https://rfi.fr/21', 'Séisme majeur au Chili, des morts');
  const gardes = [ajouterFavori(base, neuf), ...listerFavoris(base).map((f) => f.favori)];
  assert.ok(neuf > vieux);
  marquerLus(base, [vieux], true);
  assert.throws(() => donnerAvis(base, vieux, -1), /n’existe plus/);
  assert.throws(() => ajouterFavori(base, vieux), /n’existe plus/);
  retirerFavori(base, favori, true);
  assert.equal(listerSujets(base, { vue: 'lus', tri: 'date', theme: null, debut: 0, fin: Date.now() }, 0, 9).total, 0);
  assert.ok(!gardes.includes(favori));
  assert.equal(listerFavoris(base).length, 2);
});

test('une info importante entre dans le briefing même après la suppression d’une source', () => {
  const N = Date.parse('2026-12-29T02:00:00Z');
  const base = ouvrirBase(':memory:');
  ajouterSource(base, { cle: 'perso-x', nom: 'X', media: 'x', url: 'https://x.fr/rss', theme: 'tech', priorite: 'normale', fiable: false, delaiMuet: JOUR });
  const publierPar = (cle: string, titre: string, quand: number) => enregistrer(base, lireSources(base).find((s) => s.cle === cle)!.id,
    [{ guid: titre, url: `https://${cle}.fr/${titre.length}`, titre, chapo: `vu par ${cle}`, publieLe: quand }], quand);
  publierPar('lemonde', 'Une baleine remonte la Loire', N - HEURE);
  publierPar('perso-x', 'Un gadget connecté dévoilé', N - HEURE);
  preparer(base, N);
  supprimerSource(base, lireSources(base).find((s) => s.cle === 'perso-x')!.id);
  for (const m of ['lemonde', 'rfi', 'france24', 'lefigaro']) publierPar(m, 'Démission surprise du gouvernement norvégien', N + HEURE);
  preparer(base, N + HEURE + MINUTE);
  assert.equal(lireBriefing(base, null)!.sujets[0]!.titre, 'Démission surprise du gouvernement norvégien');
});

/** Une base et sa sauvegarde, reconnaissables à leur contenu ; `-wal` et `-shm` simulent des écritures pas encore rangées. */
function preparerRemplacement(nom: string) {
  const d = join(dossier, nom);
  mkdirSync(d);
  const chemin = join(d, 'briefing.db');
  const source = join(d, 'copie.db');
  const base = ouvrirBase(chemin);
  modifierReglages(base, { motsFavoris: ['sauvegarde'] });
  base.prepare('VACUUM INTO ?').run(source);
  modifierReglages(base, { motsFavoris: ['actuelle'] });
  base.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  base.close();
  writeFileSync(`${chemin}-wal`, '');
  writeFileSync(`${chemin}-shm`, 'actuelle');
  const lire = () => {
    if (!existsSync(chemin)) return 'ABSENTE';
    const shm = existsSync(`${chemin}-shm`) ? readFileSync(`${chemin}-shm`, 'utf8') : '';
    // Sur une copie : ouvrir la base réécrirait ces fichiers.
    fs.copyFileSync(chemin, join(d, 'lue.db'));
    const b = new DatabaseSync(join(d, 'lue.db'));
    const mot = JSON.parse(String(b.prepare("SELECT valeur FROM reglages WHERE cle = 'motsFavoris'").get()?.valeur ?? '["VIDE"]'))[0];
    b.close();
    return mot === 'actuelle' && shm !== 'actuelle' ? 'INCOMPLÈTE' : mot;
  };
  return { d, chemin, source, attente: join(d, 'avant-restauration'), lire };
}

test('remplacement coupé à n’importe quel moment : jamais de base perdue, vide ou incomplète', (t) => {
  const ecritures = ['renameSync', 'rmSync', 'writeFileSync', 'mkdirSync', 'copyFileSync', 'fsyncSync'] as const;
  let restantes = Infinity;
  for (const nom of ecritures) {
    const vraie = fs[nom] as (...a: unknown[]) => unknown;
    t.mock.method(fs, nom, (...a: unknown[]) => {
      // Courant coupé : plus aucune écriture, pas même le rattrapage.
      if (restantes-- <= 0) throw new Error('coupure');
      return vraie(...a);
    });
  }
  const couper = (apres: number, action: () => void): boolean => {
    restantes = apres;
    try {
      action();
      return false;
    } catch (e) {
      assert.equal((e as Error).message, 'coupure');
      return true;
    } finally {
      restantes = Infinity;
    }
  };
  const vus = new Set<string>();
  let n = 0;
  for (let coupe = true; coupe; n++) {
    const p = preparerRemplacement(`coupure-${n}`);
    coupe = couper(n, () => remplacer(p.chemin, p.source));
    reprendre(p.chemin);
    const resultat = p.lire();
    assert.ok(['actuelle', 'sauvegarde'].includes(resultat), `coupure après ${n} écritures : ${resultat}`);
    vus.add(resultat);
    // Une nouvelle restauration part de la base en place, et sait y revenir.
    remplacer(p.chemin, p.source);
    assert.equal(p.lire(), 'sauvegarde');
    revenir(p.chemin);
    assert.equal(p.lire(), resultat);
    assert.ok(!existsSync(p.attente));
  }
  assert.ok(n > 10);
  assert.deepEqual([...vus], ['actuelle', 'sauvegarde']);

  // Le retour lui-même peut être coupé, plusieurs fois.
  n = 0;
  for (let coupe = true; coupe; n++) {
    const p = preparerRemplacement(`retour-${n}`);
    remplacer(p.chemin, p.source);
    coupe = couper(n, () => revenir(p.chemin));
    if (coupe && n > 0) couper(1, () => reprendre(p.chemin));
    const commence = n > 0;
    reprendre(p.chemin);
    assert.equal(p.lire(), commence ? 'actuelle' : 'sauvegarde', `retour coupé après ${n} écritures`);
  }
});

test('reste d’une restauration : ni base effacée, ni vieille base remise', () => {
  // Dossier créé, rien encore déplacé.
  const vide = preparerRemplacement('reste-vide');
  mkdirSync(vide.attente);
  revenir(vide.chemin);
  assert.equal(vide.lire(), 'actuelle');

  // Restauration réussie par une ancienne version, dont le reste n'a pas été retiré.
  const vieux = preparerRemplacement('reste-vieux');
  mkdirSync(vieux.attente);
  writeFileSync(join(vieux.attente, 'briefing.db'), 'vieille base');
  assert.equal(reprendre(vieux.chemin), false);
  writeFileSync(join(vieux.d, 'abimee.db'), 'x'.repeat(5000));
  assert.throws(() => remplacer(vieux.chemin, join(vieux.d, 'abimee.db')));
  revenir(vieux.chemin);
  assert.equal(vieux.lire(), 'actuelle');

  // L'application démarre sur la base restaurée : elle ne la remet pas en cause, et le retour reste possible.
  const p = preparerRemplacement('demarrage');
  remplacer(p.chemin, p.source);
  assert.equal(reprendre(p.chemin), false);
  assert.equal(p.lire(), 'sauvegarde');
  revenir(p.chemin);
  assert.equal(p.lire(), 'actuelle');
  terminer(p.chemin);
  assert.equal(p.lire(), 'actuelle');

  // Coupée avec un ancien outil, sans repère : la base manque, elle est remise.
  const ancien = preparerRemplacement('sans-repere');
  mkdirSync(ancien.attente);
  for (const f of ['', '-wal', '-shm']) fs.renameSync(ancien.chemin + f, join(ancien.attente, `briefing.db${f}`));
  assert.equal(reprendre(ancien.chemin), true);
  assert.equal(ancien.lire(), 'actuelle');
});
