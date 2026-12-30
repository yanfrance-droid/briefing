import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
import { lireReglages, modifierReglages } from '../src/reglages.ts';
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
  assert.match(dernieres(d)[0]!, /^Restauration : réussite\. État du .* remis : 2 articles, 1 favori et 35 sources$/);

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
  assert.equal(sauvegarder(base, MIDI, d), '2 articles, 1 favori et 35 sources');
  const nom = 'manuelle-20261220-130000.db';
  assert.equal(lister(d)[0]!.controle?.ok, true);
  assert.deepEqual(dernieres(d), ['Sauvegarde manuelle : réussite. 2 articles, 1 favori et 35 sources']);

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
