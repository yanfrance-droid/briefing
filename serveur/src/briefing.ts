import type { Base } from './base.ts';
import { local, unAnAvant, weekend } from './calendrier.ts';
import { credible, JOUR } from './config.ts';
import { Regroupeur, ressemblance } from './doublons.ts';
import { chercher, detail, gouteux } from './evenements.ts';
import { lireReglages } from './reglages.ts';
import type { Briefing, EvenementDetail, FaitPasse, Reglages, SujetBriefing } from './types.ts';

interface Copie {
  evenement: EvenementDetail;
  gout: boolean;
  nouveau: boolean;
}

/** Réglages établis sur de vrais sujets : voir docs/decisions.md. */
export const CHOIX = {
  /** Au-dessus, deux sujets relèvent de la même grande affaire. */
  memeAffaire: 0.12,
  parAffaire: 2,
  /** Part maximale d'un même thème. */
  partTheme: 0.3,
  /** Un sujet arrivé après la préparation s'ajoute s'il est repris par autant de médias. */
  mediasNouveau: 4,
  ajoutsMax: 3,
  /** Un seul sujet de ces thèmes, sauf s'il est repris par `mediasNouveau` médias. */
  unSeul: ['justice', 'crypto'],
};

/** Retient les sujets les plus importants sans laisser une affaire ou un thème tout occuper. */
export function choisir(candidats: EvenementDetail[], nombre: number, dejaPris: EvenementDetail[] = []): EvenementDetail[] {
  const texte = (e: EvenementDetail) => ({
    titre: e.articles.map((a) => a.titre).join(' '), chapo: e.articles.map((a) => a.chapo).join(' '), publieLe: e.date,
  });
  const vide = { prepare: () => ({ all: () => [] }) } as unknown as Base;
  const mesure = new Regroupeur(vide, [...dejaPris, ...candidats].map(texte));
  const vecteurs = new Map([...dejaPris, ...candidats].map((e) => [e, mesure.vecteur(texte(e))]));
  const pris: EvenementDetail[] = [...dejaPris];
  const parTheme = Math.max(1, Math.round(nombre * CHOIX.partTheme));

  const limite1 = (e: EvenementDetail) => CHOIX.unSeul.includes(e.theme) && e.medias.length < CHOIX.mediasNouveau;
  const deTrop = (e: EvenementDetail) => limite1(e) && pris.some((p) => p.theme === e.theme && limite1(p));

  // Second passage sans limite de thème, si les sujets manquent.
  for (const limite of [parTheme, Infinity]) {
    for (const e of candidats) {
      if (pris.length - dejaPris.length >= nombre) break;
      if (pris.includes(e) || pris.filter((p) => p.theme === e.theme).length >= limite || deTrop(e)) continue;
      const proches = pris.filter((p) => ressemblance(vecteurs.get(p)!, vecteurs.get(e)!) >= CHOIX.memeAffaire);
      if (proches.length < CHOIX.parAffaire) pris.push(e);
    }
  }
  const rang = new Map(candidats.map((e, i) => [e, i]));
  return pris.slice(dejaPris.length).sort((a, b) => rang.get(a)! - rang.get(b)!);
}

function candidats(base: Base, depuis: number, maintenant: number, limite: number): EvenementDetail[] {
  return chercher(base, { vue: 'fil', tri: 'interets', theme: null, debut: depuis, fin: Number.MAX_SAFE_INTEGER }, maintenant)
    // Un sujet crypto isolé n'a pas sa place dans le briefing.
    .filter((e) => e.theme !== 'crypto' || e.essentiel).slice(0, limite).map((e) => detail(base, e.id!)!);
}

const lireCopies = (base: Base, jour: string): { prepareLe: number; copies: Copie[] } | null => {
  const l = base.prepare('SELECT prepare_le, contenu FROM briefings WHERE jour = ?').get(jour);
  return l ? { prepareLe: Number(l.prepare_le), copies: JSON.parse(String(l.contenu)) as Copie[] } : null;
};

/** Un briefing daté du futur vient d'une horloge en avance : il est ignoré. */
const dernierJour = (base: Base, maintenant: number): string | null =>
  (base.prepare('SELECT max(jour) AS j FROM briefings WHERE jour <= ?').get(local(maintenant).jour)?.j as string | null) ?? null;

/** Prépare le briefing du jour à l'heure choisie, ou le complète. Appelée régulièrement. */
export function preparer(base: Base, maintenant = Date.now()): void {
  const reglages = lireReglages(base);
  const { jour, heure } = local(maintenant);
  // Préparé avant celui d'un jour précédent : l'horloge était en avance. Il est refait.
  base.prepare('DELETE FROM briefings WHERE jour = ? AND rowid < (SELECT max(rowid) FROM briefings WHERE jour < ?)').run(jour, jour);
  const existant = lireCopies(base, jour);
  if (existant) return completer(base, jour, existant, maintenant);
  const precedent = dernierJour(base, maintenant);
  // Au tout premier démarrage, le briefing est préparé sans attendre l'heure.
  if (precedent && heure < (weekend(jour) ? reglages.heureWeekend : reglages.heureSemaine)) return;

  // Un sujet du briefing précédent ne revient que s'il a pris de l'ampleur.
  const anciens = new Map(precedent
    ? lireCopies(base, precedent)!.copies.map((c) => [c.evenement.id, c.evenement.medias.length]) : []);
  const neufs = candidats(base, maintenant - JOUR, maintenant, 80)
    .filter((e) => !anciens.has(e.id) || e.medias.length >= anciens.get(e.id)! + reglages.misAJour);
  if (!neufs.length) return;
  const copies: Copie[] = choisir(neufs, reglages.nbSujets)
    .map((evenement) => ({ evenement, gout: gouteux(base, evenement), nouveau: false }));
  base.prepare('INSERT INTO briefings (jour, prepare_le, contenu) VALUES (?, ?, ?)').run(jour, maintenant, JSON.stringify(copies));
}

function completer(base: Base, jour: string, existant: { prepareLe: number; copies: Copie[] }, maintenant: number): void {
  const { copies } = existant;
  // Préparé plus tard dans la même journée, horloge en avance : les ajouts comptent à partir de maintenant moins un jour au plus.
  const prepareLe = credible(existant.prepareLe, maintenant) || maintenant - JOUR;
  const places = CHOIX.ajoutsMax - copies.filter((c) => c.nouveau).length;
  if (places <= 0) return;
  const presents = new Set(copies.map((c) => c.evenement.id));
  const importants = candidats(base, prepareLe, maintenant, 40).filter((e) => {
    const naissance = Number(base.prepare('SELECT cree_le FROM evenements WHERE id = ?').get(e.id)!.cree_le);
    return naissance > prepareLe && e.medias.length >= CHOIX.mediasNouveau && !presents.has(e.id);
  });
  const ajouts = choisir(importants, places, copies.map((c) => c.evenement)).slice(0, places);
  if (!ajouts.length) return;
  const complet = [...ajouts.map((evenement) => ({ evenement, gout: gouteux(base, evenement), nouveau: true })), ...copies];
  base.prepare('UPDATE briefings SET contenu = ? WHERE jour = ?').run(JSON.stringify(complet), jour);
}

/** Version actuelle d'un sujet archivé, retrouvée par l'adresse de ses articles. */
function actualiser(base: Base, c: Copie): SujetBriefing {
  let vivant: EvenementDetail | null = null;
  for (const a of c.evenement.articles) {
    const l = base.prepare('SELECT evenement_id AS id FROM articles WHERE url = ?').get(a.url);
    if (l) {
      vivant = detail(base, Number(l.id));
      break;
    }
  }
  const e = vivant ?? { ...c.evenement, id: null, favori: null, lu: false, misAJour: false, avis: 0 as const };
  return { ...e, gout: c.gout, nouveau: c.nouveau };
}

/** Faits marquants tirés d'un ancien briefing de l'application. */
export function faitsArchives(base: Base, jour: string): FaitPasse[] {
  return melanger((lireCopies(base, jour)?.copies ?? []).map(({ evenement: e }) => (
    { titre: e.titre, url: e.articles[0]!.url, zone: e.theme === 'monde' ? 'monde' as const : 'france' as const })));
}

/** 5 faits au plus, monde et France représentés. */
export function melanger(faits: FaitPasse[]): FaitPasse[] {
  const retenus: FaitPasse[] = [];
  for (const f of faits) {
    if (retenus.length < 5 && retenus.filter((r) => r.zone === f.zone).length < 3) retenus.push(f);
  }
  return retenus;
}

export function lireBriefing(base: Base, demande: string | null, reglages: Reglages = lireReglages(base), maintenant = Date.now()): Briefing | null {
  const jour = demande ?? dernierJour(base, maintenant);
  const trouve = jour && lireCopies(base, jour);
  if (!trouve) return null;
  const voisin = (sql: string, ...plus: string[]) => (base.prepare(sql).get(jour, ...plus)?.j as string | null) ?? null;
  const passe = reglages.unAn ? base.prepare('SELECT faits, source FROM passe WHERE jour = ?').get(unAnAvant(jour)) : undefined;
  return {
    jour,
    prepareLe: trouve.prepareLe,
    sujets: trouve.copies.map((c) => actualiser(base, c)),
    precedent: voisin('SELECT max(jour) AS j FROM briefings WHERE jour < ?'),
    suivant: voisin('SELECT min(jour) AS j FROM briefings WHERE jour > ? AND jour <= ?', local(maintenant).jour),
    unAn: passe ? { jour: unAnAvant(jour), source: String(passe.source), faits: JSON.parse(String(passe.faits)) as FaitPasse[] } : null,
  };
}

