// Types échangés entre le serveur et l'interface.
export type Tri = 'importance' | 'date' | 'interets';
export type Priorite = 'haute' | 'normale';
export type Etat = 'attente' | 'pause' | 'ordre' | 'panne' | 'muette';

export interface ArticleVu {
  source: string;
  /** « Bluesky » ou « Mastodon » ; absent des favoris enregistrés avant la version 0.5.0. */
  reseau?: string | null;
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
  /** Une source officielle en parle : agence sanitaire, Météo-France, Insee, AMF… */
  officiel: boolean;
  /** Montré dans « L'essentiel ». */
  essentiel: boolean;
  /** Raison pour laquelle le filtre anti-pub l'écarte. */
  pub: string | null;
}

export type Niveau = 'essentiel' | 'tout' | 'pubs';

export interface EvenementDetail extends Evenement {
  articles: ArticleVu[];
}

export interface Liste {
  total: number;
  /** Heure du serveur : « Tout lu » ne marque que ce qui était reçu à ce moment-là. */
  le?: number;
  /** Sujets absents de cette même liste à l'heure demandée (`nouveauxDepuis`). */
  nouveaux?: number;
  evenements: Evenement[];
  /** Sujets des mêmes filtres absents de cette liste : hors de l'essentiel, et écartés comme publicités. */
  autres?: number;
  pubs?: number;
}

/** Nombres affichés sur les boutons du menu. */
export interface Nombres {
  /** Sujets à lire du dernier briefing. */
  briefing: number;
  /** Sujets à lire pour les filtres d'Actualités ; absent si aucun filtre n'est demandé, car long à compter. */
  fil?: number;
  favoris: number;
}

/** Un seul changement dans une liste de réglages : un autre appareil a pu la modifier entre-temps. */
export type ChangementListe =
  | { liste: 'motsFavoris' | 'motsExclus' | 'motsUrgents'; ajouter?: string; retirer?: string }
  | { liste: 'lieux'; ajouter?: Lieu; retirer?: string }
  | { liste: 'themes'; id: string; actif?: boolean; deplacer?: -1 | 1 };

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
  antiPub: boolean;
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
  alerteMeteo: boolean;
  alerteCrues: boolean;
  /** Infos urgentes, en rouge. */
  alerteActu: boolean;
  /** Actualités importantes, en orange. */
  alerteImportante: boolean;
  motsUrgents: string[];
  sauvegardeAuto: boolean;
  sauvegardeHeure: string;
  sauvegardeFrequence: 'jour' | 'semaine';
  /** 0 : dimanche ; utilisé seulement si la fréquence est la semaine. */
  sauvegardeJour: number;
  sauvegardesGardees: number;
}

/** 1 : jaune, 2 : orange, 3 : rouge. */
export type NiveauAlerte = 1 | 2 | 3;

export interface Alerte {
  cle: string;
  type: 'meteo' | 'crues' | 'actu' | 'test';
  niveau: NiveauAlerte;
  titre: string;
  lieu: string;
  detail: string;
  conseil: string;
  url: string | null;
  evenement: number | null;
  debut: number | null;
  fin: number | null;
}

export interface Alertes {
  alertes: Alerte[];
  /** Services officiels sans réponse : l'absence d'alerte ne prouve alors rien. */
  muets: { service: 'meteo' | 'crues'; depuis: number | null }[];
  /** Services qui ont répondu, mais dont une alerte n'a pas pu être lue ou située. `cours` : rivières ou zones en cause, vide si leur nom manque. */
  incertains: { service: 'meteo' | 'crues'; cours: string }[];
  /** Dernière réponse des services officiels ; null sans lieu choisi. */
  verifieLe: { meteo: number | null; crues: number | null } | null;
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
  reseau: string | null;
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

export type Origine = 'auto' | 'manuelle' | 'mise-a-jour' | 'import' | 'restauration' | 'autre';

export interface SauvegardeVue {
  nom: string;
  origine: Origine;
  le: number;
  taille: number;
  /** null : pas encore contrôlée. */
  controle: Controle | null;
}

/** Résultat du dernier contrôle d'une sauvegarde. */
export interface Controle {
  le: number;
  ok: boolean;
  detail: string;
}

export type ActionJournal = 'sauvegarde-auto' | 'sauvegarde-manuelle' | 'sauvegarde-mise-a-jour' | 'restauration' | 'verification'
  | 'import' | 'export' | 'suppression' | 'mise-a-jour' | 'retour-version' | 'source' | 'meteo' | 'crues' | 'disque' | 'horloge' | 'demarrage' | 'arret' | 'erreur';

export type GenreJournal = 'sauvegardes' | 'sources' | 'systeme';

export interface LigneJournal {
  /** Dernière fois. */
  le: number;
  /** Première fois, si la ligne s'est répétée. */
  depuis: number;
  fois: number;
  code: string;
  genre: GenreJournal;
  titre: string;
  ok: boolean;
  detail: string;
}

/** Problème en cours, affiché dans l'état général. */
export interface Probleme {
  titre: string;
  detail: string;
}

export interface EtatDonnees {
  /** Emplacement tel que vu sur la machine. */
  dossier: string;
  /** De la plus récente à la plus ancienne. */
  sauvegardes: SauvegardeVue[];
  probleme: 'echec' | 'retard' | null;
}

/** Ce qu'un import ajouterait. */
export interface ApercuImport {
  exporteLe: number;
  sources: number;
  favoris: number;
  avis: number;
  /** Durée en jours, si l'import raccourcit la conservation actuelle. */
  conservationReduite: number | null;
}
