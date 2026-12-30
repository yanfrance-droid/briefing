import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test, type TestContext } from 'node:test';
import { chercherUrgences, creerPassages, lireAlertes, servicesMuets } from '../src/alertes.ts';
import { lireSources, ouvrirBase, purger, type Base } from '../src/base.ts';
import { lireBriefing, preparer } from '../src/briefing.ts';
import { collecterEcheances, enregistrer } from '../src/collecte.ts';
import { HEURE, JOUR, MINUTE } from '../src/config.ts';
import { etatSource } from '../src/etat.ts';
import { lister, marquerLus } from '../src/evenements.ts';
import { lireJournal } from '../src/journal.ts';
import { modifierReglages } from '../src/reglages.ts';
import { sauvegarderSiBesoin } from '../src/sauvegarde.ts';
import { oublier, surveiller } from '../src/surveillance.ts';

const racine = mkdtempSync(join(tmpdir(), 'briefing-horloge-'));
after(() => rmSync(racine, { recursive: true, force: true }));
const T = Date.parse('2026-12-29T12:00:00Z');
const VRAI = '2026-12-29';
/** Fixe l'heure de la machine. */
function regler(t: TestContext) {
  let heure = T;
  t.mock.method(Date, 'now', () => heure);
  return (h: number) => { heure = h; };
}
function publier(base: Base, cle: string, titre: string, publieLe: number, collecte: number): void {
  const url = `https://${cle}.fr/${titre.length}-${publieLe}`;
  enregistrer(base, lireSources(base).find((s) => s.cle === cle)!.id, [{ guid: url, url, titre, chapo: `Vu par ${cle}`, publieLe }], collecte);
}
const vide = async () => ({ inchange: true, xml: '', etag: null, modifieHttp: null, essais: 1 });

for (const [nom, avance] of [['30 jours', 30 * JOUR], ['un an', 365 * JOUR]] as const) {
  test(`horloge en avance de ${nom}, puis corrigée : tout reprend`, async (t) => {
    const regle = regler(t);
    const base = ouvrirBase(':memory:');
    const d = join(racine, nom.replace(' ', '-'));
    publier(base, 'rfi', 'Un phare rallumé à Portbrume', T - HEURE, T);

    regle(T + avance);
    publier(base, 'lemonde', 'Un article sans date', T + avance, T + avance);
    assert.ok(await collecterEcheances(base, false, vide) > 0);
    preparer(base);
    assert.equal(sauvegarderSiBesoin(base, T + avance, d), true);
    assert.equal(purger(base), 0, 'rien n’est effacé trop tôt');

    regle(T);
    assert.ok(await collecterEcheances(base, false, vide) > 0, 'la collecte n’attend pas la date fausse');
    assert.equal(await collecterEcheances(base, false, vide), 0, 'puis reprend son rythme');
    assert.ok(lireSources(base).every((s) => etatSource(s, T) !== 'muette' || s.dernier_article === null));
    assert.equal(lireBriefing(base, null), null, 'le briefing du futur n’est pas montré');
    preparer(base);
    const b = lireBriefing(base, null)!;
    assert.deepEqual([b.jour, b.suivant, b.sujets[0]!.titre], [VRAI, null, 'Un phare rallumé à Portbrume']);
    assert.equal(sauvegarderSiBesoin(base, T, d), true, 'la sauvegarde automatique reprend');
    assert.equal(sauvegarderSiBesoin(base, T + MINUTE, d), false);
    assert.equal(readdirSync(d).filter((f) => f.endsWith('.db')).length, 2);

    const liste = (tri: 'importance' | 'date') => lister(base, { vue: 'fil', tri, theme: null, debut: T - JOUR, fin: Number.MAX_SAFE_INTEGER }, 0, 9, T);
    for (const tri of ['importance', 'date'] as const) {
      assert.deepEqual(liste(tri).evenements.map((e) => e.titre), ['Un phare rallumé à Portbrume', 'Un article sans date'], tri);
    }
    assert.equal(liste('date').nouveaux, 0, 'un article du futur ne paraît pas toujours nouveau');

    // Le jour venu, le briefing préparé en avance est refait.
    const plusTard = T + avance;
    regle(plusTard);
    publier(base, 'rfi', 'Une vraie nouvelle de ce jour-là', plusTard - HEURE, plusTard);
    preparer(base);
    assert.ok(lireBriefing(base, null)!.sujets.some((s) => s.titre === 'Une vraie nouvelle de ce jour-là'));
    const prepare = lireBriefing(base, null)!.prepareLe;
    regle(plusTard + MINUTE);
    preparer(base);
    assert.equal(lireBriefing(base, null)!.prepareLe, prepare, 'une seule fois');
  });
}

test('horloge en avance, puis corrigée : les alertes reprennent', async (t) => {
  const regle = regler(t);
  const base = ouvrirBase(':memory:');
  let appels = 0;
  const passage = creerPassages(base, async () => { appels++; });
  const seisme = (h: number) => { for (const m of ['lemonde', 'rfi', 'france24', 'lefigaro']) publier(base, m, 'Séisme majeur au Chili : au moins 300 morts', h - MINUTE, h); };
  regle(T + 30 * JOUR);
  await passage(T + 30 * JOUR);
  seisme(T + 30 * JOUR);
  chercherUrgences(base, T + 30 * JOUR);
  assert.equal(lireAlertes(base, T + 30 * JOUR).alertes.length, 1);
  regle(T);
  await passage(T);
  assert.equal(appels, 2, 'les services officiels sont interrogés aussitôt');
  assert.deepEqual(lireAlertes(base, T).alertes, [], 'une alerte du futur ne reste pas affichée un mois');
  seisme(T);
  chercherUrgences(base, T);
  assert.equal(lireAlertes(base, T).alertes[0]?.niveau, 3, 'une vraie alerte passe');

  modifierReglages(base, { lieux: [{ code: '1', nom: 'Villeneuve', codePostal: '1', departement: 'Ain', codeDepartement: '01', codeRegion: '1' }] });
  base.prepare('INSERT INTO alertes (source, contenu, le) VALUES (?, ?, ?)').run('meteo', '[]', T + 30 * JOUR);
  assert.deepEqual(servicesMuets(base, T), [], 'le temps d’un premier essai');
  assert.deepEqual(servicesMuets(base, T + HEURE).map((m) => m.service), ['meteo', 'crues'], 'un service sans vraie réponse est ensuite signalé');
});

test('le recul de l’horloge est noté une fois, même après un redémarrage', () => {
  const base = ouvrirBase(':memory:');
  const d = join(racine, 'journal');
  const controle = (maintenant: number) => surveiller(base, { maintenant, demarrage: T, dossier: d, libre: () => 50e9 });
  const horloge = () => lireJournal(d).filter((l) => l.code === 'horloge').map((l) => l.detail);
  oublier();
  controle(T);
  controle(T - 5 * MINUTE);
  assert.deepEqual(horloge(), [], 'une petite mise à l’heure est normale');
  controle(T + 30 * JOUR);
  controle(T);
  controle(T + MINUTE);
  assert.deepEqual(horloge(), ['L’heure de la machine a reculé de 30 jours. Vérifier son réglage']);
  oublier();
  controle(T - 3 * JOUR);
  assert.equal(horloge().length, 2);
});

test('horloge en retard au démarrage : aucune donnée n’est perdue', (t) => {
  const regle = regler(t);
  const base = ouvrirBase(':memory:');
  publier(base, 'rfi', 'Un phare rallumé à Portbrume', T - HEURE, T);
  marquerLus(base, [Number(base.prepare('SELECT id FROM evenements').get()!.id)], true, T);
  preparer(base);
  const contenu = () => JSON.stringify(['articles', 'etats', 'briefings'].map((x) => base.prepare(`SELECT * FROM ${x}`).all()));
  const avant = contenu();
  regle(T - 20 * JOUR);
  assert.equal(purger(base), 0);
  preparer(base);
  lireBriefing(base, null);
  regle(T);
  preparer(base);
  assert.equal(contenu(), avant);
});
