import assert from 'node:assert/strict';
import dns from 'node:dns/promises';
import { readFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { test, type TestContext } from 'node:test';
import { actualiserOfficielles, chercherUrgences, creerPassages, creerTest, lireAlertes, lireCrues, lireBulletins, masquer, servicesMuets } from '../src/alertes.ts';
import { lireSources, ouvrirBase, type Base } from '../src/base.ts';
import { enregistrer } from '../src/collecte.ts';
import { HEURE, JOUR, MINUTE } from '../src/config.ts';
import { marquerLus } from '../src/evenements.ts';
import { DEFAUTS, lireReglages, modifierReglages } from '../src/reglages.ts';
import { devenuImportant, devenuUrgent } from '../src/urgences.ts';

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
const lireVigilances = (json: string) => lireBulletins(json).vigilances;
const flux = (...warnings: unknown[]) => JSON.stringify({ warnings });
const poser = (base: Base, source: string, contenu: unknown, le = T) =>
  base.prepare('INSERT OR REPLACE INTO alertes VALUES (?, ?, ?)').run(source, JSON.stringify(contenu), le);
const lieu = (nom: string, departement: string, codeDepartement: string) => ({ code: '1', nom, codePostal: '1', departement, codeDepartement, codeRegion: '1' });

test('vigilance : seulement les départements choisis, la plus grave d’abord', () => {
  const base = ouvrirBase(':memory:');
  poser(base, 'meteo', lireVigilances(flux(bulletin(['Hautes Alpes', 'Isère'], 1, 1), bulletin(['Hautes Alpes'], 3, 3), bulletin(['Isère'], 9, 2))));
  assert.deepEqual(lireAlertes(base, T), { alertes: [], muets: [], incertains: [], verifieLe: null }, 'rien sans lieu choisi');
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
  modifierReglages(base, { lieux: [lieu('Blois', 'Loir-et-Cher', '41')] });
  poser(base, 'meteo', lireVigilances(flux(bulletin(['Loir-et-Cher'], 12, 2))));
  assert.deepEqual(lireAlertes(base, T).alertes.map((a) => a.type), ['crues'], 'Météo-France suffit si Vigicrues ne répond pas');
  poser(base, 'crues', crues.map((c) => ({ ...c, departements: [c.code === 'AP3' ? '38' : '41'] })));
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
  assert.equal(nombre(T + 5 * JOUR), 1, 'nouvel épisode');
});

const article = (media: string, titre: string, minutes: number, chapo = media) => ({ media, titre, chapo, publieLe: T + minutes * MINUTE });

test('urgence : trois médias en trois heures et un sujet grave', () => {
  const urgent = (...a: ReturnType<typeof article>[]) => devenuUrgent(a, DEFAUTS.motsUrgents)?.debut ?? null;
  assert.equal(urgent(article('a', 'Séisme au Chili', 0), article('b', 'Fort séisme au Chili', 10), article('c', 'Chili : la terre tremble', 25)), T + 25 * MINUTE);
  assert.equal(urgent(article('a', 'Séisme au Chili', 0), article('b', 'Fort séisme au Chili', 10), article('c', 'Chili', 200)), null, 'trop étalé');
  assert.equal(urgent(article('a', 'Fort séisme au Chili', 0), article('b', 'Séisme au Chili : 9 morts', 900), article('c', 'Chili : 9 morts', 910), article('d', 'Séisme au Chili', 920)), null, 'annoncé la veille');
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

test('une alerte masquée ne cache pas l’épisode suivant, même des mois plus tard', () => {
  const base = ouvrirBase(':memory:');
  modifierReglages(base, { lieux: [lieu('Nîmes', 'Gard', '30')] });
  const vigilance = (niveau: number, envoi: number) => poser(base, 'meteo', lireVigilances(flux(bulletin(['Gard'], 1, niveau, { envoi, fin: envoi + 8 * HEURE }))), envoi);
  const graves = (quand: number) => lireAlertes(base, quand).alertes.filter((a) => a.niveau > 1).length;
  vigilance(2, T);
  masquer(base, 'meteo:30:Vent violent', T);
  for (let h = 0; h < 8; h++) assert.equal(graves(T + h * HEURE), 0, 'reste masquée pendant tout l’épisode');
  for (const jours of [1, 60, 300]) {
    vigilance(2, T + jours * JOUR);
    assert.equal(graves(T + jours * JOUR), 1, `nouvelle tempête ${jours} jours après`);
    masquer(base, 'meteo:30:Vent violent', T + jours * JOUR);
  }
  vigilance(1, T + 300 * JOUR + HEURE);
  assert.equal(graves(T + 300 * JOUR + HEURE), 0);
  vigilance(2, T + 300 * JOUR + 2 * HEURE);
  assert.equal(graves(T + 300 * JOUR + 2 * HEURE), 1, 'orange, jaune puis de nouveau orange');
});

test('un service officiel muet est signalé, sauf s’il est coupé dans les réglages', () => {
  const base = ouvrirBase(':memory:');
  modifierReglages(base, { lieux: [lieu('Nîmes', 'Gard', '30')] });
  poser(base, 'meteo', [], T);
  poser(base, 'crues', [], T - 2 * HEURE);
  const muets = (quand: number) => servicesMuets(base, quand, T - JOUR).map((m) => m.service);
  assert.deepEqual(muets(T), ['crues']);
  assert.deepEqual(muets(T + HEURE), ['meteo', 'crues']);
  assert.deepEqual(servicesMuets(base, T, T - MINUTE), [], 'le temps d’un premier essai après un démarrage');
  modifierReglages(base, { alerteCrues: false });
  assert.deepEqual(muets(T), []);
});

test('crues : tout au vert n’est pas une panne, un format inconnu en est une', () => {
  const page = (titre: string) => `<rss><channel><item><title>${titre}</title><link>http://x.fr/#A1</link></item></channel></rss>`;
  assert.deepEqual(lireCrues('<rss><channel></channel></rss>'), []);
  assert.deepEqual(lireCrues(page('Loire : vert')), []);
  assert.throws(() => lireCrues(page('Loire (niveau 3)')));
});

test('vigilance sans heure de fin : gardée un jour', () => {
  const b = bulletin(['Gard'], 1, 3);
  for (const i of b.alert.info) i.expires = '';
  assert.deepEqual(lireVigilances(flux(b)).map((v) => [v.niveau, v.fin - v.debut]), [[3, JOUR]]);
});

const sujet = (...titres: string[]) => titres.map((t, i) => article(`m${i}`, t, i * 5, `résumé ${'abcdef'[i]}`));
test('info urgente : les grands événements passent, les sens figurés non', () => {
  const urgent = (theme: string, ...t: string[]) => devenuUrgent(sujet(...t), DEFAUTS.motsUrgents, theme)?.niveau === 3;
  for (const [theme, ...t] of [
    ['monde', 'Le Japon frappé : tirs de missiles sur Tokyo', 'Tokyo bombardée', 'Japon : ce que l’on sait'],
    ['justice', 'Tirs dans un lycée', 'Un homme armé ouvre le feu dans un lycée', 'Lycée : la police intervient'],
    ['france', 'Un immeuble s’effondre', 'Effondrement d’un immeuble', 'Immeuble : les secours sur place'],
    ['france', 'Un hôtel en feu', 'Incendie dans un hôtel : douze morts', 'Hôtel : le bilan'],
    ['politique', 'Le président est mort', 'Mort du président de la République', 'Hommages'],
    ['france', 'Collision entre deux trains : huit morts', 'Deux trains se percutent', 'Trains : les secours'],
    ['france', 'Une voiture fonce sur la foule', 'Un homme fonce dans la foule', 'Voiture : ce que l’on sait'],
  ] as [string, ...string[]][]) assert.ok(urgent(theme, ...t), t[0]);
  for (const [theme, ...t] of [
    ['economie', 'Explosion des prix', 'Explosion des prix de l’énergie', 'Prix'],
    ['politique', 'Séisme politique', 'Un séisme politique', 'Vote'],
    ['politique', 'Entre les ministres, la guerre est déclarée', 'Guerre déclarée entre deux ministres', 'Ministres'],
    ['sport', 'Fusillade de buts', 'Une fusillade offensive', 'Match'],
    ['finance', 'Crash à la Bourse', 'Le crash boursier', 'Bourse'],
    ['france', 'Un hangar en feu', 'Incendie dans un hangar', 'Hangar'],
    ['politique', 'Mort du président du club', 'Le président de l’association est mort', 'Club'],
  ] as [string, ...string[]][]) assert.ok(!urgent(theme, ...t), t[0]);
  // Les mots de contexte ne bloquent pas une attaque ni un bilan.
  for (const t of ['Série d’explosions à Testville : dix morts', 'Attentat pendant un match à Testville', 'Fusillade dans un cinéma à Testville',
    'Explosion près de la Bourse de Testville : dix morts', 'Effondrement d’un immeuble : des survivants recherchés', 'Le ministre condamne l’attentat de Testville',
    'Fusillade lors d’un anniversaire à Testville', 'Attentat pendant un exercice à Testville : dix morts',
    'Fusillade : trois policiers tués dans l’exercice de leurs fonctions']) {
    for (const theme of ['france', 'sport', 'culture', 'finance']) assert.ok(urgent(theme, t, t, t), `${theme} : ${t}`);
  }
  for (const t of ['Procès de l’attentat de Testville : dix morts', 'Commémoration de l’attentat : dix morts', 'Attentat : un complice condamné à vingt ans',
    'Un film sur l’attentat de Testville', 'Explosion du nombre de morts sur les routes', 'Crash : la Bourse s’effondre', 'Exercice attentat dans une gare',
    'Exercice attentat à Testville : de faux morts', 'Testville : simulation d’attentat, dix morts fictifs', 'Un exercice d’attentat fait dix « morts » à Testville']) {
    for (const theme of ['france', 'sport', 'culture', 'finance']) assert.ok(!urgent(theme, t, t, t), `${theme} : ${t}`);
  }
  const conflit = sujet('Le Japon mène des frappes contre la Chine', 'Frappes contre la Chine', 'Chine');
  assert.equal(devenuUrgent(conflit, DEFAUTS.motsUrgents, 'monde', () => true), null, 'un conflit qui dure n’est pas une nouvelle');
});

const cas = readFileSync(new URL('./cas-urgences.txt', import.meta.url), 'utf8').split(/\r?\n/).filter((l) => /^[RN]\|/.test(l)).map((l) => l.split('|'));
test('info urgente : événements graves et sujets ordinaires', () => {
  assert.ok(cas.length > 90);
  for (const [attendu, ...titres] of cas) {
    // Une guerre qui dure est reconnue aux articles des jours précédents.
    const connu = () => titres[0]!.includes('Guerre en Ukraine');
    assert.equal(devenuUrgent(sujet(...titres), DEFAUTS.motsUrgents, 'france', connu)?.niveau === 3, attendu === 'R', titres[0]);
  }
});

test('info urgente : ampleur inconnue en orange, mot personnel en rouge', () => {
  const niveau = (mots: string[], ...t: string[]) => devenuUrgent(sujet(...t), mots)?.niveau ?? null;
  assert.equal(niveau(DEFAUTS.motsUrgents, 'Un séisme au Chili', 'Séisme au Chili', 'Chili : la terre a tremblé'), 2);
  assert.equal(niveau(DEFAUTS.motsUrgents, 'Un séisme au Chili', 'Séisme au Chili : 12 morts', 'Chili : la terre a tremblé'), 3);
  assert.equal(niveau(['grève générale'], 'Grève générale à Testville', 'Testville : grève générale', 'Testville à l’arrêt'), 3);
  assert.equal(niveau([], 'Attentat à Testville', 'Attentat : dix morts', 'Attentat'), null, 'mot retiré par l’utilisateur');
  assert.deepEqual(DEFAUTS.motsUrgents.filter((m) => niveau([m], 'x', 'x', 'x')), []);
});

test('actualité importante : six médias en une heure, sans mot grave, jamais en sport', () => {
  const s = sujet('a', 'b', 'c', 'd', 'e', 'f').map((a, i) => ({ ...a, titre: `Annonce ${'uvwxyz'[i]}` }));
  assert.equal(devenuImportant(s, 'france'), T + 25 * MINUTE);
  assert.equal(devenuImportant(s.slice(1), 'france'), null);
  assert.equal(devenuImportant(s, 'sport'), null);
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

test('thème masqué ou mot exclu : l’info urgente passe, l’actualité importante non', () => {
  const alertes = (titre: string, medias: string[], reglages: Record<string, unknown>) => {
    const base = ouvrirBase(':memory:');
    modifierReglages(base, reglages);
    medias.forEach((m, i) => enregistrer(base, lireSources(base).find((s) => s.cle === m)!.id,
      [{ guid: m, url: `https://${m}.fr/1`, titre, chapo: `récit ${i}`, publieLe: T - HEURE + i * MINUTE }], T));
    chercherUrgences(base, T);
    return lireAlertes(base, T).alertes.map((a) => a.niveau);
  };
  const cinq = ['lemonde', 'lefigaro', 'franceinfo', 'rfi', 'france24', 'liberation'];
  const choix = [{}, { themes: [{ id: 'monde', actif: false }] }, { motsExclus: ['Japon'] }];
  assert.deepEqual(choix.map((c) => alertes('Violent séisme au Japon : 300 morts', cinq, c)), [[3], [3], [3]]);
  assert.deepEqual(choix.map((c) => alertes('Japon : le gouvernement annonce sa démission', cinq, c)), [[2], [], []]);
});

test('une actualité masquée le reste même sans ville choisie', async () => {
  const base = ouvrirBase(':memory:');
  poser(base, 'actu', [{ cle: 'actu:1', type: 'actu', niveau: 3, titre: 'X', lieu: '', detail: '', conseil: '', url: null, evenement: 1, debut: T, fin: T + 6 * HEURE }]);
  masquer(base, 'actu:1', T);
  await actualiserOfficielles(base, T + 2 * HEURE);
  assert.deepEqual(lireAlertes(base, T + 4 * HEURE).alertes, []);
});

test('alertes rouges et orange : coupées séparément', () => {
  const base = ouvrirBase(':memory:');
  const alerte = (cle: string, niveau: number) => ({ cle, type: 'actu', niveau, titre: 'X', lieu: '', detail: '', conseil: '', url: null, evenement: 1, debut: T, fin: T + HEURE });
  poser(base, 'actu', [alerte('actu:1', 3), alerte('actu:2', 2)]);
  const niveaux = (r: Record<string, boolean>) => { modifierReglages(base, r); return lireAlertes(base, T).alertes.map((a) => a.niveau); };
  assert.deepEqual(niveaux({}), [3, 2]);
  assert.deepEqual(niveaux({ alerteImportante: false }), [3]);
  assert.deepEqual(niveaux({ alerteImportante: true, alerteActu: false }), [2]);
  assert.deepEqual(niveaux({ alerteImportante: false }), []);
  // Coupées avant la 0.8.5 : les deux le restent.
  const ancienne = ouvrirBase(':memory:');
  modifierReglages(ancienne, { alerteActu: false });
  ancienne.exec("DELETE FROM reglages WHERE cle = 'alerteImportante'");
  assert.equal(lireReglages(ancienne).alerteImportante, false);
});

/** Trois médias annoncent un fait, puis donnent un nouveau titre : article corrigé sur place, ou nouvel article. */
const TROIS = ['lemonde', 'rfi', 'france24'];
const publier = (base: Base, titre: string, quand: number, adresse: string, medias = TROIS) => medias.forEach((m, i) => {
  const url = `https://${m}.fr/${adresse}`;
  enregistrer(base, lireSources(base).find((s) => s.cle === m)!.id, [{ guid: url, url, titre, chapo: `récit de ${m}`, publieLe: quand + i * MINUTE }], quand + i * MINUTE);
});
const niveauxActu = (base: Base, quand: number) => {
  chercherUrgences(base, quand);
  return lireAlertes(base, quand).alertes.map((a) => a.niveau);
};

test('un bilan qui s’alourdit fait passer au rouge pendant 12 heures, pour 6 heures, une seule fois', () => {
  for (const adresse of ['chili', 'bilan']) {
    for (const [heures, attendu] of [[1, [3]], [4, [3]], [7, [3]], [11, [3]], [13, []]] as const) {
      const base = ouvrirBase(':memory:');
      publier(base, 'Séisme au Chili, les secours sur place', T, 'chili');
      assert.deepEqual(niveauxActu(base, T + 5 * MINUTE), [2]);
      const bilan = T + heures * HEURE;
      publier(base, 'Séisme au Chili : 300 morts, les secours sur place', bilan, adresse);
      assert.equal(base.prepare('SELECT count(DISTINCT evenement_id) AS n FROM articles').get()!.n, 1);
      assert.deepEqual(niveauxActu(base, bilan + 5 * MINUTE), attendu, `${adresse}, ${heures} h`);
      if (!attendu.length) continue;
      assert.deepEqual(niveauxActu(base, bilan + 5 * HEURE), [3], 'encore affiché 5 h après');
      for (let h = 7; h < 30; h++) assert.deepEqual(niveauxActu(base, bilan + h * HEURE), [], `${heures} h, rallumé ${h} h après`);
    }
  }
});

test('un sujet déjà lu passe au rouge, sans jamais donner d’orange', () => {
  const lire = (base: Base, quand: number) => marquerLus(base, [Number(base.prepare('SELECT max(id) AS id FROM evenements').get()!.id)], true, quand);
  // Alerte orange lue, puis bilan donné par les mêmes médias.
  const bilan = ouvrirBase(':memory:');
  publier(bilan, 'Séisme au Chili, les secours sur place', T, 'chili');
  assert.deepEqual(niveauxActu(bilan, T + 5 * MINUTE), [2]);
  lire(bilan, T + 10 * MINUTE);
  publier(bilan, 'Séisme au Chili : 300 morts, les secours sur place', T + HEURE, 'chili');
  assert.deepEqual(niveauxActu(bilan, T + HEURE + 5 * MINUTE), [3]);
  masquer(bilan, lireAlertes(bilan, T + HEURE + 5 * MINUTE).alertes[0]!.cle, T + HEURE + 5 * MINUTE);
  assert.deepEqual(niveauxActu(bilan, T + HEURE + 10 * MINUTE), [], 'masquer reste possible');
  // Lu avec deux médias, puis repris par un troisième.
  for (const [titre, attendu] of [['Attentat à Testville, plusieurs morts', [3]], ['Séisme au Chili, les secours sur place', []]] as const) {
    const base = ouvrirBase(':memory:');
    publier(base, titre, T, 'x', TROIS.slice(0, 2));
    lire(base, T + 5 * MINUTE);
    publier(base, titre, T + 10 * MINUTE, 'x', TROIS.slice(2));
    assert.deepEqual(niveauxActu(base, T + 15 * MINUTE), attendu, titre);
  }
});

/** Remplace les services officiels par des réponses inventées. Aucun accès au réseau. */
const servir = (t: TestContext, repondre: (url: string) => string | Promise<string> | number) => {
  t.mock.method(dns, 'lookup', async () => [{ address: '93.184.216.34', family: 4 }]);
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    const r = await repondre(String(url));
    return typeof r === 'number' ? new Response('', { status: r }) : new Response(r);
  });
};
const NIMES = [lieu('Nîmes', 'Gard', '30')];
const pageCrues = (...cours: [string, string, string][]) => `<rss><channel>${cours.map(([nom, couleur, code]) =>
  `<item><title>${nom} : ${couleur}</title><link>http://x.fr/#${code}</link></item>`).join('')}</channel></rss>`;
const station = (url: string, commune = '30189') => JSON.stringify({ ListEntVigiCru: [url.includes('Tron') ? { aNMoinsUn: [{ CdEntVigiCruInferieur: 'S1' }] } : { CdCommune: commune }] });

test('crue sans département connu : annoncée comme non vérifiée, puis située', async (t) => {
  let etat: 'panne' | 'vide' | 'retablie' = 'panne';
  let cours: [string, string, string][] = [['Le Brumeux', 'rouge', 'B1'], ['La Discrète', 'jaune', 'B2']];
  servir(t, (url) => {
    if (url.includes('meteoalarm')) return flux();
    if (url.endsWith('/rss')) return pageCrues(...cours);
    return etat === 'panne' ? 404 : etat === 'vide' ? '{}' : station(url);
  });
  const base = ouvrirBase(':memory:');
  modifierReglages(base, { lieux: NIMES });
  const voir = async (quand: number) => {
    await actualiserOfficielles(base, quand);
    const a = lireAlertes(base, quand);
    return [a.incertains, a.alertes.map((x) => x.niveau)];
  };
  const inconnue = [{ service: 'crues', cours: 'Le Brumeux' }];
  assert.deepEqual(await voir(T), [inconnue, []], 'service des stations en panne ; une rivière en jaune ne suffit pas');
  etat = 'vide';
  assert.deepEqual(await voir(T + 10 * MINUTE), [inconnue, []], 'réponse vide');
  modifierReglages(base, { alerteCrues: false });
  assert.deepEqual(lireAlertes(base, T + 10 * MINUTE).incertains, [], 'crues coupées');
  modifierReglages(base, { alerteCrues: true });
  etat = 'retablie';
  assert.deepEqual(await voir(T + 80 * MINUTE), [[], [3]], 'département retrouvé');
  cours = [];
  assert.deepEqual(await voir(T + 90 * MINUTE), [[], []]);
});

test('ligne de crue illisible : signalée avec son nom, sans perdre les autres', async (t) => {
  const ligne = (titre: string, code = '') => `<item><title>${titre}</title><link>http://x.fr/${code}</link></item>`;
  const lisible = ligne('La Claire : orange', '#C1');
  let reponse = '';
  servir(t, (url) => (url.includes('meteoalarm') ? flux() : url.endsWith('/rss') ? (reponse.startsWith('<html>') ? reponse : `<rss><channel>${reponse}</channel></rss>`) : station(url)));
  const base = ouvrirBase(':memory:');
  modifierReglages(base, { lieux: NIMES });
  let quand = T;
  const lire = () => { const a = lireAlertes(base, quand); return [a.alertes.map((x) => x.niveau), a.incertains.map((x) => x.cours)]; };
  const voir = async (...lignes: string[]) => {
    reponse = lignes.join('');
    await actualiserOfficielles(base, quand += 10 * MINUTE);
    return lire();
  };
  const sain = [[2], []];
  assert.deepEqual(await voir(lisible, ligne('La Brumeuse : rouge')), [[2], ['La Brumeuse']], 'sans code');
  assert.deepEqual(await voir('<html>panne</html>'), [[2], ['La Brumeuse']], 'une page d’erreur n’efface pas l’avertissement');
  assert.deepEqual(await voir(lisible), sain, 'l’avertissement part dès que tout est lisible');
  assert.deepEqual(await voir(lisible, ligne('L&apos;Obscure : violet', '#C3')), [[2], ['L\'Obscure']], 'niveau inconnu');
  assert.deepEqual(await voir(lisible, ligne('<![CDATA[La Voilée : rouge]]>', '#C4')), [[2], ['La Voilée']], 'titre écrit autrement');
  assert.deepEqual(await voir(lisible, ligne('')), [[2], ['']], 'sans nom');
  assert.deepEqual(await voir(lisible, ligne(' : rouge'), ligne('La Brumeuse : orange')), [[2], ['La Brumeuse']], 'une seule ligne, avec les noms connus');
  assert.deepEqual(await voir(lisible, ligne('Loire : vert'), ligne('La Calme : jaune'), ligne('Aucune crue en cours')), sain, 'rien pour le vert, le jaune ou « aucune crue »');

  assert.deepEqual(await voir(lisible, ligne('<![CDATA[Loire : vert]]>')), sain, 'vert, même écrit autrement');
  assert.deepEqual(await voir(lisible, ligne(': rouge', '#C5')), [[2], ['']], 'rouge avec un code, mais sans nom');
  assert.deepEqual(await voir(lisible, ligne('La Noire : violet').replace('</item>', '<description>Aucun dégât.</description></item>')), [[2], ['La Noire']], '« aucun » ailleurs que dans le titre');

  // Rien de lisible : la réponse précédente reste, et l'avertissement n'attend pas que le service soit déclaré muet.
  assert.deepEqual(await voir(ligne('La Brumeuse (niveau 3)')), [[2], ['La Brumeuse (niveau 3)']]);
  const muets = () => { const a = lireAlertes(base, quand); return [a.muets, a.incertains].map((x) => x.filter((y) => y.service === 'crues').length); };
  assert.deepEqual(muets(), [0, 1]);
  await voir(ligne('La Brumeuse (niveau 3)'));
  quand += 40 * MINUTE;
  assert.deepEqual(muets(), [1, 0], 'service déclaré muet : une seule ligne');

  assert.deepEqual(await voir(lisible, ligne('La Brumeuse : rouge')), [[2], ['La Brumeuse']]);
  modifierReglages(base, { alerteCrues: false });
  assert.deepEqual(lire(), [[], []], 'crues coupées');
  modifierReglages(base, { alerteCrues: true, lieux: [] });
  assert.deepEqual(lire(), [[], []], 'aucune ville');
});

test('bulletins météo illisibles : signalés, sans perdre ce qui est lisible', async (t) => {
  type Bulletin = ReturnType<typeof bulletin>;
  const change = (b: Bulletin, alert: object, info: object = {}) => ({ alert: { ...b.alert, info: b.alert.info.map((i) => ({ ...i, ...info })), ...alert } });
  const rouge = () => bulletin(['Gard'], 1, 3);
  let reponse = flux();
  servir(t, (url) => (url.includes('meteoalarm') ? reponse : pageCrues()));
  const voir = async (...bulletins: unknown[]) => {
    const base = ouvrirBase(':memory:');
    modifierReglages(base, { lieux: NIMES });
    reponse = flux(...bulletins);
    await actualiserOfficielles(base, T + MINUTE);
    const a = lireAlertes(base, T + MINUTE);
    return [a.alertes.map((x) => x.niveau), a.incertains.map((x) => x.service)];
  };
  const sain = [[3], []];
  const signale = [[], ['meteo']];
  assert.deepEqual(await voir(rouge()), sain);
  assert.deepEqual(await voir(change(rouge(), {}, { onset: undefined })), sain, 'sans heure de début : celle de l’envoi');
  assert.deepEqual(await voir(change(rouge(), { sent: '?' })), signale, 'envoi illisible');
  assert.deepEqual(await voir(change(rouge(), {}, { parameter: [{ valueName: 'awareness_type', value: '1; x' }] })), signale, 'sans niveau');
  assert.deepEqual(await voir(change(rouge(), {}, { parameter: [{ valueName: 'awareness_level', value: 'red' }] })), signale, 'niveau en texte');
  assert.deepEqual(await voir(change(rouge(), {}, { area: [{ areaDesc: 'FR-30 Gard' }] })), signale, 'départements écrits autrement');
  assert.deepEqual(await voir(change(rouge(), {}, { area: undefined })), signale, 'sans zone');
  assert.deepEqual(await voir(change(rouge(), { info: undefined })), signale, 'sans contenu');
  assert.deepEqual(await voir(rouge(), change(bulletin(['Var'], 3, 2), { sent: '?' })), [[3], ['meteo']], 'le reste est gardé');
  // Rien à signaler : aucune alerte, alerte levée sans zone (cas réel et fréquent), alerte illisible mais terminée.
  assert.deepEqual(await voir(), [[], []]);
  assert.deepEqual(await voir(change(bulletin(['Gard'], 1, 0, { levee: true }), {}, { area: undefined })), [[], []]);
  assert.deepEqual(await voir(change(bulletin(['Gard'], 1, 3, { fin: T }), {}, { area: undefined })), [[], []]);
});

test('vigilance pour une zone inconnue : signalée avec son nom, sans perdre les autres', async (t) => {
  let reponse = '';
  servir(t, (url) => (url.includes('meteoalarm') ? reponse : pageCrues()));
  const base = ouvrirBase(':memory:');
  modifierReglages(base, { lieux: NIMES });
  let quand = T;
  const lire = (le = quand) => { const a = lireAlertes(base, le); return [a.alertes.map((x) => x.niveau), a.incertains.map((x) => `${x.service} ${x.cours}`)]; };
  const voir = async (...autres: unknown[]) => {
    reponse = flux(bulletin(['Gard'], 1, 3), ...autres);
    await actualiserOfficielles(base, quand += MINUTE);
    return lire();
  };
  const sain = [[3], []];
  const signale = [[3], ['meteo Côte Inventée']];
  assert.deepEqual(await voir(bulletin(['Côte Inventée'], 3, 2)), signale, 'orange');
  assert.deepEqual(await voir(), sain, 'l’avertissement part dès que tout est lisible');
  assert.deepEqual(await voir(bulletin(['Var', 'Côte Inventée'], 3, 3), bulletin(['Côte Inventée'], 1, 2)), signale, 'nommée une seule fois');
  assert.deepEqual(await voir(bulletin(['Côte Inventée'], 3, 2), bulletin(['Île Inventée'], 3, 3)), [[3], ['meteo Île Inventée, Côte Inventée']], 'la plus grave d’abord');
  assert.deepEqual(await voir({ alert: { ...bulletin(['Var'], 3, 2).alert, info: [{ ...bulletin(['Var'], 3, 2).alert.info[1]!, area: [{}] }] } }), [[3], ['meteo ']], 'zone sans nom');

  assert.deepEqual(await voir(bulletin(['Côte Inventée'], 3, 1)), sain, 'jaune');
  assert.deepEqual(await voir(bulletin(['Côte Inventée'], 3, 0, { levee: true })), sain, 'levée');
  assert.deepEqual(await voir(bulletin(['Côte Inventée'], 3, 3, { fin: T })), sain, 'terminée');
  const ancien = bulletin(['Côte Inventée'], 3, 3);
  assert.deepEqual(await voir(ancien, bulletin(['Côte Inventée'], 3, 1, { envoi: T + HEURE, ref: `x,${ancien.alert.identifier},y` })), sain, 'remplacée par une jaune');

  assert.deepEqual(await voir(bulletin(['Côte Inventée'], 3, 3, { fin: T + 30 * MINUTE })), signale);
  assert.deepEqual(lire(T + 31 * MINUTE), sain, 'l’avertissement s’arrête à l’heure de fin');
  await voir(bulletin(['Côte Inventée'], 3, 3), { alert: { ...bulletin(['Var'], 3, 2).alert, sent: '?' } });
  assert.deepEqual(lire(), signale, 'zone inconnue et bulletin illisible : une seule ligne');
  const muet = lireAlertes(base, quand + 40 * MINUTE);
  assert.deepEqual([muet.muets, muet.incertains].map((x) => x.filter((y) => y.service === 'meteo').length), [1, 0], 'service déclaré muet : une seule ligne');

  assert.deepEqual(await voir(bulletin(['Côte Inventée'], 12, 2)), signale, 'crue annoncée par Météo-France');
  modifierReglages(base, { alerteCrues: false });
  assert.deepEqual(lire(), sain, 'crues coupées');
  modifierReglages(base, { alerteCrues: true });
  assert.deepEqual(await voir(bulletin(['Côte Inventée'], 3, 2)), signale);
  modifierReglages(base, { alerteMeteo: false });
  assert.deepEqual(lire(), [[], []], 'météo coupée');
  modifierReglages(base, { alerteMeteo: true, lieux: [] });
  assert.deepEqual(lire(), [[], []], 'aucune ville');
});

test('réponse météo entièrement illisible : la vigilance précédente reste affichée', async (t) => {
  let reponse = flux(bulletin(['Gard'], 1, 3));
  servir(t, (url) => (url.includes('meteoalarm') ? reponse : pageCrues()));
  const base = ouvrirBase(':memory:');
  modifierReglages(base, { lieux: NIMES });
  await actualiserOfficielles(base, T);
  reponse = flux({ alert: { ...bulletin(['Gard'], 1, 3).alert, sent: '?' } });
  await actualiserOfficielles(base, T + 10 * MINUTE);
  const a = lireAlertes(base, T + 10 * MINUTE);
  assert.deepEqual([a.alertes.map((x) => x.niveau), a.incertains.map((x) => x.service), a.verifieLe!.meteo], [[3], ['meteo'], T]);
});

test('vigilances : un seul passage à la fois, relancé si la ville change pendant ce temps', async (t) => {
  let cours: [string, string, string][] = [['L’Ancienne', 'jaune', 'C1']];
  let liberer = () => {};
  const attente = new Promise<void>((ok) => { liberer = ok; });
  let pages = 0;
  servir(t, async (url) => {
    if (url.includes('meteoalarm')) return flux();
    if (url.endsWith('/rss')) { pages++; return pageCrues(...cours); }
    if (url.includes('C1')) await attente;
    return station(url);
  });
  const base = ouvrirBase(':memory:');
  modifierReglages(base, { lieux: NIMES });
  const passage = creerPassages(base);
  const lent = passage(T);
  await new Promise((ok) => setTimeout(ok, 30));
  cours = [['La Récente', 'rouge', 'C2']];
  modifierReglages(base, { lieux: [...NIMES, lieu('Arles', 'Bouches-du-Rhône', '13')] });
  await passage(T + 15 * MINUTE);
  assert.equal(pages, 1, 'pas de second passage pendant le premier');
  liberer();
  await lent;
  await passage(T + 15 * MINUTE + 15_000);
  assert.equal(pages, 2, 'relancé aussitôt après');
  assert.match(lireAlertes(base, T + 16 * MINUTE).alertes[0]!.detail, /La Récente/);
  await passage(T + 20 * MINUTE);
  assert.equal(pages, 2, 'rien avant dix minutes');
  // Un échec ne bloque pas les passages suivants.
  let essais = 0;
  const fragile = creerPassages(base, async () => { essais++; throw new Error('panne'); });
  await assert.rejects(fragile(T));
  await assert.rejects(fragile(T + 11 * MINUTE));
  assert.equal(essais, 2);
});
