import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { periode } from '../../interface/src/periode.ts';
import { generation, lireSources, ouvrirBase, type Base } from '../src/base.ts';
import { HEURE, JOUR, MINUTE } from '../src/config.ts';
import { lireJournal, noter, raisonReseau } from '../src/journal.ts';
import { modifierReglages } from '../src/reglages.ts';
import { lireProblemes, noterDemarrage, oublier, surveiller } from '../src/surveillance.ts';

const racine = mkdtempSync(join(tmpdir(), 'briefing-surveillance-'));
after(() => rmSync(racine, { recursive: true, force: true }));
const T = Date.parse('2026-12-29T16:00:00Z');
let numero = 0;
let dossier = '';
beforeEach(() => {
  dossier = join(racine, String(++numero));
  oublier();
});
const lignes = () => lireJournal(dossier).map((l) => `${l.titre}. ${l.detail}`);
const options = (maintenant = T, libre = 50e9) => ({ maintenant, demarrage: T - JOUR, dossier, libre: () => libre });
const pannes = (base: Base, ids: number[], echecs: number, dernier = T - 3 * HEURE) => {
  for (const id of ids) {
    base.prepare('UPDATE sources SET echecs = ?, dernier_succes = ?, dernier_article = ?, derniere_erreur = ? WHERE id = ?')
      .run(echecs, dernier, T, echecs ? 'HTTP 503' : null, id);
  }
};

test('source : la panne puis le retour sont notés une seule fois', () => {
  const base = ouvrirBase(':memory:');
  const [s] = lireSources(base);
  pannes(base, [s!.id], 2);
  surveiller(base, options());
  assert.deepEqual(lignes(), [], 'un raté isolé n’est pas noté');
  assert.deepEqual(lireProblemes(base, options()), []);
  pannes(base, [s!.id], 3);
  surveiller(base, options());
  surveiller(base, options(T + MINUTE));
  assert.deepEqual(lignes(), [`Source en panne. ${s!.nom} : le site est en panne (503)`]);
  assert.deepEqual(lireProblemes(base, options()), [{ titre: `Source en panne : ${s!.nom}`, detail: 'Sans réponse depuis 3 h : le site est en panne (503)' }]);

  oublier();
  surveiller(base, options(T + 2 * MINUTE));
  assert.equal(lignes().length, 1, 'un redémarrage ne répète pas la panne');
  pannes(base, [s!.id], 0, T + HEURE);
  surveiller(base, options(T + HEURE));
  assert.equal(lignes()[0], `Source rétablie. ${s!.nom}, après 4 h sans réponse`);

  pannes(base, [s!.id], 3);
  surveiller(base, options(T + 2 * HEURE));
  base.prepare('UPDATE sources SET active = 0 WHERE id = ?').run(s!.id);
  surveiller(base, options(T + 3 * HEURE));
  assert.match(lignes()[0]!, /^Source en panne/, 'une source en pause n’est pas dite rétablie');
});

test('connexion coupée : une ligne pour toutes les sources', () => {
  const base = ouvrirBase(':memory:');
  const ids = lireSources(base).filter((s) => s.active).map((s) => s.id).slice(0, 12);
  surveiller(base, options());
  pannes(base, ids, 3);
  surveiller(base, options());
  assert.equal(lignes().length, 1);
  assert.match(lignes()[0]!, /^Source en panne\. 12 à la fois, connexion Internet/);
  assert.deepEqual(lireProblemes(base, options()).map((p) => p.titre), ['12 sources en panne']);
  oublier();
  surveiller(base, options());
  assert.equal(lignes().length, 1);
  pannes(base, ids, 0);
  surveiller(base, options(T + HEURE));
  assert.match(lignes()[0]!, /^Source rétablie\. 12 à la fois/);
});

test('vigilances et disque', () => {
  const base = ouvrirBase(':memory:');
  const poser = (le: number) => ['meteo', 'crues'].forEach((s) => base.prepare('INSERT OR REPLACE INTO alertes VALUES (?, ?, ?)').run(s, '[]', le));
  assert.deepEqual(lireProblemes(base, options()), [], 'sans ville, rien n’est attendu');
  modifierReglages(base, { lieux: [{ code: '1', nom: 'Nîmes', codePostal: '30000', departement: 'Gard', codeDepartement: '30', codeRegion: '76' }] });
  poser(T - 30 * MINUTE);
  assert.deepEqual(lireProblemes(base, options()), []);
  poser(T - HEURE);
  assert.deepEqual(lireProblemes(base, { ...options(), demarrage: T - MINUTE }), [], 'laisser le temps d’un essai après un arrêt');
  surveiller(base, options());
  assert.deepEqual(lignes().sort(), ['Crues injoignables. Vigicrues', 'Météo injoignable. Vigilance météo']);
  poser(T + MINUTE);
  surveiller(base, options(T + 2 * MINUTE, 0.9e9));
  assert.equal(lignes().filter((l) => /rétablie/.test(l)).length, 2);
  assert.match(lignes().find((l) => /^Disque/.test(l))!, /Il reste 900 Mo/);
  const total = lignes().length;
  surveiller(base, options(T + 3 * MINUTE, 1.1e9));
  assert.equal(lignes().length, total, 'pas d’aller-retour autour du seuil');
  surveiller(base, options(T + 4 * MINUTE, 2e9));
  assert.match(lignes()[0]!, /^Espace disque suffisant/);
});

test('démarrages, arrêt anormal et erreurs répétées', () => {
  noterDemarrage(dossier, T);
  noter('arret', true, 'Arrêt demandé', dossier, T + HEURE);
  noterDemarrage(dossier, T + 2 * HEURE);
  assert.equal(lireJournal(dossier).filter((l) => !l.ok).length, 0);
  noterDemarrage(dossier, T + 3 * HEURE);
  assert.equal(lireJournal(dossier)[1]!.titre, 'Arrêt anormal');

  for (let i = 0; i < 40; i++) noter('erreur', false, 'Collecte : raté', dossier, T + 4 * HEURE + i * MINUTE);
  const [l, suivante] = lireJournal(dossier);
  assert.deepEqual([l!.fois, l!.depuis, l!.le, l!.genre], [40, T + 4 * HEURE, T + 4 * HEURE + 39 * MINUTE, 'systeme']);
  assert.notEqual(suivante!.code, 'erreur');
  noter('erreur', false, 'autre', dossier, T + 5 * HEURE);
  assert.equal(lireJournal(dossier)[0]!.fois, 1);
  noter('sauvegarde-manuelle', true, 'pareil', dossier, T);
  noter('sauvegarde-manuelle', true, 'pareil', dossier, T);
  assert.equal(lireJournal(dossier).filter((x) => x.code === 'sauvegarde-manuelle').length, 2, 'les réussites restent séparées');
});

test('heures des vigilances', () => {
  const le = (jour: number, heure = 0) => new Date(2026, 11, jour, heure).getTime();
  const soir = le(29, 21);
  assert.equal(periode(le(30), le(31), soir), 'demain, toute la journée');
  assert.equal(periode(le(29, 16), le(31), soir), 'jusqu’à demain soir minuit');
  assert.equal(periode(le(29, 16), le(30), soir), 'jusqu’à ce soir minuit');
  assert.equal(periode(le(29, 16), le(29, 23), soir), 'jusqu’à 23 h');
  assert.equal(periode(le(30, 6), le(30, 18), soir), 'demain, de 6 h à 18 h');
  assert.equal(periode(le(30, 6), le(31), soir), 'demain, de 6 h à minuit');
  assert.equal(periode(le(30), le(32), soir), 'de demain à jeudi 31 inclus');
  assert.equal(periode(le(29, 23), le(30, 6), soir), 'd’aujourd’hui 23 h à demain 6 h');
  assert.equal(periode(null, null, soir), '');
});

test('raisons de panne en français', () => {
  assert.equal(raisonReseau('HTTP 403'), 'le site refuse l’accès (403)');
  assert.equal(raisonReseau('fetch failed (ENOTFOUND)'), 'adresse introuvable, ou connexion Internet coupée');
  assert.equal(raisonReseau('The operation was aborted due to timeout'), 'le site ne répond pas');
  assert.equal(raisonReseau('fetch failed (bad port)'), 'le site est injoignable');
  assert.equal(raisonReseau('Flux illisible'), 'Flux illisible');
});

test('juste après une restauration, les vigilances anciennes ne sont pas une panne', () => {
  const base = ouvrirBase(':memory:');
  modifierReglages(base, { lieux: [{ code: '1', nom: 'V', codePostal: '1', departement: 'Brume', codeDepartement: '99', codeRegion: '1' }] });
  for (const s of ['meteo', 'crues']) base.prepare('INSERT INTO alertes VALUES (?, ?, ?)').run(s, '[]', T - 5 * HEURE);
  assert.equal(lireProblemes(base, options()).length, 2);
  generation.le = T;
  assert.deepEqual(lireProblemes(base, options(T + MINUTE)), []);
  assert.equal(lireProblemes(base, options(T + HEURE)).length, 2, 'une vraie panne reste signalée');
  generation.le = 0;
});
