import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lireSources, ouvrirBase, type Base } from '../src/base.ts';
import { lireBriefing, preparer } from '../src/briefing.ts';
import { local, unAnAvant, weekend } from '../src/calendrier.ts';
import { enregistrer } from '../src/collecte.ts';
import { HEURE, JOUR, MINUTE } from '../src/config.ts';
import { marquerLus } from '../src/evenements.ts';
import { extraireTexte } from '../src/extraction.ts';
import { analyserAPart, lireArticle } from '../src/lecture.ts';
import { adresseArchives, extraireFaits } from '../src/passe.ts';
import { Injoignable, Invalide, modifierReglages } from '../src/reglages.ts';

let numero = 0;
function publier(base: Base, titre: string, medias: string[], quand: number, dossier = 'divers') {
  for (const cle of medias) {
    const url = `https://${cle}.fr/${dossier}/x/${++numero}.html`;
    enregistrer(base, lireSources(base).find((s) => s.cle === cle)!.id, [{ guid: url, url, titre, chapo: `Vu par ${cle}`, publieLe: quand }], quand);
  }
}
const titres = (base: Base, jour: string | null = null) => lireBriefing(base, jour)!.sujets.map((s) => s.titre);
// 3 h à Paris, un mardi d'hiver.
const NUIT = Date.parse('2026-12-29T02:00:00Z');
const sujets = ['Baleine échouée', 'Tunnel effondré', 'Trésor romain', 'Usine rachetée', 'Pont rouvert', 'Volcan réveillé', 'Musée cambriolé',
  'Train déraillé', 'Loup aperçu', 'Barrage fissuré', 'Phare vendu', 'Moulin restauré', 'Verger gelé'];

test('une page piégée est abandonnée sans bloquer l’application', async () => {
  const { payant, blocs } = await analyserAPart(`<html><body><article>${Array.from({ length: 30 }, (_, i) => `<p>Phrase numéro ${i}, avec des mots, pour lire tranquillement.</p>`).join('')}</article></body></html>`);
  assert.ok(!payant && blocs.length > 0);
  const debut = Date.now();
  await assert.rejects(analyserAPart(`<html><body>${'<div><p>Une phrase, longue, avec virgules.</p>'.repeat(30_000)}</body></html>`, 300));
  assert.ok(Date.now() - debut < 5000);
});

test('le briefing attend l’heure, respecte le nombre et garde ses archives', () => {
  const base = ouvrirBase(':memory:');
  for (const [i, t] of sujets.entries()) publier(base, `${t} numéro${i}`, ['lemonde', 'rfi'], NUIT - HEURE, i % 2 ? 'culture' : i % 3 ? 'economie' : 'sciences');
  preparer(base, NUIT);
  assert.equal(titres(base).length, 10, 'premier démarrage : préparé sans attendre');
  const demain = NUIT + JOUR;
  publier(base, 'Comète géante observée', ['lemonde', 'rfi'], demain - HEURE);
  preparer(base, demain);
  assert.equal(lireBriefing(base, null)!.jour, '2026-12-29', 'avant 5 h, celui de la veille reste affiché');
  preparer(base, demain + 2 * HEURE + MINUTE);
  const b = lireBriefing(base, null)!;
  assert.equal(b.jour, '2026-12-30');
  assert.equal(b.precedent, '2026-12-29');
  assert.ok(b.sujets.some((s) => s.titre === 'Comète géante observée'));
  const veille = new Set(titres(base, '2026-12-29'));
  assert.ok(b.sujets.every((s) => !veille.has(s.titre)), 'un sujet déjà présenté ne revient pas');
});

test('une grande affaire et un thème n’occupent pas tout le briefing', () => {
  const base = ouvrirBase(':memory:');
  for (const [i, lieu] of ['manifestants', 'diplomates', 'hôpitaux', 'marchés', 'soldats'].entries()) {
    publier(base, `Zanzibar archipel attaque : ${lieu} ${['émus', 'inquiets', 'saturés', 'fermés', 'mobilisés'][i]}`, [['lemonde'], ['rfi'], ['france24'], ['lefigaro'], ['liberation']][i]!, NUIT - i * HEURE, 'culture');
  }
  for (const [i, t] of sujets.entries()) publier(base, `${t} numéro${i}`, ['next'], NUIT - 10 * HEURE);
  preparer(base, NUIT);
  const recus = titres(base);
  assert.ok(recus.filter((t) => t.startsWith('Zanzibar')).length <= 2);
  assert.equal(recus.length, 10, 'la limite de thème cède quand les sujets manquent');
});

test('une info importante s’ajoute après la préparation, pas une petite', () => {
  const base = ouvrirBase(':memory:');
  publier(base, 'Baleine échouée sur une plage', ['lemonde', 'rfi'], NUIT - HEURE);
  preparer(base, NUIT);
  const apres = NUIT + HEURE;
  publier(base, 'Petit marché de village déplacé', ['lemonde', 'rfi'], apres);
  publier(base, 'Démission surprise du gouvernement norvégien', ['lemonde', 'rfi', 'france24', 'lefigaro'], apres);
  preparer(base, apres + MINUTE);
  preparer(base, apres + 2 * MINUTE);
  const b = lireBriefing(base, null)!;
  assert.deepEqual(b.sujets.map((s) => [s.titre, s.nouveau]), [['Démission surprise du gouvernement norvégien', true], ['Baleine échouée sur une plage', false]]);
  marquerLus(base, [b.sujets[0]!.id!], true, apres + 3 * MINUTE);
  assert.equal(lireBriefing(base, null)!.sujets[0]!.lu, true, 'un sujet lu reste à sa place');
});

test('un briefing archivé survit à la suppression des articles', () => {
  const base = ouvrirBase(':memory:');
  publier(base, 'Baleine échouée sur une plage', ['lemonde'], NUIT - HEURE);
  preparer(base, NUIT);
  base.exec('DELETE FROM articles; DELETE FROM evenements;');
  const [s] = lireBriefing(base, null)!.sujets;
  assert.deepEqual([s!.id, s!.titre], [null, 'Baleine échouée sur une plage']);
});

test('dates : fuseau de Paris, week-end, année bissextile, archives', () => {
  assert.deepEqual(local(Date.parse('2026-07-01T22:30:00Z')), { jour: '2026-07-02', heure: '00:30' });
  assert.ok(weekend('2026-12-27') && !weekend('2026-12-28'));
  assert.equal(unAnAvant('2028-02-29'), '2027-02-28');
  assert.equal(adresseArchives('2025-08-05'), 'https://www.franceinfo.fr/archives/2025/05-aout-2025.html');
  assert.throws(() => modifierReglages(ouvrirBase(':memory:'), { heureSemaine: '25:00' }));
});

test('les faits d’il y a un an : les plus couverts, sans émissions ni météo', () => {
  const lien = (u: string, t: string) => `<li><a href="${u}_1234567.html">${t}</a></li>`;
  const faits = extraireFaits(`<html><body><a href="/monde/menu_7654321.html">Lien du menu à ne pas prendre en compte</a><ul class="page-archives__day-links">
    ${lien('/environnement/meteo/a', 'Quelles sont les prévisions météo de ce lundi en France ?')}
    ${lien('/societe/a', 'Une petite commune change de nom après un vote')}
    ${lien('/replay-jt/a', 'Séisme au Chili : le reportage de nos envoyés spéciaux')}
    ${lien('/monde/a', 'Séisme au Chili : le bilan dépasse deux cents morts')}
    ${lien('/monde/b', 'Séisme au Chili : le bilan atteint deux cents morts')}</ul></body></html>`);
  assert.equal(faits.length, 2);
  assert.match(faits[0]!.titre, /^Séisme au Chili : le bilan/);
  assert.deepEqual(faits.map((f) => f.zone), ['monde', 'france']);
});

test('la lecture distingue une coupure, qui peut être réessayée, d’un refus', async () => {
  const base = ouvrirBase(':memory:');
  const origine = globalThis.fetch;
  const url = 'https://192.0.2.1/article';
  base.prepare(`INSERT INTO favoris (copie, ajoute_le) VALUES (?, 0)`).run(JSON.stringify({ url }));
  try {
    globalThis.fetch = async () => new Response('', { status: 403 });
    await assert.rejects(lireArticle(base, url), (e) => e instanceof Invalide && !(e instanceof Injoignable));
    globalThis.fetch = async () => { throw new TypeError('coupure'); };
    await assert.rejects(lireArticle(base, url), (e) => e instanceof Injoignable);
  } finally {
    globalThis.fetch = origine;
  }
});

test('la lecture garde le texte et retire le code et l’habillage', async () => {
  const p = (t: string) => `<p>${t} ${'Une phrase assez longue pour ressembler à un vrai paragraphe d’article de presse, avec des virgules. '.repeat(3)}</p>`;
  const blocs = extraireTexte(`<html><head><title>T</title></head><body><nav><a href="/">Accueil</a></nav><article><h1>Titre</h1>
    ${p('Premier.')}<script>pirate()</script><p>Publicité</p><h2>Intertitre</h2>${p('Second.')}<ul><li><a href="/autre">Un autre article à lire sur le site</a></li></ul></article></body></html>`);
  assert.deepEqual(blocs.map((b) => b.type), ['texte', 'titre', 'texte']);
  assert.ok(!JSON.stringify(blocs).includes('pirate'));
  await assert.rejects(lireArticle(ouvrirBase(':memory:'), 'https://inconnu.fr/x'), /inconnu/);
});
