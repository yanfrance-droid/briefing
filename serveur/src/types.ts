// Types échangés entre le serveur et l'interface.
export type Tri = 'importance' | 'date' | 'interets';
export type Priorite = 'haute' | 'normale';
export type Etat = 'attente' | 'pause' | 'ordre' | 'panne' | 'muette';

export interface ArticleVu {
  source: string;
  media: string;
  titre: string;
  chapo: string;
  url: string;
  publieLe: number;
}

export interface Evenement {
  /** null : favori dont les articles d'origine ont été supprimés. */
  id: number | null;
  titre: string;
  chapo: string;
  theme: string;
  date: number;
  medias: string[];
  nbArticles: number;
  lu: boolean;
  misAJour: boolean;
  favori: number | null;
  avis: -1 | 0 | 1;
  motFavori: string | null;
}

export interface EvenementDetail extends Evenement {
  articles: ArticleVu[];
}

export interface Liste {
  total: number;
  evenements: Evenement[];
}

export interface Lieu {
  code: string;
  nom: string;
  codePostal: string;
  departement: string;
  codeDepartement: string;
  codeRegion: string;
}

export interface Reglages {
  themes: { id: string; actif: boolean }[];
  motsFavoris: string[];
  motsExclus: string[];
  lieux: Lieu[];
  tailleTexte: 'normal' | 'grand' | 'tres-grand';
  apparence: 'auto' | 'clair' | 'sombre';
  luAuto: boolean;
  conservation: number;
  misAJour: number;
  nbSujets: number;
  heureSemaine: string;
  heureWeekend: string;
  unAn: boolean;
}

export interface SujetBriefing extends EvenementDetail {
  /** Choisi en partie grâce aux 👍. */
  gout: boolean;
  /** Ajouté après la préparation. */
  nouveau: boolean;
}

export interface FaitPasse {
  titre: string;
  url: string;
  zone: 'monde' | 'france';
}

export interface Briefing {
  jour: string;
  prepareLe: number;
  sujets: SujetBriefing[];
  precedent: string | null;
  suivant: string | null;
  unAn: { jour: string; source: string; faits: FaitPasse[] } | null;
}

export interface Bloc {
  type: 'titre' | 'texte' | 'liste' | 'citation';
  texte: string;
}

export interface Lecture {
  blocs: Bloc[];
  minutes: number;
  /** Le site ne donne que le début. */
  partiel: boolean;
}

export interface SourceVue {
  id: number;
  nom: string;
  url: string;
  theme: string;
  priorite: Priorite;
  active: boolean;
  etat: Etat;
  dernierSucces: number | null;
  dernierArticle: number | null;
  erreur: string | null;
  supprimable: boolean;
}

export interface SourceLocale {
  cle: string;
  nom: string;
  zone: string;
  ajoutee: boolean;
}

export interface EssaiFlux {
  nom: string;
  total: number;
  titres: string[];
}
