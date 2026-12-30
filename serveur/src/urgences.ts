import type { Base } from './base.ts';
import { HEURE, JOUR, MINUTE } from './config.ts';
import { empreinte } from './doublons.ts';
import { contient } from './evenements.ts';
import { ETRANGER } from './themes.ts';

export const REGLES_URGENCE = {
  /** Même info grave publiée par autant de médias fiables pendant cette durée. */
  medias: 3,
  fenetre: 30 * MINUTE,
  /** Sans mot grave, un sujet repris aussi vite par autant de médias est important. */
  mediasImportant: 6,
  fenetreImportant: 60 * MINUTE,
  /** Articles sur les mêmes pays à partir desquels un conflit n'est plus une nouvelle. */
  conflitConnu: 3,
};

export interface ArticleUrgence { media: string; titre: string; chapo: string; publieLe: number }

const simple = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’]/g, "'").replace(/[\u00a0\u202f]/g, ' ').toLowerCase();

/** Autres façons d'écrire un mot grave de la liste, et conditions pour qu'il compte. */
interface Famille {
  motif: RegExp;
  /** Ne compte que si un titre du sujet annonce plusieurs victimes : les petits incendies sont quotidiens. */
  bilan?: true;
  /** Ne compte que si ces pays n'étaient pas déjà en conflit les jours précédents. */
  conflit?: true;
}
const CONFLIT = /\b(bombard(ee?s?|ent|ements?)|frapp\w+ (aerien|militair|americain|russe|israelien|iranien|chinois|de precision|sur l|contre l|contre d)\w*|(mene|lance)\w* (une|des) frappes?|attaques? (aerienn|de missile|de drone)\w*|tirs? de missiles?|guerre (est )?declaree|declar\w+ (de |la )*guerre|troupes .{0,30}frontiere|offensive (militaire|terrestre)|invasion|envahi\w*)\b/;
const FAMILLES: Record<string, Famille> = {
  'fusillade': { motif: /\b(fusillades?|tueries?|coups? de feu|(ouvre|ouvrent|ouvert) le feu|tireurs?|tirs (dans|devant|contre) (un|une|la|le|l'|des))\b/ },
  'attaque au couteau': { motif: /\b(attaques? au couteau|poignard\w+ (plusieurs|deux|trois|quatre|cinq|des))\b/ },
  'crash': { motif: /\b(crash(s|es)?|avions? .{0,40}(s'ecrase\w*|s'est ecrase|disparait|disparu)|accident d'avion)\b/ },
  'déraillement': { motif: /\b(train|tgv|ter|metro|tramway|rer|wagons?)\b.{0,40}\bderail\w+|\bderail\w+.{0,40}\b(train|tgv|ter|metro|tramway|rer|wagons?)\b/ },
  'effondrement': { motif: /\b(immeubles?|ponts?|batiments?|tunnels?|barrages?|viaducs?|tribunes?|toit|mines?|ecoles?|hotels?)\b.{0,40}\b(effondr|ecroul)\w+|\b(effondr|ecroul)\w+.{0,40}\b(immeubles?|ponts?|batiments?|tunnels?|barrages?|viaducs?|tribunes?|toit|mines?|ecoles?|hotels?)\b/ },
  'nuage toxique': { motif: /\b(nuages?|gaz|fumees?) toxiques?\b|\b(population|habitants|riverains)\b.{0,20}\bconfinee?s?\b|\baccident chimique\b/ },
  'panne d’électricité géante': { motif: /\bblack-?out\b|\bpanne (geante|generale|massive)\b|\bpannes? d'electricite (geante|generale|massive)|\b(pays|capitale|region|sud|nord|est|ouest|ile|millions) .{0,40}prive\w* d'electricite\b/ },
  'mort du président': { motif: /\b(mort|deces|assassinat) (du |de la |d'un )(president(e)?(?! (du|des|d'|de l'|de la (?!republique)))|chef de l'etat|premier ministre|premiere ministre|pape|roi|reine)\b|\b(president(e)?( de la republique)?|chef de l'etat|premiere? ministre|pape|roi|reine)( \w+){0,3} (est mort|est decede|assassine|est morte|est decedee)/ },
  'incendie': { motif: /\b(incendies?|en feu|embrase\w*)\b/, bilan: true },
  'inondations': { motif: /\b(inondations?|crues? (eclair|subite)s?|coulees? de boue)\b/, bilan: true },
  'avalanche': { motif: /\bavalanches?\b/, bilan: true },
  'naufrage': { motif: /\b(naufrages?|chavir\w+|(ferry|navire|bateau|paquebot|chalutier) coule)\b/, bilan: true },
  'collision': { motif: /\b(collisions?|se percutent|accident (de|d'un) (car|bus|train|tramway|metro|telepherique)|(car|bus|telecabine) .{0,40}(ravin|renverse|chute))\b/, bilan: true },
  'véhicule dans la foule': { motif: /\b(fonce\w*|precipite\w*) .{0,25}\b(foule|passants|pietons|marche de noel|terrasse)\b|\bvoiture[- ]belier .{0,20}(foule|passants|pietons)\b/ },
  'bombardement': { motif: CONFLIT, conflit: true },
};
const BILAN = /\b(morts|mortes|tues|tuees|victimes|disparus|meurtri\w+|meurent)\b/;
/** Annonce de décès, même d'un seul. */
const MORTS = /\b(morts|mortes|tues|tuees|meurtri\w+|meurent|une? mort|une morte|(fait|faisant) .{0,20}victimes)\b/;

/** Procès et commémorations : jamais une urgence, même avec un bilan. « Condamne l'attentat » est une réaction, pas un jugement. */
const JUGE = /\b(proces|jugee?s? (pour|coupable|en appel)|verdict|condamn(ee?s?|ations?)(?! (l'|la |le |les |cet|ce |fermement|une? |par le passe))|commemor\w+|hommages?|honore\w*|\w+ ans apres|mois apres|il y a \w+ ans)\b|(?<!(d'un|fete d'|soiree d'|diner d'|gouter d') ?)\banniversaire\b/;
/** Exercices et faux bilans : jamais une urgence. Mais on peut mourir « pendant un exercice » ou « dans l'exercice de ses fonctions ». */
const EXERCICE = /(?<!\b(pendant|durant|lors|cours|plein|apres|dans)( d'| de)?( ?(une?|des|l'|cet|cette|les?|la))? ?)\b(exercices?|simulations?)\b(?! (de (ses|leurs?|sa|son)|du (pouvoir|culte|metier))\b)|\bfaux (morts?|blesses|attentats?|tireurs?)\b|\bfausses? (victimes?|attaques?|alertes?)\b|\bficti(f|fs|ve|ves)\b/;
/** Récits d'après-coup : écartés, sauf si le titre annonce des morts. */
const APRES_COUP = /\b(apres l'|temoignages?|temoignent|jugee?s?|simulation|exercices?)|\bsurvivant\w*(?!.{0,30}\b(recherch|coince|extrai|degage|decombres|sauvete))/;
/** Vraies images : prix, politique, Bourse, buts. Toujours écartées : « explosion du nombre de morts » n'est pas une explosion. */
const FIGURE = new RegExp([
  /\bexplosions? (offensives?|(des?|du|de la|de l'|d')\s?(prix|factures?|couts?|cas|ventes?|nombre|demandes?|dettes?|chomage|inegalites|violences?|arrets|tarifs|loyers|depenses|usages?|joie|couleurs?|saveurs?|trafic|fraudes?|cyberattaques|ia|intelligence))\b/,
  /\b(seismes?|tsunamis?|eruptions?|explosions?|crashs?|cyclones?) (politiques?|boursiers?|economiques?|financiers?|mediatiques?|judiciaires?|social|sociale|diplomatiques?|culturel|cutanee?s?|electoral|solaires?|test)\b/,
  /\bseisme (pour|dans|a|chez) (la |le |les |l')?(droite|gauche|parti|centre|monde|football|foot|rugby|sport|bourse|industrie|macronie|rn|ps|lr|lfi)\b/,
  /\b(films?|series?|romans?|livres?|albums?|documentaires?|bd|piece) (sur|qui|consacre\w*|inspire\w*|raconte\w*|retrace\w*|revient)\b/,
  /\b(fusillades?|tueries?) (de buts|offensive|verbale|mediatique)\b/, /\bcrash[- ]tests?\b/, /\binvasion (de|d')\s?(moustiques?|punaises|rats|frelons|meduses|criquets|algues|touristes)\b/, /\bconfinement (de 2020|du covid)\b/,
].map((r) => r.source).join('|'));
/** Mots de contexte : ils font douter d'« explosion » ou de « crash », mais une attaque ou des morts peuvent survenir dans un cinéma. */
const DOUTEUX = /\b(bourses?|marches financiers|wall street|cac 40|bitcoin|cryptos?|box-office|films?|series?|romans?|albums?|jeux? video|cinemas?|documentaires?|joueurs?|joueuses?|civiere|capitaine|match|mi-temps|pilote de f1)\b/;
/** Dans ces domaines, « explosion », « crash » ou « séisme » sont presque toujours des images. */
const IMAGES = new Set(['sport', 'culture', 'finance', 'crypto', 'tech']);
const ATTAQUE = /\b(attentats?|attaques? (terroriste|au couteau|armee|a la bombe)s?|fusillades?|tueries?|prises? d'otages|coups? de feu|(ouvre|ouvrent|ouvert) le feu)\b/;

const grave = (titre: string, mot: string): boolean =>
  (Object.hasOwn(FAMILLES, mot) ? FAMILLES[mot]!.motif.test(simple(titre)) : contient(titre, mot));

/** Heure à laquelle assez de médias différents ont publié dans la durée donnée, ou null. */
function rafale(articles: ArticleUrgence[], nombre: number, fenetre: number): number | null {
  const tries = [...articles].sort((a, b) => a.publieLe - b.publieLe);
  for (const premier of tries) {
    const medias = new Map<string, string>();
    for (const a of tries) {
      if (a.publieLe < premier.publieLe || a.publieLe > premier.publieLe + fenetre) continue;
      // Une même dépêche reprise mot pour mot compte pour un seul média.
      const texte = empreinte(a);
      if (!medias.has(a.media) && ![...medias.values()].includes(texte)) medias.set(a.media, texte);
      if (medias.size >= nombre) return a.publieLe;
    }
  }
  return null;
}

/** Un conflit armé se passe quelque part : sans pays ni armée cités, « guerre » ou « bombarder » sont des images. */
const paysCite = (articles: ArticleUrgence[]) => articles.some((a) => {
  const t = simple(a.titre);
  return ETRANGER.test(t) || /\b(la france|troupes|armee|missiles?)\b/.test(t);
});

/** Vrai si le mot grave d'un titre est à prendre au premier degré, et au présent. */
function reel(t: string, theme: string): boolean {
  if (JUGE.test(t) || EXERCICE.test(t) || FIGURE.test(t)) return false;
  if (MORTS.test(t)) return true;
  return !APRES_COUP.test(t) && ((!DOUTEUX.test(t) && !IMAGES.has(theme)) || ATTAQUE.test(t) || FAMILLES.effondrement!.motif.test(t));
}

/** Heure à laquelle un sujet est devenu une urgence, ou null. `connu` : ce conflit dure déjà depuis plusieurs jours. */
export function devenuUrgent(articles: ArticleUrgence[], mots: string[], theme = '', connu: () => boolean = () => false): number | null {
  const lisibles = articles.filter((a) => reel(simple(a.titre), theme));
  const bilan = articles.some((a) => BILAN.test(simple(a.titre)));
  const utiles = (conflit: boolean) => mots.filter((m) => {
    const f = Object.hasOwn(FAMILLES, m) ? FAMILLES[m]! : {} as Partial<Famille>;
    return !!f.conflit === conflit && (!f.bilan || bilan);
  });
  // Un seul titre ne suffit pas : un mot peut être employé au sens figuré.
  const assez = (liste: string[]) => new Set(lisibles.filter((a) => liste.some((m) => grave(a.titre, m))).map((a) => a.media)).size >= 2;
  if (!assez(utiles(false)) && !(paysCite(articles) && assez(utiles(true)) && !connu())) return null;
  return rafale(articles, REGLES_URGENCE.medias, REGLES_URGENCE.fenetre);
}

/** Heure à laquelle un sujet a été repris très vite par beaucoup de médias, ou null. Les résultats sportifs le sont toujours. */
export const devenuImportant = (articles: ArticleUrgence[], theme = ''): number | null =>
  (theme === 'sport' ? null : rafale(articles, REGLES_URGENCE.mediasImportant, REGLES_URGENCE.fenetreImportant));

/** Présents dans toutes les crises : ils ne disent pas laquelle. */
const PARTOUT = /^(etat|amer|trum|vanc|wash|onu|otan|unio|brux)/;
const PAYS = new RegExp(ETRANGER.source, 'g');
/** Pays cités, réduits à quatre lettres pour réunir « Russie » et « russe ». */
const pays = (titres: string[]) => new Set(titres.flatMap((t) => simple(t).match(PAYS) ?? []).map((p) => p.slice(0, 4)).filter((p) => !PARTOUT.test(p)));

/** Vrai si tous les pays cités étaient déjà au cœur d'un conflit les jours précédents : une frappe de plus n'est pas une urgence. */
export function conflitConnu(base: Base, titres: string[], debut: number): boolean {
  const cites = pays(titres);
  if (!cites.size) return false;
  const avant = base.prepare('SELECT titre FROM articles WHERE publie_le >= ? AND publie_le < ?').all(debut - 4 * JOUR, debut - 12 * HEURE)
    .map((l) => simple(String(l.titre))).filter((t) => /\b(guerre|frappes?|missiles?|drones?|troupes|armee|offensive|bombard\w+)\b/.test(t))
    .map((t) => pays([t]));
  return [...cites].every((p) => avant.filter((a) => a.has(p)).length >= REGLES_URGENCE.conflitConnu);
}
