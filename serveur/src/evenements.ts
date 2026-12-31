import { nouveauNumero, transaction, type Base } from './base.ts';
import { credible, HEURE, MARGE_HORLOGE } from './config.ts';
import { empreinte, mots } from './doublons.ts';
import { raisonPub } from './publicite.ts';
import { Invalide, lireReglages } from './reglages.ts';
import { reseauDe } from './reseaux.ts';
import { themeArticle } from './themes.ts';
import type { ArticleVu, Evenement, EvenementDetail, Liste, Niveau, Reglages, Tri } from './types.ts';

interface Ligne {
  evenement: number;
  titre: string;
  chapo: string;
  url: string;
  publie_le: number;
  collecte_le: number;
  nom: string;
  source: string;
  media: string;
  theme: string;
  priorite: 'haute' | 'normale';
  fiable: number;
  pub: number | null;
}

interface Suivi {
  lus: Map<number, number>;
  favoris: Map<number, number>;
  avis: Map<number, -1 | 1>;
}

export interface Filtres {
  vue: 'fil' | 'lus';
  tri: Tri;
  debut: number;
  fin: number;
  theme: string | null;
  /** Sans précision : tout, sauf les publicités. */
  niveau?: Niveau;
  /** Heure de l'affichage : ce qui a été reçu ensuite est ignoré. */
  vu?: number;
  /** Garde aussi les thèmes masqués et les mots exclus, pour les infos urgentes. */
  toutThemes?: boolean;
  /** Garde aussi les sujets déjà lus, pour les infos urgentes. */
  avecLus?: boolean;
  /** Mots cherchés dans les titres, les résumés et les noms de médias. */
  texte?: string;
}

const COLONNES = `SELECT a.evenement_id AS evenement, a.titre, a.chapo, a.url, a.publie_le, a.collecte_le,
  s.nom, s.media, s.url AS source, s.priorite,
  CASE WHEN s.theme IN ('france', 'monde') THEN coalesce(a.theme, s.theme) ELSE s.theme END AS theme, s.fiable, a.pub FROM articles a JOIN sources s ON s.id = a.source_id`;

function lireSuivi(base: Base): Suivi {
  const carte = <V>(sql: string) => new Map(base.prepare(sql).all().map((l) => [Number(l.id), l.v as V]));
  return {
    lus: carte<number>('SELECT evenement_id AS id, lu_le AS v FROM etats'),
    favoris: carte<number>('SELECT evenement_id AS id, id AS v FROM favoris WHERE evenement_id IS NOT NULL AND retire_le IS NULL'),
    avis: carte<-1 | 1>('SELECT evenement_id AS id, valeur AS v FROM avis WHERE evenement_id IS NOT NULL'),
  };
}

/** Cherche un mot ou une expression entière, sans tenir compte des accents ni du pluriel. */
export function contient(texte: string, expression: string): boolean {
  const simplifier = (t: string) => ` ${(t.replace(/œ/gi, 'oe').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .match(/[a-z0-9]+/g) ?? []).map((m) => (m.length > 3 ? m.replace(/[sx]$/, '') : m)).join(' ')} `;
  const cherche = simplifier(expression);
  return cherche.trim() !== '' && simplifier(texte).includes(cherche);
}

const ACCENTS: Record<string, string> = { a: 'aàáâãäå', c: 'cç', e: 'eèéêë', i: 'iìíîï', n: 'nñ', o: 'oòóôõö', u: 'uùúûü', y: 'yýÿ' };

/** Motif d'un début de mot, avec ou sans accents : bien plus rapide que de simplifier chaque article. */
const motif = (mot: string) => new RegExp(`(?<![\\p{L}\\p{N}\\p{M}])${mot.replace(/oe|[a-z]/g, (l) =>
  (l === 'oe' ? '(?:œ|[oòóôõö]\\p{M}*[eèéêë]\\p{M}*)' : `[${ACCENTS[l] ?? l}]\\p{M}*`))}`, 'iu');

/** Sujets contenant tous les mots cherchés, au besoin répartis entre leurs articles, du plus récent au plus ancien. */
function trouverSujets(base: Base, texte: string): number[] {
  const cherches = (texte.replace(/œ/gi, 'oe').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .map((m) => motif(m.length > 3 ? m.replace(/[sx]$/, '') : m));
  if (!cherches.length) return [];
  const complet = 2 ** cherches.length - 1;
  const presents = new Map<number, number>();
  for (const l of base.prepare(`SELECT a.evenement_id AS id, a.titre || ' ' || a.chapo || ' ' || s.nom AS texte
    FROM articles a JOIN sources s ON s.id = a.source_id ORDER BY a.publie_le DESC`).iterate() as Iterable<{ id: number; texte: string }>) {
    const deja = presents.get(l.id) ?? 0;
    if (deja !== complet) presents.set(l.id, cherches.reduce((p, mot, i) => (mot.test(l.texte) ? p | (1 << i) : p), deja));
  }
  return [...presents].filter(([, p]) => p === complet).map(([id]) => id);
}

function themeEvenement(lignes: Ligne[], principal: Ligne): string {
  const voix = new Map<string, number>();
  for (const l of lignes) {
    const t = themeArticle(l.url, l.theme, l.titre, l.chapo);
    voix.set(t, (voix.get(t) ?? 0) + 1);
  }
  const theme = themeArticle(principal.url, principal.theme, principal.titre, principal.chapo);
  return [...voix].reduce((m, v) => (v[1] > m[1] ? v : m), [theme, voix.get(theme)!] as [string, number])[0];
}

/** Titres de rediffusion ou de direct : moins clairs pour présenter un sujet. */
const SERVICE = /^(replay|(en )?direct|en images|vid[ée]os?|podcast)\b/i;

/** Organismes publics qui font autorité. Reconnus à l'adresse de la source, pas à son nom. */
const OFFICIELS = /^https:\/\/((ansm\.sante|www\.has-sante)\.fr|www\.amf-france\.org|bsky\.app\/profile\/(santepubliquefrance\.fr|meteofrance\.com|insee\.fr|anssi-fr\.bsky\.social))(\/|$)/;

/** Fiches de l'ANSM sur un appareil ou un réactif : adressées aux laboratoires et aux soignants, sauf mention des patients. */
const FICHE = /^https:\/\/ansm\.sante\.fr\/informations-de-securite\//;
const POUR_TOUS = /destinée?s? .*\b(patient|utilisat|porteu|grand public|consommat)/i;
/** Messages où un organisme parle de lui-même ou fait de l'animation. */
const ANIMATION = /^«[^»]*»$|^(re)?d[ée]couvrez\b|^(pause cyber|cyber dico|courrier des statistiques)\b|\bp[èe]re no[ëe]l\b|journ[ée]e mondiale|appel [àa] projets|on vous partage|magnifiques photos|portes ouvertes|vraiment dit|[ée]pisode \d|^il y a \d+ ans|\b(accueillait|a accueilli|m[ée]dailles?|nouveau portail)\b|^le dg de\b/i;
const ALERTE = /\b(vigilance|alerte|[ée]pid[ée]mie|vuln[ée]rabilit[ée]s?|arnaques?|danger|rappel de|risques? de|attention)\b/i;

/** Un organisme officiel suffit s'il informe : ni fiche technique, ni simple message de communication. */
const informe = (l: Ligne) => OFFICIELS.test(l.source)
  && (FICHE.test(l.url) ? POUR_TOUS.test(l.chapo) : ALERTE.test(l.titre) || !ANIMATION.test(l.titre.trim()));

/** Repris par deux médias, information officielle, sujet local ou choisi par un mot favori. */
function estEssentiel(e: Omit<Evenement, 'essentiel'>, lignes: Ligne[]): boolean {
  if (e.motFavori || e.theme === 'local' || lignes.some(informe)) return true;
  // La presse crypto se recopie et vit de partenariats : il faut aussi un média d'un autre domaine.
  return e.medias.length > 1 && lignes.some((l) => l.theme !== 'crypto');
}

function nomAffiche(l: Ligne): string {
  const reseau = reseauDe(l.source);
  return reseau ? `${l.nom} (${reseau})` : l.nom;
}

/** Articles sans les dépêches recopiées mot pour mot : seul le premier média à l'avoir publiée compte. */
function sansCopies(lignes: Ligne[]): Ligne[] {
  const auteurs = new Map<string, string>();
  for (const l of lignes.toReversed()) if (!auteurs.has(empreinte(l))) auteurs.set(empreinte(l), l.media);
  return lignes.filter((l) => auteurs.get(empreinte(l)) === l.media);
}

/** `lignes` : articles d'un même événement, du plus récent au plus ancien. */
function resumer(id: number, lignes: Ligne[], suivi: Suivi, reglages: Reglages): Evenement {
  const rang = (l: Ligne) => (SERVICE.test(l.titre) || reseauDe(l.source) ? -8 : 0) + (l.chapo ? 4 : 0) + (l.priorite === 'haute' ? 2 : 0) + l.fiable;
  const principal = lignes.reduce((m, l) => (rang(l) > rang(m) ? l : m));
  const propres = sansCopies(lignes);
  const luLe = suivi.lus.get(id);
  let misAJour = false;
  if (luLe !== undefined) {
    // Un sujet lu revient quand assez de nouveaux médias en parlent après la lecture.
    const premiers = new Map<string, number>();
    for (const l of propres) premiers.set(l.media, Math.min(premiers.get(l.media) ?? Infinity, l.collecte_le));
    misAJour = [...premiers.values()].filter((p) => p > luLe).length >= reglages.misAJour;
  }
  const texte = `${principal.titre} ${principal.chapo}`;
  const pubs = reglages.antiPub ? lignes.map(raisonPub) : [];
  const e: Omit<Evenement, 'essentiel'> = {
    id,
    titre: principal.titre,
    chapo: principal.chapo,
    theme: themeEvenement(lignes, principal),
    date: lignes[0]!.publie_le,
    medias: [...new Map(propres.map((l) => [l.media, nomAffiche(l)])).values()],
    nbArticles: lignes.length,
    lu: luLe !== undefined && !misAJour,
    misAJour,
    favori: suivi.favoris.get(id) ?? null,
    avis: suivi.avis.get(id) ?? 0,
    motFavori: reglages.motsFavoris.find((m) => contient(texte, m)) ?? null,
    officiel: lignes.some((l) => OFFICIELS.test(l.source)),
    // Un sujet dont un seul article est commercial reste une actualité.
    pub: pubs.length && pubs.every(Boolean) ? pubs[0]! : null,
  };
  return { ...e, essentiel: estEssentiel(e, lignes) };
}

type Gouts = { themes: Map<string, number>; mots: Map<string, number> };

/** Goûts déduits des 👍 et 👎, entre -1 et 1 pour chaque thème et chaque mot. */
function lireGouts(base: Base): Gouts {
  const cumuls = { themes: new Map<string, number[]>(), mots: new Map<string, number[]>() };
  const noter = (carte: Map<string, number[]>, cle: string, v: number) => carte.set(cle, [...(carte.get(cle) ?? []), v]);
  for (const a of base.prepare('SELECT valeur, theme, titre FROM avis').all() as { valeur: number; theme: string; titre: string }[]) {
    noter(cumuls.themes, a.theme, a.valeur);
    for (const m of new Set(mots(a.titre))) noter(cumuls.mots, m, a.valeur);
  }
  // Un seul avis pèse peu ; plusieurs avis concordants pèsent davantage.
  const moyenne = (carte: Map<string, number[]>, prudence: number) =>
    new Map([...carte].map(([c, v]) => [c, v.reduce((s, x) => s + x, 0) / (v.length + prudence)]));
  return { themes: moyenne(cumuls.themes, 3), mots: moyenne(cumuls.mots, 1) };
}

function interet(e: Evenement, gouts: Gouts): number {
  const parMots = mots(e.titre).reduce((s, m) => s + (gouts.mots.get(m) ?? 0), 0);
  const total = (gouts.themes.get(e.theme) ?? 0) + Math.max(-1, Math.min(1, parMots)) + (e.motFavori ? 1.5 : 0);
  return 2 ** (2 * total);
}

/** Vrai si les 👍 ont nettement fait monter ce sujet. */
export const gouteux = (base: Base, e: Evenement) => interet({ ...e, motFavori: null }, lireGouts(base)) > 1.4;

const auNiveau = (e: Evenement, niveau: Niveau) => (niveau === 'pubs' ? e.pub !== null : e.pub === null && (niveau === 'tout' || e.essentiel));

/** Reçu avant `vu`. Une collecte datée du futur, horloge en avance, est ancienne : sinon elle paraîtrait toujours nouvelle. */
const recuAvant = (l: Ligne, vu: number, maintenant: number) => l.collecte_le <= vu || credible(l.collecte_le, maintenant) === 0;

/** Tous les événements correspondant aux filtres, triés. */
export const chercher = (base: Base, f: Filtres, maintenant = Date.now()): Evenement[] =>
  (f.vue === 'lus' ? rassembler(base, f, maintenant) : rassembler(base, f, maintenant).filter((e) => auNiveau(e, f.niveau ?? 'tout')));

/** Vrai si l'utilisateur a masqué le thème ou exclu un mot de ce sujet. */
export const ecarte = (e: Evenement, r: Reglages): boolean => r.themes.some((t) => !t.actif && t.id === e.theme)
  || r.motsExclus.some((m) => contient(`${e.titre} ${e.chapo}`, m));

/** Sans tenir compte du niveau. `depuis` et `nouveaux` : note les sujets qu'un affichage à cette heure ne montrait pas. */
function rassembler(base: Base, f: Filtres, maintenant: number, depuis?: number, nouveaux?: Set<Evenement>): Evenement[] {
  const reglages = lireReglages(base);
  const suivi = lireSuivi(base);
  const vu = f.vu ?? Number.MAX_SAFE_INTEGER;
  const futur = maintenant + MARGE_HORLOGE;
  const trouvables = f.texte === undefined ? null : new Set(trouverSujets(base, f.texte));
  const lignes = (f.vue === 'lus'
    ? base.prepare(`${COLONNES} WHERE a.evenement_id IN (SELECT evenement_id FROM etats) ORDER BY a.publie_le DESC`).all()
    : base.prepare(`${COLONNES} WHERE a.evenement_id IN (SELECT evenement_id FROM articles WHERE publie_le >= ? AND publie_le < ? AND (collecte_le <= ? OR collecte_le > ?))
        AND (a.collecte_le <= ? OR a.collecte_le > ?) ORDER BY a.publie_le DESC`).all(f.debut, f.fin, vu, futur, vu, futur)) as unknown as Ligne[];

  /** Le sujet s'il a sa place dans la liste, avec ces articles-là. */
  const retenir = (id: number, groupe: Ligne[]): Evenement | null => {
    const e = resumer(id, groupe, suivi, reglages);
    if (f.theme && e.theme !== f.theme) return null;
    if (f.vue === 'lus') return e.lu ? e : null;
    return (e.lu && !f.avecLus) || (!f.toutThemes && ecarte(e, reglages)) ? null : e;
  };
  const importance = new Map<number, number>();
  const dates = new Map<Evenement, number>();
  const trouves: Evenement[] = [];
  for (const [id, groupe] of Map.groupBy(lignes, (l) => l.evenement)) {
    if (trouvables && !trouvables.has(id)) continue;
    const e = retenir(id, groupe);
    if (!e) continue;
    trouves.push(e);
    if (f.vue === 'lus') continue;
    if (nouveaux && depuis !== undefined) {
      // Sans article reçu depuis, le sujet était déjà là : inutile de le refaire.
      const avant = groupe.filter((l) => recuAvant(l, depuis, maintenant));
      if (avant.length < groupe.length) {
        const ancien = avant.some((l) => l.publie_le >= f.debut && l.publie_le < f.fin) ? retenir(id, avant) : null;
        if (!ancien || !auNiveau(ancien, f.niveau ?? 'tout')) nouveaux.add(e);
      }
    }
    // Date du dernier article, sans les dates futures : elles mettraient le sujet en tête pendant des jours.
    const date = groupe.find((l) => l.publie_le <= futur)?.publie_le ?? 0;
    dates.set(e, date);
    // Nombre de médias indépendants, priorité de la source, puis fraîcheur (moitié du poids perdue en 18 h).
    const poids = e.medias.length + (groupe.some((l) => l.priorite === 'haute') ? 0.5 : 0);
    importance.set(id, poids * 0.5 ** ((maintenant - date) / (18 * HEURE)));
  }

  if (f.vue === 'lus') return trouves.sort((a, b) => suivi.lus.get(b.id!)! - suivi.lus.get(a.id!)!);
  if (f.tri === 'date') return trouves.sort((a, b) => dates.get(b)! - dates.get(a)!);
  const notes = new Map<Evenement, number>();
  const gouts = f.tri === 'interets' ? lireGouts(base) : null;
  for (const e of trouves) notes.set(e, importance.get(e.id!)! * (gouts ? interet(e, gouts) : 1));
  return trouves.sort((a, b) => notes.get(b)! - notes.get(a)! || dates.get(b)! - dates.get(a)!);
}

/** Tous les sujets conservés, même lus, masqués ou écartés ; seuls ceux de la page demandée sont préparés. */
export function rechercher(base: Base, texte: string, depuis: number, nombre: number): Liste {
  const ids = trouverSujets(base, texte);
  const suivi = lireSuivi(base);
  const reglages = lireReglages(base);
  const requete = base.prepare(`${COLONNES} WHERE a.evenement_id = ? ORDER BY a.publie_le DESC`);
  return { total: ids.length, evenements: ids.slice(depuis, depuis + nombre)
    .map((id) => resumer(id, requete.all(id) as unknown as Ligne[], suivi, reglages)) };
}

export function lister(base: Base, f: Filtres, depuis: number, nombre: number, nouveauxDepuis?: number): Liste {
  const le = Date.now();
  const nouveaux = new Set<Evenement>();
  const tous = rassembler(base, f, le, nouveauxDepuis, nouveaux);
  if (f.vue === 'lus') return { total: tous.length, evenements: tous.slice(depuis, depuis + nombre) };
  const choisis = tous.filter((e) => auNiveau(e, f.niveau ?? 'tout'));
  return {
    ...(nouveauxDepuis !== undefined && { nouveaux: choisis.filter((e) => nouveaux.has(e)).length }),
    le, total: choisis.length, evenements: choisis.slice(depuis, depuis + nombre),
    autres: tous.filter((e) => e.pub === null && !e.essentiel).length, pubs: tous.filter((e) => e.pub !== null).length,
  };
}

export function detail(base: Base, id: number): EvenementDetail | null {
  const lignes = base.prepare(`${COLONNES} WHERE a.evenement_id = ? ORDER BY a.publie_le DESC`).all(id) as unknown as Ligne[];
  if (!lignes.length) return null;
  const articles: ArticleVu[] = lignes.map((l) => (
    { source: l.nom, reseau: reseauDe(l.source), media: l.media, titre: l.titre, chapo: l.chapo, url: l.url, publieLe: l.publie_le }));
  return { ...resumer(id, lignes, lireSuivi(base), lireReglages(base)), articles };
}

function exiger(base: Base, id: number): EvenementDetail {
  const e = detail(base, id);
  if (!e) throw new Invalide('Ce sujet n’existe plus');
  return e;
}

export function marquerLus(base: Base, ids: number[], lu: boolean, maintenant = Date.now()): void {
  const requete = lu
    ? base.prepare(`INSERT INTO etats (evenement_id, lu_le) SELECT id, ? FROM evenements WHERE id = ?
        ON CONFLICT (evenement_id) DO UPDATE SET lu_le = excluded.lu_le`)
    : base.prepare('DELETE FROM etats WHERE ? > 0 AND evenement_id = ?');
  transaction(base, () => {
    for (const id of ids) requete.run(maintenant, id);
  });
}

/** Ajoute un favori avec sa propre copie, qui survit à la suppression des articles. */
export function ajouterFavori(base: Base, id: number, maintenant = Date.now()): number {
  const copie = JSON.stringify(exiger(base, id));
  return Number(base.prepare(`INSERT INTO favoris (id, evenement_id, ajoute_le, copie) VALUES (?, ?, ?, ?)
    ON CONFLICT (evenement_id) DO UPDATE SET retire_le = NULL, copie = excluded.copie RETURNING id`).get(nouveauNumero(base, 'favoris'), id, maintenant, copie)!.id);
}

/** Le retrait est réversible pendant un jour, pour le bouton Annuler. */
export function retirerFavori(base: Base, favori: number, retire: boolean, maintenant = Date.now()): void {
  base.prepare('UPDATE favoris SET retire_le = ? WHERE id = ?').run(retire ? maintenant : null, favori);
}

export const compterFavoris = (base: Base): number => Number(base.prepare('SELECT count(*) AS n FROM favoris WHERE retire_le IS NULL').get()!.n);

export function listerFavoris(base: Base): EvenementDetail[] {
  const reglages = lireReglages(base);
  const suivi = lireSuivi(base);
  return base.prepare('SELECT id, evenement_id, copie FROM favoris WHERE retire_le IS NULL ORDER BY ajoute_le DESC').all()
    .map((l) => {
      const id = l.evenement_id as number | null;
      const vivant = id === null ? null : base.prepare(`${COLONNES} WHERE a.evenement_id = ? ORDER BY a.publie_le DESC`).all(id) as unknown as Ligne[];
      const copie = JSON.parse(String(l.copie)) as EvenementDetail;
      const suite = vivant?.length ? resumer(id!, vivant, suivi, reglages) : { lu: false, misAJour: false, avis: 0 as const };
      return { ...copie, id, favori: Number(l.id), lu: suite.lu, misAJour: suite.misAJour, avis: suite.avis };
    });
}

export function donnerAvis(base: Base, id: number, valeur: -1 | 0 | 1, maintenant = Date.now()): void {
  const e = exiger(base, id);
  base.prepare('DELETE FROM avis WHERE evenement_id = ?').run(id);
  if (valeur) {
    base.prepare('INSERT INTO avis (evenement_id, valeur, le, theme, titre) VALUES (?, ?, ?, ?, ?)')
      .run(id, valeur, maintenant, e.theme, e.titre);
  }
}
