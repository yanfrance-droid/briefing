import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { lireSources, ouvrirBase, type Base } from '../src/base.ts';
import { enregistrer } from '../src/collecte.ts';
import { HEURE, JOUR } from '../src/config.ts';
import { apercu, exporter, importer } from '../src/echange.ts';
import { ajouterFavori, donnerAvis, listerFavoris, retirerFavori } from '../src/evenements.ts';
import { lireReglages, modifierReglages } from '../src/reglages.ts';
import { etatDonnees, sauvegarderSiBesoin, verifierBase } from '../src/sauvegarde.ts';

const dossier = mkdtempSync(join(tmpdir(), 'briefing-'));
after(() => rmSync(dossier, { recursive: true, force: true }));
const MIDI = Date.parse('2026-12-20T12:00:00Z');
const accepter = async (url: string) => url;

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

test('une sauvegarde par jour, 7 gardées, état affiché', () => {
  const d = join(dossier, 'auto');
  const base = remplie();
  assert.equal(sauvegarderSiBesoin(base, Date.parse('2026-12-20T01:00:00Z'), d), false, 'pas avant 3 h 30');
  assert.equal(etatDonnees(MIDI, d).derniere, null);
  for (let j = 0; j < 9; j++) assert.equal(sauvegarderSiBesoin(base, MIDI + j * JOUR, d), true);
  assert.equal(sauvegarderSiBesoin(base, MIDI + 8 * JOUR + HEURE, d), false, 'déjà faite aujourd’hui');
  assert.deepEqual(readdirSync(d), [22, 23, 24, 25, 26, 27, 28].map((j) => `auto-2026-12-${j}.db`));
  verifierBase(join(d, 'auto-2026-12-28.db'));
  assert.equal(etatDonnees(Date.now(), d).probleme, null);
  assert.equal(etatDonnees(Date.now() + 2 * JOUR, d).probleme, 'retard');

  writeFileSync(join(dossier, 'bloque'), '');
  assert.throws(() => sauvegarderSiBesoin(base, MIDI, join(dossier, 'bloque')));
  assert.equal(etatDonnees(Date.now(), d).probleme, 'echec');
  assert.equal(sauvegarderSiBesoin(base, MIDI + 10 * JOUR, d), true);
  assert.equal(etatDonnees(Date.now(), d).probleme, null);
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

  outil('remplacer', 'auto-2026-12-20.db');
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
