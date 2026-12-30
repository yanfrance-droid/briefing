import type { Base } from './base.ts';
import { HEURE } from './config.ts';
import type { ArticleRecu } from './flux.ts';

type Texte = Pick<ArticleRecu, 'titre' | 'chapo' | 'publieLe'>;

/** Réglages établis sur de vrais articles : voir docs/decisions.md. */
export const REGLAGES = {
  /** Écart maximal entre deux articles d'un même événement. */
  fenetre: 48 * HEURE,
  /** Ressemblance minimale avec un article d'un autre média. */
  seuil: 0.26,
  /** Au sein d'un même média, les titres types (programmes, fiches) se ressemblent trop. */
  seuilMemeMedia: 0.45,
  /** Ressemblance moyenne minimale avec tout l'événement : évite les regroupements en chaîne. */
  seuilMoyen: 0.18,
  poidsTitre: 2,
};

const MOTS_VIDES = new Set((
  'a au aux avec ce ces cet cette comme comment contre dans de des depuis deux du elle elles en encore entre est et '
  + 'etait etaient ete etre fait faire font il ils je la le les leur leurs lors lui ma mais meme mes moins mon ne ni nos '
  + 'notre nous on ont or ou par pas plus peu peut pour pourquoi pres qu quand que quel quelle quelles quels qui quoi '
  + 'sa sans se selon sera ses si son sont sous sur ta te tes toi ton tous tout toute toutes tres trois tu un une vers '
  + 'voici vos votre vous y afin ainsi alors apres avant avoir aussi autre autres car cela celle celui ceux chez dont '
  + 'donc jusqu lorsqu notamment puis quelque quelques soit direct video videos info infos article heure chaine voir '
  + 'lundi mardi mercredi jeudi vendredi samedi dimanche'
).split(' '));

/** Texte réduit à ses lettres et chiffres : le même pour une dépêche recopiée mot pour mot. */
export const empreinte = (a: { titre: string; chapo: string }): string =>
  `${a.titre}${a.chapo}`.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Mots significatifs, sans accents ni pluriel simple. */
export function mots(texte: string): string[] {
  return (texte.replace(/œ/gi, 'oe').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((m) => !MOTS_VIDES.has(m) && (m.length > 1 || /\d/.test(m)))
    .map((m) => (m.length > 4 ? m.replace(/[sx]$/, '') : m));
}

type Vecteur = Map<string, number>;

/** Ressemblance de deux vecteurs normés, de 0 à 1. */
export function ressemblance(a: Vecteur, b: Vecteur): number {
  const [petit, grand] = a.size < b.size ? [a, b] : [b, a];
  let total = 0;
  for (const [mot, poids] of petit) total += poids * (grand.get(mot) ?? 0);
  return total;
}

/** Rattache un article à un événement existant, d'après les mots rares partagés. */
export class Regroupeur {
  private readonly frequences = new Map<string, number>();
  private documents = 0;
  private readonly connus: { evenement: number; media: string; publieLe: number; vecteur: Vecteur }[] = [];

  constructor(base: Base, recus: Texte[]) {
    let debut = Infinity;
    for (const a of recus) debut = Math.min(debut, a.publieLe);
    const voisins = base.prepare(
      `SELECT a.evenement_id AS evenement, a.titre, a.chapo, a.publie_le AS publieLe, s.media
       FROM articles a JOIN sources s ON s.id = a.source_id WHERE a.publie_le >= ?`,
    ).all(debut - REGLAGES.fenetre) as unknown as (Texte & { evenement: number; media: string })[];
    for (const a of [...voisins, ...recus]) this.compter(a);
    for (const a of voisins) this.ajouter(a, a.media, a.evenement);
  }

  private compter(a: Texte): void {
    this.documents++;
    for (const m of new Set(mots(`${a.titre} ${a.chapo}`))) {
      this.frequences.set(m, (this.frequences.get(m) ?? 0) + 1);
    }
  }

  vecteur(a: Texte): Vecteur {
    const v: Vecteur = new Map();
    for (const m of mots(a.chapo)) v.set(m, 1);
    for (const m of mots(a.titre)) v.set(m, REGLAGES.poidsTitre);
    let somme = 0;
    for (const [m, poids] of v) {
      const p = poids * Math.log(1 + this.documents / (this.frequences.get(m) ?? 1));
      v.set(m, p);
      somme += p * p;
    }
    const norme = Math.sqrt(somme) || 1;
    for (const [m, p] of v) v.set(m, p / norme);
    return v;
  }

  ajouter(a: Texte, media: string, evenement: number): void {
    this.connus.push({ evenement, media, publieLe: a.publieLe, vecteur: this.vecteur(a) });
  }

  /** Événement correspondant, ou undefined si l'article en ouvre un nouveau. */
  trouver(a: Texte, media: string): number | undefined {
    const v = this.vecteur(a);
    const candidats = new Map<number, { proche: boolean; max: number; somme: number; nombre: number }>();
    for (const c of this.connus) {
      if (Math.abs(c.publieLe - a.publieLe) > REGLAGES.fenetre) continue;
      const score = ressemblance(v, c.vecteur);
      const e = candidats.get(c.evenement) ?? { proche: false, max: 0, somme: 0, nombre: 0 };
      const proche = score >= (c.media === media ? REGLAGES.seuilMemeMedia : REGLAGES.seuil);
      candidats.set(c.evenement, { proche: e.proche || proche, max: Math.max(e.max, score), somme: e.somme + score, nombre: e.nombre + 1 });
    }
    let meilleur: number | undefined;
    let record = 0;
    for (const [evenement, { proche, max, somme, nombre }] of candidats) {
      if (proche && somme / nombre >= REGLAGES.seuilMoyen && max > record) {
        meilleur = evenement;
        record = max;
      }
    }
    return meilleur;
  }
}
