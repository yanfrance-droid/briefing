import type { Base } from './base.ts';
import { HEURE, JOUR, MINUTE } from './config.ts';
import { empreinte } from './doublons.ts';
import { contient } from './evenements.ts';
import { ETRANGER } from './themes.ts';

export const REGLES_URGENCE = {
  /** Même info grave publiée par autant de médias fiables pendant cette durée. */
  medias: 3,
  fenetre: 3 * HEURE,
  /** Au-delà, depuis le premier titre qui l'annonce, un fait grave n'est plus une nouvelle. */
  fraicheur: 12 * HEURE,
  /** Morts ou disparus à partir desquels un accident est grave. */
  victimes: 3,
  /** Sans mot grave, un sujet repris aussi vite par autant de médias est important. */
  mediasImportant: 6,
  fenetreImportant: 60 * MINUTE,
  /** Articles sur les mêmes pays à partir desquels un conflit n'est plus une nouvelle. */
  conflitConnu: 3,
};

export interface ArticleUrgence { media: string; titre: string; chapo: string; publieLe: number }

const simple = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’]/g, "'").replace(/[\u00a0\u202f]/g, ' ').toLowerCase();

interface Famille {
  /** Le fait lui-même, dans un titre sans accents ni majuscules. */
  motif: RegExp;
  /** Grave sans attendre de bilan : toujours, ou si un titre du sujet correspond. */
  office?: true | RegExp;
  /** Écarte la gravité d'office ; un lourd bilan la rétablit. */
  sauf?: RegExp;
  /** Sans gravité certaine, ne donne même pas d'alerte orange. */
  courant?: true;
  /** Ne compte que si ces pays n'étaient pas déjà en conflit les jours précédents. */
  conflit?: true;
}
const LIEU_PUBLIC = /\b(ecoles?|colleges?|lycees?|universites?|campus|gares?|metro|train|tgv|rer|bus|aeroport|eglises?|synagogues?|mosquees?|temple|cathedrale|marche|supermarches?|centre commercial|magasins?|hopital|cinemas?|theatre|concert|festival|stade|match|anniversaire|foule|tribunal|pendant un proces|mairie|discotheque|boite de nuit|plage|ceremonie|parade|defile|restaurant|terrasse)\b/;
const PLUSIEURS = /\b(plusieurs|des dizaines de|une dizaine de) (\w+ ){0,2}(blesse\w*|victimes|personnes|passants|passagers)\b/;
const PRIVE = /\b(reglements? de comptes?|trafic|narco\w*|stupefiants|point de deal|feminicide|compagne|conjoint|epouse|ex-mari|rixe)\b/;
const INOFFENSIF = /\b(aucun(e)? (blesse|mort|victime|degat)|pas (de|fait de) (blesse|mort|victime|degat)|sans (gravite|danger|faire de)|blesses? legers?|legerement blesse|(sont|et) saufs?|plus de peur|spectacle|touristes|fret|marchandises)/;
const DIRIGEANT = "(president(e)?(?! (du|des|d'|de l'|de la (?!republique)))|chef de l'etat|premiere? ministre|pape|souverain pontife|roi(?! des| du (?!maroc|danemark|royaume)| de la )|reine(?! des))";
const BATIMENT = '(immeubles?|ponts?|batiments?|tunnels?|barrages?|viaducs?|tribunes?|toit|mines?|ecoles?|hotels?)';
const RAIL = '(train|tgv|ter|metro|tramway|rer|wagons?)';
const CONFLIT = new RegExp(/\b(bombard(ee?s?|ent|ements?)|frapp\w+ (aerien|militair|americain|russe|israelien|iranien|chinois|de precision|sur l|contre l|contre d)\w*|(mene|lance)\w* (une|des) frappes?|attaques? (aerienn|de missile|de drone)\w*|tirs? de missiles?|tire\w* un missile|(tire|lance)\w* des missiles|missiles .{0,30}(s'abat|touche|frapp)\w*|touchee? par des missiles|guerre (est )?declaree|declar\w+ (de |la )*guerre|troupes .{0,30}frontiere|debarquement de troupes|offensive (militaire|terrestre)|invasion|envahi\w*)\b/.source
  + `|\\b(attaqu\\w+|offensive) (contre )?(la |le |les |l')?${ETRANGER.source.replaceAll('\\b', '')}\\b|\\b${ETRANGER.source.replaceAll('\\b', '')} attaquee? par\\b`);

/** Façons d'écrire chaque mot grave de la liste, et ce qui en fait un événement grave. */
const FAMILLES: Record<string, Famille> = {
  'attentat': { motif: /\b(attentats?|kamikazes?|(bombe|engin explosif|colis piege|voiture piegee) .{0,20}(explos|visait)\w*|explosion .{0,30}(synagogue|mosquee|eglise|ambassade))\b/, office: true },
  'attaque terroriste': { motif: /\b(attaques? (terroristes?|armees?)|terroristes? (ouvr|attaqu|tu)\w*)\b/, office: true },
  'attaque au couteau': {
    motif: /\b(attaques? au couteau|(attaqu|bless|tu|agress)\w+ .{0,50}(au couteau|a l'arme blanche)|attaques? a l'arme blanche|poignard\w+|(couteau|sabre|machette|hache) (dans|devant)|attaques? (au sabre|a la machette|a la hache))\b/,
    office: new RegExp(`${LIEU_PUBLIC.source}|${PLUSIEURS.source}`), sauf: PRIVE, courant: true,
  },
  'fusillade': {
    motif: /\b(fusillades?|tueries?|massacres?|coups? de feu|(ouvre|ouvrent|ouvert) le feu|tireurs?|(par|des) hommes? armes?|homme arme (tire|tue|attaque|ouvre)|(tuee?s?|abattue?s?) par balles?|tirs (dans|devant|contre|au|a) \w+)\b|\b(polici\w+|gendarmes?|pompiers?|professeure?s?|enseignante?s?|surveillante?s?|maire|deputee?)\b( \w+){0,2} (est |ont ete |a ete )?(tuee?s?|abattue?s?|poignardee?s?|mortellement|assassinee?s?)\b/,
    office: new RegExp(`${LIEU_PUBLIC.source}|${PLUSIEURS.source}|\\b(polici\\w+|gendarmes?|pompiers?|professeure?s?|enseignante?s?|surveillante?s?|maire|deputee?)\\b.{0,40}\\b(tuee?s?|abattue?s?|poignardee?s?|assassinee?s?)\\b`),
    sauf: new RegExp(`${PRIVE.source}|\\b(accident|moto|route|noyade|malaise)\\b`), courant: true,
  },
  'prise d’otages': { motif: /\b(prises? d'otages?|preneur d'otages?|(avec|retient|retenus?|detient) .{0,15}otages?|retenu\w* par un homme arme)\b/, office: true },
  'explosion': {
    motif: /\b(explosions?|explos(e|ent|ee?s?)|deflagration)\b/,
    office: new RegExp(`${LIEU_PUBLIC.source}|\\b(immeubles?|(forte|violente|puissante|enorme|double) (explosion|deflagration)|serie d'explosions|seveso|raffinerie|usine chimique)\\b`), sauf: INOFFENSIF, courant: true,
  },
  'séisme': {
    motif: /\b(seismes?|tremblements? de terre|terre (a |ont )?trembl\w+|secousse sismique)\b/,
    office: /\bmagnitude (de )?([6-9]|10)\b|\b(puissant|fort|violent|majeur|devastateur|meurtrier|terrible) (seisme|tremblement)|\b(seisme|tremblement de terre) (majeur|devastateur|meurtrier|d'une rare)/,
    sauf: /\bmagnitude (de )?[1-4]\b|\b(petit|leger|faible|reveille)\b|\b(pas|aucun) (de )?degats?\b/,
  },
  'tsunami': { motif: /\btsunamis?\b/, office: true, sauf: /\b(levee|leve|ecartee?)\b/ },
  'évacuation': {
    motif: /\bevacu\w+\b/, courant: true, sauf: /\b(squat|campement|migrants|occupants|demin\w+|obus|bombe|guerre mondiale|sans-abri)\b/,
    office: /\b(\d{1,3} \d{3}|milliers) .{0,40}evacu\w+|\bevacu\w+ .{0,25}(\d{1,3} \d{3}|milliers|massive)|\bevacuation massive\b/,
  },
  'accident nucléaire': { motif: /\b(accident nucleaire|(rejets?|fuites?|nuage) radioacti\w+|(explosion|frappe|attaque) nucleaire|reacteur .{0,20}(endommage|fusion|explos)\w*|(frapp|utilis)\w+ .{0,20}(bombe|arme) nucleaire|(bombe|arme) nucleaire .{0,15}utilisee?)\b/, office: true },
  'crash': {
    motif: /\b(crash(s|es)?|(avions?|airbus|boeing|vol|helicopteres?|jet) .{0,50}(s'ecrase\w*|s'est ecrase|s'est abime|disparait|disparus?)|accident d'(avion|helicoptere)|chute d'un (avion|helicoptere))\b/,
    office: /\b(avion de ligne|airbus|boeing|passagers|compagnie|aucun survivant|a bord)\b/, sauf: INOFFENSIF, courant: true,
  },
  'déraillement': { motif: new RegExp(`\\b${RAIL}\\b.{0,40}\\bderail\\w+|\\bderail\\w+.{0,40}\\b${RAIL}\\b`), office: new RegExp(`${PLUSIEURS.source}|\\btgv\\b`), sauf: INOFFENSIF },
  'état d’urgence': { motif: /\betat d'urgence\b/, office: /\b(decret|declar|instaur|proclam)\w*|\ben etat d'urgence\b/, sauf: /\b(hopita\w+|hospital\w+|soignants?|medecins?|reclam\w+|demand\w+|climat\w*|logement|leve\w*|fin)\b/, courant: true },
  'couvre-feu': { motif: /\bcouvre-feu\b/, office: /\b(emeutes?|national|capitale|tout le pays|violences)\b/, sauf: /\b(mineurs?|moins de|ados?|adolescents?|leve\w*)\b/, courant: true },
  'confinement': { motif: /\b(re)?confin(ement|ee?s?)\b/, office: /\b(national|decrete|population|habitants|riverains|france|ecoles|pays|ville)\b/, sauf: /\b(volailles?|aviaire|eleveurs?|elevages?|leve\w*|fin|covid|2020)\b/, courant: true },
  'coup d’État': { motif: /\b(coup d'etat|putsch|(pris?|prend|prennent) le pouvoir|(renvers\w+|depos\w+) (le |la )?(president\w*|gouvernement))\b/, office: true },
  'alerte enlèvement': { motif: /\balerte enlevement\b|\b(fillette|garcon|enfant|bebe|ans) .{0,25}\benlevee?s?\b/, office: /\balerte enlevement\b/, sauf: /\b(levee|retrouvee?s?|saine? et sau\w+)\b/, courant: true },
  'rupture de barrage': { motif: /\b(barrage|digue)\b.{0,25}\b(cede|a cede|rompue?|lache|s'effondre)\b|\brupture (du|de la|d'un|d'une|de) (barrage|digue)\b/, office: true },
  'cyclone': { motif: /\b(cyclones?|ouragans?|typhons?|tornades?)\b/, office: /\b(ravag\w+|devast\w+|coupee? du monde|sinistres|(alerte|vigilance) (rouge|violette)|frappe|categorie [45])\b/, sauf: /\b(mini-|saison|toitures?|previsions?)\b|\bmini\b/ },
  'tempête': { motif: /\b(tempetes?|orages?|intemperies)\b/, office: /\bvigilance rouge\b|\bmillions? de foyers\b/, courant: true },
  'éruption': { motif: /\b(eruptions?|volcan)\b/, office: /\bevacu\w+|\b(villages?|villes?) (enseveli|detruit)\w*/, sauf: INOFFENSIF, courant: true },
  'effondrement': { motif: new RegExp(`\\b${BATIMENT}\\b.{0,40}\\b(effondr|ecroul)\\w+|\\b(effondr|ecroul)\\w+.{0,40}\\b${BATIMENT}\\b`), office: true, sauf: new RegExp(`${INOFFENSIF.source}|\\b(vide|desaffecte|abandonne|menace de|risque de)\\b`) },
  'nuage toxique': { motif: /\b(nuages?|gaz|fumees?) (toxiques?|de chlore|d'ammoniac)\b|\bfuite (de chlore|d'ammoniac)\b|\baccident (chimique|industriel)\b/, office: /\b(confin\w+|evacu\w+|population|habitants|intoxiques)\b/, sauf: INOFFENSIF },
  'panne d’électricité géante': { motif: /\bblack-?out\b|\bpannes? (d'electricite |electrique )?(geante|generale|massive)\b|\bcoupures? (de courant|d'electricite) (geante|generale|massive)s?\b|\b(pays|capitale|millions?) .{0,40}prive\w* (d'electricite|de courant)\b|\bdans le noir\b/, office: /\b(pays|capitale|millions?|france|espagne|geante|generale|massive)\b/, courant: true },
  'mort du président': {
    motif: new RegExp(`\\b(mort|deces|assassinat) (du |de la |d'un )${DIRIGEANT}\\b(?! (du|de l')\\b)|(?<!\\b(ancien|ancienne|ex)[ -])\\b${DIRIGEANT}( de la republique)?( \\w+){0,3} (est mort|est decede|assassine|est morte|est decedee|s'est eteint)|\\bassassinat (contre |du |de )?(le |la )?${DIRIGEANT}\\b|(?<!\\b(ancien|ancienne|ex)[ -])\\b${DIRIGEANT} .{0,30}(blesse\\w* (par|dans)|vise\\w* par (des tirs|une? tentative|des coups)|tentative d'assassinat)|\\b(coups? de feu|tirs) (contre|sur) (le |la )?${DIRIGEANT}\\b`),
    office: true,
  },
  'incendie': { motif: /\b(incendies?|en feu|flammes|feux?|embrase\w*)\b/ , courant: true },
  'inondations': { motif: /\b(inondations?|crues?|coulees? de boue|sous les eaux)\b/, courant: true },
  'avalanche': { motif: /\bavalanches?\b/, courant: true },
  'glissement de terrain': { motif: /\b(glissements? de terrain|eboulements?|coulees? de boue|pan de montagne)\b/, office: /\bvillages? (\w+ )?enseveli\w*/, courant: true },
  'mouvement de foule': { motif: /\b(mouvements? de foule|bousculades?)\b/, courant: true },
  'naufrage': { motif: /\b(naufrag\w+|chavir\w+|(ferry|navire|bateau|paquebot|chalutier|canot) .{0,30}(coule|a sombre|sombre))\b/, office: /\b(ferry|paquebot)\b/, sauf: INOFFENSIF, courant: true },
  'collision': { motif: /\b(collisions?|se percutent|percute (un|une|des)|accident (de|d'un|d'|du) ?(autocar|car|bus|train|tramway|metro|telepherique|telecabine)|(telepherique|telecabine|ascenseur) (s'ecrase|chute|tombe)|(autocar|car|bus|car scolaire|telecabine|telepherique) .{0,40}(ravin|renverse|chute|decroche))\b/, courant: true },
  'véhicule dans la foule': { motif: /\b(fonce\w*|precipite\w*) .{0,25}\b(foule|passants|pietons|marche de noel|terrasse)\b|\bvoiture[- ]belier .{0,20}(foule|passants|pietons)\b|\b(voiture|camion|vehicule|fourgon\w*) (percute|renverse|fauche) (des|plusieurs|\w+) (pietons|passants|personnes)\b/, office: true },
  'pandémie': { motif: /\b(pandemies?|urgence (sanitaire|internationale|mondiale))\b/, office: /(?=.*\boms\b).*\b(decl\w+|decret\w+|class\w+|pandemie)\b|\bclasse pandemie\b/, sauf: /\b(covid|risque|prochaine|preparer|leve\w*|fin)\b/, courant: true },
  'bombardement': { motif: CONFLIT, office: true, conflit: true },
};
/** Mots qui disent la même chose qu'un autre de la liste. */
const MEMES: Record<string, string> = { 'tremblement de terre': 'séisme', 'évacués': 'évacuation' };

const PETITS: Record<string, number> = { deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10 };
const GRANDS = 'onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cent|cents|mille|dizaines?|douzaine|vingtaine|trentaine|centaines?|milliers?';
const NOMBRE = `(\\d[\\d ]*|${Object.keys(PETITS).join('|')}|${GRANDS}|plusieurs|des)`;
const PERDUS = "(morts|mortes|tues|tuees|meurent|perissent|noyes|ensevelis|ensevelies|disparus|disparues|(personnes|ont) perdu la vie|perdent la vie|victimes)";
const AVANT = new RegExp(`\\b${NOMBRE} (?:(?:de |d')?(?!ans\\b|bless|betes|moutons|vaches|animaux|poul|porcs|chevaux|euros|suspects|hommes? armes)[\\w-]+ ){0,3}?${PERDUS}\\b`, 'g');
const APRES = new RegExp(`\\b(?:tue|tuent|tuant|tues|mort de|mort d') (?:au moins |plus de |pres de |une? )?${NOMBRE}\\b(?! ans)`, 'g');
const valeur = (n: string) => PETITS[n] ?? (/^\d/.test(n) ? Number(n.replaceAll(' ', '')) : n === 'des' || n === 'plusieurs' ? 3 : 11);
/** Morts, disparus ou victimes annoncés par un titre ; 0 si aucun nombre n'est donné. */
const bilan = (t: string): number => Math.max(/\bmeurtri(er|ers|ere|eres)\b/.test(t) && !/\bfait meurtrier/.test(t) ? REGLES_URGENCE.victimes : 0,
  ...[...t.matchAll(AVANT), ...t.matchAll(APRES)].map((m) => valeur(m[1]!)));

/** Suites d'une affaire : enquête, justice, hommages, anniversaires. « Condamne l'attentat » est une réaction, pas un jugement. */
const SUITE = /(?<!\b(plein|pendant (un|le|son)|lors (d'un|du)|jour du) )\bproces\b|\b(mise?s? en (examen|cause)|ecrou\w+|detention|devant les juges|accuses?|jugee?s? (pour|coupable|en appel)|verdict|assises|reconstitution|condamn(ee?s?|ations?)(?! (l'|la |le |les |cet|ce |fermement|une? |par le passe))|commemor\w+|hommages? (national|aux?|a la|a l')|minute de silence|honore\w*|se souvient|boites noires|rapport|indemnis\w+|archives|reconstruction|oublies|liberes|liberation (de|des)|retour des|(ans|mois|an) (apres(?!.{0,20}\b(nouve\w+|a nouveau))|de deuil)(?!.{0,30}\ba nouveau)|(ans|mois) plus tard|il y a \w+ (ans|mois)|(de|en) (19\d\d|20[01]\d)|manquee? (de|contre)|rates? de|retour sur|restauree?s?|veri?te)\b|(?<!(d'un|fete d'|soiree d'|diner d'|gouter d'|lors de l'|pendant un) ?)\banniversaire\b|^hommages?\b/;
/** Ce qui n'a pas eu lieu : projet déjoué, menace, conseil, fausse alerte, chiffre annuel, conflit qui dure. */
const PAS_ARRIVE = /\b(dejou\w+|projets? d'attentat|(menace|risque|risques) (d'|de |terroriste)|vigipirate|urgence attentat|que faire|comment (se|reagir|expliquer)|en cas d|se prepare\w*|comment ca marche|mal prepares|prevention|simul\w+|figurants|alertes? a la bombe|etudes?|surmortalite|par an|nombre (d'|de )|en (hausse|baisse)|record|saison|chiffres|ce que prevoi\w+|guerre en \w+|nouvelle (nuit|vague|salve)|informatiques?|cyber\w*|pirates|defense aerienne)\b/;
const EXERCICE = /(?<!\b(pendant|durant|lors|cours|plein|apres|dans)( d'| de)?( ?(une?|des|l'|cet|cette|les?|la))? ?)\b(exercices?|simulations?)\b(?! (de (ses|leurs?|sa|son)|du (pouvoir|culte|metier))\b)|\bs'entrain\w+|\bfaux (morts?|blesses|attentats?|tireurs?)\b|\bfausses? (victimes?|attaques?|alertes?)\b|\bficti(f|fs|ve|ves)\b/;
/** Vraies images : prix, politique, Bourse, buts. Toujours écartées : « explosion du nombre de morts » n'est pas une explosion. */
const FIGURE = new RegExp([
  /\bexplosions? (offensives?|(des?|du|de la|de l'|d')\s?(prix|factures?|couts?|cas|ventes?|nombre|demandes?|dettes?|chomage|inegalites|violences?|arrets|tarifs|loyers|depenses|usages?|joie|couleurs?|saveurs?|trafic|fraudes?|cyberattaques|ia|intelligence))\b/,
  /\b(seismes?|tsunamis?|eruptions?|explosions?|crashs?|cyclones?) (politiques?|boursiers?|economiques?|financiers?|mediatiques?|judiciaires?|social|sociale|diplomatiques?|culturel|cutanee?s?|electoral|solaires?|test)\b/,
  /\bseisme (pour|dans|a|chez) (la |le |les |l')?(droite|gauche|parti|centre|monde|football|foot|rugby|sport|bourse|industrie|macronie|rn|ps|lr|lfi)\b/,
  /\b(films?|series?|romans?|livres?|albums?|documentaires?|bd|piece) (sur|qui|consacre\w*|inspire\w*|raconte\w*|retrace\w*|revient)\b/,
  /\b(jeux? video|virtuel\w*|mort de rire)\b/, /\bguerre des (prix|chefs|etoiles|boutons)\b/, /\bcrash (des |du )(cryptos?|bitcoin|marches?)\b/, /\bexplos(ion|ent)\b.{0,12}\b(des|de|les) cas\b|\bcas .{0,20}explosent\b/,
  /\b(fusillades?|tueries?) (de buts|offensive|verbale|mediatique)\b/, /\bcrash[- ]tests?\b/, /\binvasion (de|d')\s?(moustiques?|punaises|rats|frelons|meduses|criquets|algues|touristes)\b/, /\bconfinement (de 2020|du covid)\b/,
].map((r) => r.source).join('|'));
/** Mots de contexte : ils font douter d'« explosion » ou de « crash », mais une attaque ou des morts peuvent survenir dans un cinéma. */
const DOUTEUX = /\b(bourses?|marches financiers|wall street|cac 40|bitcoin|cryptos?|box-office|films?|series?|romans?|albums?|jeux? video|cinemas?|documentaires?|joueurs?|joueuses?|civiere|capitaine|match|mi-temps|pilote de f1)\b/;
/** Dans ces domaines, « explosion », « crash » ou « séisme » sont presque toujours des images. */
const IMAGES = new Set(['sport', 'culture', 'finance', 'crypto', 'tech']);
const ATTAQUE = ['attentat', 'attaque terroriste', 'attaque au couteau', 'fusillade', 'prise d’otages', 'effondrement'];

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
const paysCite = (titres: string[]) => titres.some((t) => ETRANGER.test(t) || /\b(la france|troupes|armee|missiles?)\b/.test(t));

/** Titre sans ses courtes citations : « Prise d'otages » entre guillemets est un film, une expression ou une image. */
const sansCitations = (t: string) => t.replace(/[«“"]\s*[^»”"]{1,30}\s*[»”"]/g, ' ');

export interface Urgence {
  /** 3 : grave, récent et sérieux. 2 : grave et récent, d'ampleur encore inconnue. */
  niveau: 2 | 3;
  debut: number;
  /** Premier titre qui annonce le fait. */
  annonce: number;
}

/**
 * Trois questions : un fait grave, qui vient d'arriver, et sérieux (victimes, danger en cours ou forte ampleur) ?
 * Null si une réponse est non. `connu` : ce conflit dure déjà depuis plusieurs jours.
 */
export function devenuUrgent(articles: ArticleUrgence[], mots: string[], theme = '', connu: () => boolean = () => false): Urgence | null {
  const tous = articles.map((a) => ({ media: a.media, publieLe: a.publieLe, brut: sansCitations(a.titre), t: simple(sansCitations(a.titre)) }));
  // Vient d'arriver ? Une affaire dont la moitié des titres parlent d'enquête ou d'hommages n'est plus une urgence.
  const presents = tous.filter(({ t }) => !SUITE.test(t) && !PAS_ARRIVE.test(t) && !EXERCICE.test(t) && !FIGURE.test(t));
  if (tous.length - presents.length >= Math.max(2, tous.length / 2)) return null;
  const textes = presents.map(({ t }) => t);
  const lourd = textes.some((t) => bilan(t) >= REGLES_URGENCE.victimes);

  const cles = [...new Set(mots.map((m) => MEMES[m] ?? m))];
  const connus = cles.filter((m) => Object.hasOwn(FAMILLES, m)).map((m) => ({ mot: m, ...FAMILLES[m]! }))
    .filter((f) => !f.conflit || (textes.some((t) => f.motif.test(t)) && paysCite(textes) && !connu()));
  const personnels = cles.filter((m) => !Object.hasOwn(FAMILLES, m));
  /** Médias dont le titre annonce l'un de ces faits. Un seul ne suffit pas : un mot peut être une image. */
  const medias = (familles: typeof connus, plus: (x: typeof presents[number]) => boolean) => new Set(presents.filter((x) => plus(x)
    || familles.some((f) => f.motif.test(x.t) && (ATTAQUE.includes(f.mot) || bilan(x.t) > 0 || (!DOUTEUX.test(x.t) && !IMAGES.has(theme))))).map((x) => x.media)).size;
  const personnel = (x: typeof presents[number]) => personnels.some((m) => contient(x.brut, m));

  // Fait grave ?
  const vus = connus.filter((f) => medias([f], () => false) > 0);
  const serieux = vus.filter((f) => f.office && (f.office === true || textes.some((t) => (f.office as RegExp).test(t))) && !textes.some((t) => f.sauf?.test(t)));
  const debut = rafale(articles, REGLES_URGENCE.medias, REGLES_URGENCE.fenetre);
  const annonce = Math.min(...presents.filter((x) => vus.some((f) => f.motif.test(x.t)) || personnel(x)).map((x) => x.publieLe));
  if (debut === null || debut - annonce > REGLES_URGENCE.fraicheur) return null;
  if (medias(serieux, personnel) >= 2 || (lourd && vus.length && medias(vus, (x) => bilan(x.t) >= REGLES_URGENCE.victimes) >= 2)) return { niveau: 3, debut, annonce };
  const incertains = vus.filter((f) => !f.courant && !textes.some((t) => f.sauf?.test(t)));
  return medias(incertains, () => false) >= 2 ? { niveau: 2, debut, annonce } : null;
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
