import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chercherUrgences, creerTest, devenuUrgent, lireAlertes, lireCrues, lireVigilances, masquer } from '../src/alertes.ts';
import { lireSources, ouvrirBase, type Base } from '../src/base.ts';
import { enregistrer } from '../src/collecte.ts';
import { HEURE, JOUR, MINUTE } from '../src/config.ts';
import { DEFAUTS, modifierReglages } from '../src/reglages.ts';

const T = Date.parse('2026-12-29T16:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();
let numero = 0;
function bulletin(zones: string[], type: number, niveau: number, plus: { envoi?: number; debut?: number; fin?: number; ref?: string; levee?: boolean } = {}) {
  const envoi = plus.envoi ?? T;
  const info = (language: string, instruction: string) => ({
    language, instruction, event: 'Vigilance', onset: iso(plus.debut ?? envoi), expires: iso(plus.fin ?? envoi + 8 * HEURE),
    responseType: [plus.levee ? 'AllClear' : 'Monitor'], area: zones.map((areaDesc) => ({ areaDesc })),
    parameter: [{ valueName: 'awareness_level', value: `${niveau + 1}; couleur; x` }, { valueName: 'awareness_type', value: `${type}; x` }],
  });
  return { alert: { identifier: `id${++numero}`, sent: iso(envoi), msgType: 'Alert', status: 'Actual', references: plus.ref, info: [info('en-GB', 'Careful'), info('fr-FR', 'Restez chez vous')] } };
}
const flux = (...warnings: unknown[]) => JSON.stringify({ warnings });
const poser = (base: Base, source: string, contenu: unknown, le = T) =>
  base.prepare('INSERT OR REPLACE INTO alertes VALUES (?, ?, ?)').run(source, JSON.stringify(contenu), le);
const lieu = (nom: string, departement: string, codeDepartement: string) => ({ code: '1', nom, codePostal: '1', departement, codeDepartement, codeRegion: '1' });

test('vigilance : seulement les départements choisis, la plus grave d’abord', () => {
  const base = ouvrirBase(':memory:');
  poser(base, 'meteo', lireVigilances(flux(bulletin(['Hautes Alpes', 'Isère'], 1, 1), bulletin(['Hautes Alpes'], 3, 3), bulletin(['Isère'], 9, 2))));
  assert.deepEqual(lireAlertes(base, T), { alertes: [], verifieLe: null }, 'rien sans lieu choisi');
  modifierReglages(base, { lieux: [lieu('Gap', 'Hautes-Alpes', '05')] });
  const { alertes } = lireAlertes(base, T);
  assert.deepEqual(alertes.map((a) => [a.titre, a.niveau, a.lieu, a.conseil]), [
    ['Orages', 3, 'Hautes-Alpes', 'Restez chez vous'], ['Vent violent', 1, 'Hautes-Alpes', 'Restez chez vous']]);
  assert.equal(lireAlertes(base, T + 9 * HEURE).alertes.length, 0, 'une alerte terminée disparaît, même sans réseau');
  modifierReglages(base, { alerteMeteo: false });
  assert.equal(lireAlertes(base, T).alertes.length, 0);
});

test('vigilance : un bulletin plus récent remplace ou lève le précédent', () => {
  const ancien = bulletin(['Gard'], 1, 3);
  const niveaux = (...w: unknown[]) => lireVigilances(flux(...w)).map((v) => v.niveau);
  assert.deepEqual(niveaux(ancien, bulletin(['Gard'], 1, 1, { envoi: T + HEURE })), [1]);
  assert.deepEqual(niveaux(ancien, bulletin(['Gard'], 1, 0, { envoi: T + HEURE, levee: true })), []);
  assert.deepEqual(niveaux(ancien, bulletin(['Var'], 1, 2, { ref: `x,${ancien.alert.identifier},y` })), [2]);
  // Levée pour ce soir et alerte pour demain partent ensemble : l'alerte de demain reste.
  assert.deepEqual(niveaux(bulletin(['Gard'], 1, 0, { levee: true }), bulletin(['Gard'], 1, 2, { debut: T + 8 * HEURE, fin: T + 32 * HEURE })), [2]);
  assert.deepEqual(niveaux({ alert: { ...ancien.alert, info: [{ language: 'fr-FR', event: 'x' }] } }), [], 'bulletin sans zone');
  assert.throws(() => lireVigilances('{"erreur":1}'));
});

test('crues : cours d’eau du département, réunis en une alerte', () => {
  const item = (nom: string, couleur: string, code: string) => `<item><title>${nom} : ${couleur}</title><link>http://x.fr/b.php?CdEntVigiCru=1#${code}</link></item>`;
  const crues = lireCrues(`<rss><channel>${item('L&apos;Hem', 'orange', 'AP1')}${item('Liane', 'jaune', 'AP2')}${item('Isère', 'rouge', 'AP3')}</channel></rss>`);
  assert.deepEqual(crues.map((c) => [c.nom, c.niveau]), [['L\'Hem', 2], ['Liane', 1], ['Isère', 3]]);
  assert.throws(() => lireCrues('<html>panne</html>'));
  const base = ouvrirBase(':memory:');
  modifierReglages(base, { lieux: [lieu('Calais', 'Pas-de-Calais', '62')] });
  poser(base, 'meteo', lireVigilances(flux(bulletin(['Pas-de-Calais'], 12, 2))));
  assert.deepEqual(lireAlertes(base, T).alertes.map((a) => a.type), ['crues'], 'Météo-France suffit si Vigicrues ne répond pas');
  poser(base, 'crues', crues.map((c) => ({ ...c, departements: [c.code === 'AP3' ? '38' : '62'] })));
  assert.deepEqual(lireAlertes(base, T).alertes.map((a) => [a.niveau, a.detail]), [[2, 'Cours d’eau : L\'Hem, Liane']]);
  assert.deepEqual(lireAlertes(base, T).alertes.map((a) => [a.debut, a.fin]), [[T, T + 8 * HEURE]], 'heures du bulletin officiel');
  poser(base, 'meteo', []);
  assert.deepEqual(lireAlertes(base, T).alertes.map((a) => [a.debut, a.fin]), [[null, null]]);
});

test('une alerte masquée revient si elle s’aggrave ou après une journée d’absence', () => {
  const base = ouvrirBase(':memory:');
  modifierReglages(base, { lieux: [lieu('Nîmes', 'Gard', '30')] });
  const vigilance = (niveau: number, envoi = T) => poser(base, 'meteo', lireVigilances(flux(bulletin(['Gard'], 1, niveau, { envoi, fin: envoi + 30 * HEURE }))));
  const nombre = (quand = T) => lireAlertes(base, quand).alertes.length;
  vigilance(2);
  masquer(base, 'meteo:30:Vent violent', T);
  assert.equal(nombre(), 0);
  vigilance(3, T + HEURE);
  assert.equal(nombre(T + HEURE), 1, 'orange puis rouge');
  masquer(base, 'meteo:30:Vent violent', T + HEURE);
  vigilance(3, T + 5 * JOUR);
  masquer(base, 'autre', T + 5 * JOUR);
  assert.equal(nombre(T + 5 * JOUR), 1, 'nouvel épisode');
});

const article = (media: string, titre: string, minutes: number, chapo = media) => ({ media, titre, chapo, publieLe: T + minutes * MINUTE });

test('urgence : trois médias en trente minutes et un sujet grave', () => {
  const urgent = (...a: ReturnType<typeof article>[]) => devenuUrgent(a, DEFAUTS.motsUrgents);
  assert.equal(urgent(article('a', 'Séisme au Chili', 0), article('b', 'Fort séisme au Chili', 10), article('c', 'Chili : la terre tremble', 25)), T + 25 * MINUTE);
  assert.equal(urgent(article('a', 'Séisme au Chili', 0), article('b', 'Fort séisme au Chili', 10), article('c', 'Chili', 45)), null, 'trop étalé');
  assert.equal(urgent(article('a', 'Les patrons auditionnés', 0), article('b', 'Audition', 1), article('c', 'Audition', 2)), null, 'pas grave');
  assert.equal(urgent(article('a', 'Explosion des prix', 0), article('b', 'Les prix flambent', 1), article('c', 'Inflation', 2)), null, 'un seul titre avec le mot');
  assert.equal(urgent(article('a', 'Attentat de 2015 : le procès', 0), article('b', 'Procès de l’attentat', 1), article('c', 'Procès', 2)), null, 'après coup');
  assert.equal(urgent(article('a', 'Séisme au Chili', 0, 'AFP'), article('b', 'Séisme au Chili', 1, 'AFP'), article('c', 'Séisme au Chili', 2, 'AFP')), null, 'même dépêche');
});

test('une urgence est trouvée dans les articles collectés, puis expire', () => {
  const base = ouvrirBase(':memory:');
  for (const [i, cle] of ['lemonde', 'rfi', 'france24'].entries()) {
    const url = `https://${cle}.fr/x.html`;
    enregistrer(base, lireSources(base).find((s) => s.cle === cle)!.id,
      [{ guid: url, url, titre: `Séisme majeur au Chili, ${['Santiago', 'Valparaiso', 'Iquique'][i]} touchée`, chapo: '', publieLe: T + i * MINUTE }], T + i * MINUTE);
  }
  chercherUrgences(base, T + 5 * MINUTE);
  chercherUrgences(base, T + 6 * MINUTE);
  const { alertes } = lireAlertes(base, T + 6 * MINUTE);
  assert.equal(alertes.length, 1);
  assert.ok(alertes[0]!.type === 'actu' && alertes[0]!.evenement);
  assert.equal(lireAlertes(base, T + 7 * HEURE).alertes.length, 0);
});

test('l’alerte de test est annoncée comme telle et disparaît seule', () => {
  const base = ouvrirBase(':memory:');
  creerTest(base, T);
  const [a] = lireAlertes(base, T).alertes;
  assert.match(a!.titre, /^TEST/);
  assert.equal(lireAlertes(base, T + 11 * MINUTE).alertes.length, 0);
  masquer(base, a!.cle, T);
  assert.equal(lireAlertes(base, T).alertes.length, 0);
});
