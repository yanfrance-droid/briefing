import type { Base } from './base.ts';
import { ISSU_DE, THEMES } from './themes.ts';
import type { Lieu, Reglages } from './types.ts';

/** Liste d'origine jusqu'à la version 0.8.0, enregistrée telle quelle par un import : elle suit la nouvelle. */
const ANCIENS_MOTS = ['attentat', 'attaque terroriste', 'attaque au couteau', 'fusillade', 'prise d’otages', 'explosion', 'séisme',
  'tremblement de terre', 'tsunami', 'évacuation', 'évacués', 'accident nucléaire', 'crash', 'déraillement', 'état d’urgence',
  'couvre-feu', 'confinement', 'coup d’État', 'alerte enlèvement', 'rupture de barrage', 'cyclone', 'éruption'];

const MOTS_083 = [...ANCIENS_MOTS, 'bombardement', 'effondrement', 'nuage toxique', 'panne d’électricité géante', 'mort du président',
  'incendie', 'inondations', 'avalanche', 'naufrage', 'collision', 'véhicule dans la foule'];

export const DEFAUTS: Reglages = {
  themes: THEMES.map((id) => ({ id, actif: true })),
  motsFavoris: [],
  motsExclus: [],
  antiPub: true,
  lieux: [],
  tailleTexte: 'normal',
  apparence: 'auto',
  luAuto: false,
  conservation: 90,
  misAJour: 2,
  nbSujets: 10,
  heureSemaine: '05:00',
  heureWeekend: '05:00',
  unAn: true,
  alerteMeteo: true,
  alerteCrues: true,
  alerteActu: true,
  alerteImportante: true,
  // Certains reconnaissent aussi d'autres façons d'écrire : voir FAMILLES dans urgences.ts.
  motsUrgents: [...MOTS_083, 'tempête', 'glissement de terrain', 'mouvement de foule', 'pandémie'],
  sauvegardeAuto: true,
  sauvegardeHeure: '03:30',
  sauvegardeFrequence: 'jour',
  sauvegardeJour: 0,
  sauvegardesGardees: 7,
};

/** Demande incorrecte : le message est montré à l'utilisateur. */
export class Invalide extends Error {}
/** Panne passagère d'un site : réessayer a un sens, contrairement à un refus. */
export class Injoignable extends Invalide {}

const choix = <T>(valeurs: readonly T[]) => (v: unknown): T => {
  if (!valeurs.includes(v as T)) throw new Invalide('Réglage incorrect');
  return v as T;
};

function motsCles(v: unknown): string[] {
  if (!Array.isArray(v) || v.length > 100) throw new Invalide('Trop de mots-clés');
  const mots = v.map((m) => {
    if (typeof m !== 'string' || m.length > 60) throw new Invalide('Mot-clé incorrect');
    return m.trim().replace(/\s+/g, ' ');
  }).filter((m) => /[\p{L}\p{N}]/u.test(m));
  return [...new Set(mots)];
}

function themes(v: unknown): Reglages['themes'] {
  if (!Array.isArray(v)) throw new Invalide('Thèmes incorrects');
  const recus = v.filter((t) => THEMES.includes(t?.id)).map((t) => ({ id: String(t.id), actif: t.actif !== false }));
  const uniques = [...new Map(recus.map((t) => [t.id, t])).values()];
  // Un thème ajouté par une nouvelle version se place après celui dont il est issu, et reste masqué s'il l'était ; sinon à la fin.
  let precedent = '';
  for (const id of THEMES) {
    if (!uniques.some((u) => u.id === id)) {
      const parent = uniques.findIndex((u) => u.id === ISSU_DE[id]);
      const voisin = ISSU_DE[precedent] === ISSU_DE[id] ? uniques.findIndex((u) => u.id === precedent) : -1;
      uniques.splice(parent < 0 ? uniques.length : Math.max(parent, voisin === parent + 1 ? voisin : parent) + 1, 0, { id, actif: uniques[parent]?.actif ?? true });
    }
    precedent = id;
  }
  return uniques;
}

function lieux(v: unknown): Lieu[] {
  if (!Array.isArray(v) || v.length > 10) throw new Invalide('10 lieux au maximum');
  const champs = ['code', 'nom', 'codePostal', 'departement', 'codeDepartement', 'codeRegion'] as const;
  return v.map((l) => Object.fromEntries(champs.map((c) => {
    if (typeof l?.[c] !== 'string' || l[c].length > 80) throw new Invalide('Lieu incorrect');
    return [c, l[c]];
  })) as unknown as Lieu);
}

function heure(v: unknown): string {
  if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new Invalide('Heure incorrecte');
  return v;
}

const REGLES: { [C in keyof Reglages]: (v: unknown) => Reglages[C] } = {
  themes,
  motsFavoris: motsCles,
  motsExclus: motsCles,
  antiPub: choix([true, false]),
  lieux,
  tailleTexte: choix(['normal', 'grand', 'tres-grand'] as const),
  apparence: choix(['auto', 'clair', 'sombre'] as const),
  luAuto: choix([true, false]),
  conservation: choix([45, 90, 180, 365]),
  misAJour: choix([1, 2, 3, 5]),
  nbSujets: choix([5, 8, 10]),
  heureSemaine: heure,
  heureWeekend: heure,
  unAn: choix([true, false]),
  alerteMeteo: choix([true, false]),
  alerteCrues: choix([true, false]),
  alerteActu: choix([true, false]),
  alerteImportante: choix([true, false]),
  motsUrgents: motsCles,
  sauvegardeAuto: choix([true, false]),
  sauvegardeHeure: heure,
  sauvegardeFrequence: choix(['jour', 'semaine'] as const),
  sauvegardeJour: choix([0, 1, 2, 3, 4, 5, 6]),
  sauvegardesGardees: choix([3, 7, 14, 30]),
};

export function lireReglages(base: Base): Reglages {
  const lignes = base.prepare('SELECT cle, valeur FROM reglages').all() as { cle: string; valeur: string }[];
  const lus = Object.fromEntries(lignes.map((l) => [l.cle, JSON.parse(l.valeur)])) as Partial<Reglages>;
  // Une ancienne liste jamais modifiée suit la nouvelle ; une liste personnelle est gardée telle quelle.
  if ([ANCIENS_MOTS, MOTS_083].some((m) => JSON.stringify(lus.motsUrgents) === JSON.stringify(m))) delete lus.motsUrgents;
  // Avant la 0.8.5, un seul réglage coupait les alertes rouges et orange.
  lus.alerteImportante ??= lus.alerteActu ?? DEFAUTS.alerteImportante;
  return { ...DEFAUTS, ...lus, themes: themes(lus.themes ?? DEFAUTS.themes) };
}

export function validerReglages(demande: Record<string, unknown>): Partial<Reglages> {
  return Object.fromEntries(Object.entries(demande).map(([cle, valeur]) => {
    if (!Object.hasOwn(REGLES, cle)) throw new Invalide('Réglage inconnu');
    return [cle, REGLES[cle as keyof Reglages](valeur)];
  }));
}

/** Applique un seul changement à la liste actuelle, au lieu de la remplacer par celle, peut-être ancienne, d'un appareil. */
export function changerListe(base: Base, d: Record<string, unknown>): Reglages {
  const r = lireReglages(base);
  switch (d.liste) {
    case 'motsFavoris': case 'motsExclus': case 'motsUrgents':
      return modifierReglages(base, { [d.liste]: [...r[d.liste].filter((m) => m !== d.retirer), ...(d.ajouter === undefined ? [] : [d.ajouter])] });
    case 'lieux': {
      const reste = r.lieux.filter((l) => l.code !== d.retirer);
      const nouveau = d.ajouter === undefined ? [] : lieux([d.ajouter]).filter((n) => !reste.some((l) => l.code === n.code));
      return modifierReglages(base, { lieux: [...reste, ...nouveau] });
    }
    case 'themes': {
      const rang = r.themes.findIndex((t) => t.id === d.id);
      if (rang < 0) throw new Invalide('Thème inconnu');
      const theme = { ...r.themes[rang]!, ...(typeof d.actif === 'boolean' && { actif: d.actif }) };
      const pas = d.deplacer === 1 || d.deplacer === -1 ? d.deplacer : 0;
      return modifierReglages(base, { themes: r.themes.toSpliced(rang, 1).toSpliced(Math.max(0, rang + pas), 0, theme) });
    }
    default: throw new Invalide('Réglage inconnu');
  }
}

export function modifierReglages(base: Base, demande: Record<string, unknown>): Reglages {
  const valides = Object.entries(validerReglages(demande));
  const ecrire = base.prepare('INSERT INTO reglages (cle, valeur) VALUES (?, ?) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur');
  for (const [cle, valeur] of valides) ecrire.run(cle, JSON.stringify(valeur));
  return lireReglages(base);
}
