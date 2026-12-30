/** Thèmes connus, dans l'ordre par défaut. */
export const THEMES = ['france', 'politique', 'justice', 'monde', 'local', 'economie', 'finance', 'crypto', 'tech', 'sante',
  'materiel-medical', 'sciences', 'environnement', 'sport', 'culture'];

/** Thèmes de la version 0.7.0 : chacun est placé après celui dont il est issu, et masqué comme lui. */
export const ISSU_DE: Record<string, string> = {
  politique: 'france', justice: 'france', finance: 'economie', crypto: 'economie', environnement: 'sciences',
};

/** Thèmes dont les articles peuvent être rangés plus précisément. Les autres sources gardent le leur. */
const PRECISABLES: Record<string, string[]> = {
  france: ['crypto', 'justice', 'politique', 'finance', 'environnement'],
  monde: ['crypto', 'environnement', 'politique'],
  economie: ['crypto', 'finance', 'tech', 'sante', 'culture', 'sciences', 'environnement', 'politique', 'monde'],
  tech: ['crypto'],
  sciences: ['environnement', 'sante', 'tech'],
  // Cette presse parle aussi de Bourse et d'intelligence artificielle.
  crypto: ['finance', 'tech'],
};

const RUBRIQUES: [string, RegExp][] = [
  ['sport', /^(sports?|football|foot|rugby|tennis|cyclisme)$/],
  ['sante', /^(sante|medecine|nutrition)$/],
  ['crypto', /^(crypto(-?monnaies?|s)?|bitcoin)$/],
  ['tech', /^(pixels|high-tech|internet|tech|numerique|economie-numerique|tech-numerique|la-verticale-cyber|intelligence-artificielle)$/],
  ['environnement', /^(planete|environnement|climat|biodiversite|ecologie|nature|crise-climatique|developpement-durable)$/],
  ['sciences', /^(sciences?|espace|connaissances)$/],
  ['culture', /^(culture|cinema|musique|livres|series|arts)$/],
  ['finance', /^(argent|bourse|placements?|epargne|impots?|patrimoine|marches-financiers)$/],
  ['economie', /^(economie|eco-tech|conjoncture|societes|entreprises|immobilier|emploi)$/],
  ['monde', /^(international|monde|afrique|europe|ameriques?|asie-pacifique|moyen-orient|proche-orient|guerre-.*)$/],
  ['politique', /^(politique|elections?-.*|presidentielle.*|municipales.*|legislatives.*|gouvernement-.*)$/],
  ['justice', /^(faits-divers|police-justice|justice|police)$/],
];

/** `fort` : un mot suffit. `faible` : il en faut deux différents. Cherchés sans accents ni majuscules. */
const MOTS: Record<string, { fort: RegExp; faible: RegExp }> = {
  crypto: {
    fort: /\b(crypto-?(monnaies?|actifs?)|cryptos?|bitcoins?|ethereum|blockchains?|stablecoins?|euro numerique)\b/g,
    faible: /(?!)/g,
  },
  finance: {
    fort: /\b(cac ?40|boursi(er|ere|ers|eres)|bourse(?! (aux|d.etude|du travail|etudiant|au merite))|wall street|nasdaq|dow jones|livrets? a|assurances?-vie|plan d.epargne|epargnants?|impots? sur le revenu|declaration de revenus|prelevement a la source|dividendes?|marches financiers|taux d.interet|(hausse|baisse) des taux|credits? immobiliers?|banque centrale|\bbce\b|\bfed\b|surendettement|droits de succession|fonds de pension|obligations d.etat|\betf\b|\bpea\b|lingots?|cours de l.or|frais bancaires|regime matrimonial|compte bancaire|compte joint)\b/g,
    faible: /\b(epargne|placements?|investisseurs?|actionnaires?|impots?|fiscal(e|ite)?|banques?|bancaires?|patrimoine|rendement|taux|credit|pret|inflation|retraite|virements?|cheques?|moyens? de paiement|heritage|donation)\b/g,
  },
  politique: {
    fort: /\b(assemblee nationale|senat|senat(eur|rice)s?|deputee?s?|premiere? ministre|elysee|matignon|legislatives|municipales|senatoriales|conseil des ministres|motion de censure|49\.3|\brn\b|\blfi\b|rassemblement national|france insoumise|parti socialiste|\bps\b|les republicains|\blr\b|ecologistes|macron(ie|istes?)?|melenchon|le pen|bardella|retailleau|glucksmann|edouard philippe|gabriel attal|wauquiez|francois ruffin|olivier faure|tondelier|zemmour|marion marechal|dominique de villepin|darmanin|lecornu|francois hollande|sarkozy|bayrou|budget 20\d\d|projet de loi|proposition de loi|remaniement)\b/g,
    // Noms qui sont aussi ceux de lieux, d'autres personnes ou de choses : il faut un second indice.
    faible: /\b(attal|ruffin|faure|marechal(?!-)|villepin|hollande|renaissance|horizons|reconquete|place publique|ministres?|gouvernement|candidate?s?|candidature|electoral(e|es)?|elections?|electeurs?|scrutin|sondages?|presidentielles?|la gauche|la droite|extreme droite|ultradroite|parlement(aires?)?|elue?s?|depute|politiques?|meeting|opposition|coalition|budget)\b/g,
  },
  justice: {
    fort: /\b(mise?s? en examen|gardes? a vue|homicides?|meurtres?|assassinats?|assassinee?s?|feminicides?|viols?|violee?s?|cour d.assises|cour d.appel|assises|tribunal|proces(?!-verba)|parquet(?! (flottant|en |massif|stratifie))|procureure?|condamnee?s?|requisitoire|ecrouee?s?|incarceree?s?|detention provisoire|prison (ferme|avec sursis)|ans de prison|mois de prison|relaxee?s?|acquittee?s?|narcotraf\w*|trafic de (drogue|stupefiants)|trafiquants?|cambriol\w*|braquages?|fusillade|coups de (feu|couteau)|poignardee?s?|agress(ion|ee?s?|eurs?)|agressions? sexuelles?|enlevements?|sequestr\w+|escroquer\w+|escrocs?|interpellee?s?|interpellations?|arretee?s? par (la |les |des |le |un |une )?(police|policiers?|policieres?|gendarm\w+|bac|brigade|raid|gign|enqueteurs|forces de l'ordre|douan\w+)|autopsie|rixe|incendie criminel|banditisme|abattue?s?|retrouvee?s? morte?s?|corps (sans vie|retrouve)|appel a temoins|alerte enlevement|refus d.obtemperer|police judiciaire|cold case|reclusion|reseau de prostitution|proxenet\w+|demantelee?s?|jugee?s? pour)\b/g,
    faible: /\b(enquetes?|police|policiers?|policieres?|gendarm\w+|suspects?|victimes?|plaintes?|justice|juges?|jugee?s?|avocate?s?|en fuite|delit de fuite|tuee?s?|mort|morte|deces|disparition|disparue?s?|accident|incendie|drame|vols?|volee?s?|violences?|detenue?s?|prison|blessee?s?|drogue|cannabis|cocaine|saisie|delinquan\w+|harcelement|recherches|introuvable|terroris\w+|bracelet electronique|tirs?|balles?|pompiers|couteau)\b/g,
  },
  environnement: {
    fort: /\b(climatiques?|rechauffement|dereglement climatique|gaz a effet de serre|biodiversite|ecolog(ie|iques?)|pesticides?|glyphosate|chlordecone|pfas|polluants?|pollutions?|polluee?s?|deforestation|especes? (menacees?|protegees?|invasives?|sauvages?|en voie)|faune sauvage|animaux sauvages|energies? renouvelables?|eoliennes?|empreinte carbone|emissions? de (co2|carbone)|\bco2\b|decarbon\w+|el nino|la nina|montee des eaux|secheresses?|canicules?|fonte des glaces?|glaciers?|banquise|zones? humides?|nappes phreatiques|loups?|\bours\b(?! (en peluche|d'or|d'argent))|plastiques?|recyclage|mega-?bassines?|cop ?\d\d|neonicotinoides?|braconnage|environnementa(l|le|les|ux)|giec|coraux|recifs?|cyclones?|depression tropicale|coulees? de boue|intemperies)\b/g,
    faible: /\b(climat|planete|environnement|nature|energies?|especes?|animaux|oiseaux|foret|forets|oceans?|mer|rivieres?|eau|inondations?|incendies?|temperatures?|chaleur|carbone|agricult\w+|dechets|chasse|peche|sols?|arbres?|parc national|transition|solaire|baleines?|insectes?|abeilles?|littoral|erosion|meteo|douceur|crues?)\b/g,
  },
};

/** Mots qui font sortir un sujet d'Économie ou de Sciences, cherchés dans le seul titre : un suffit. */
const SORTIES: Record<string, [string, RegExp][]> = {
  economie: [
    ['sciences', /\b(astronautes?|station spatiale|iss|exoplanetes?|telescopes?|rover)\b/],
    ['tech', /\b(intelligence artificielle|ia|cyberattaques?|cyberattaquee?s?|hackers?|pirates? informatiques?|piratages?|piratee?s?|fuites? de donnees)\b/],
    ['culture', /\b(box[- ]office|films?|cinemas?|romanci(er|ere)s?|concerts?|presentat(eur|rice)|festivals?|musees?)\b/],
    ['sante', /^sante ?:|\b(esperance de vie|epidemies?|vaccins?|hopita(l|ux)|cancers?)\b/],
  ],
  sciences: [
    ['sante', /\b(cancers?|tumeurs?|vaccins?|epidemies?|ebola|alzheimer|parkinson|paludisme|avc|diabete|medicaments?|depistage)\b/],
  ],
};
/** Un sujet qui parle d'argent ou d'entreprise reste en Économie, même s'il cite un ministre, un film ou l'IA. */
const ECONOMIQUE = /\b(prix|taxes?|taxer|fisca\w+|impots?|budg\w+|bercy|emplois?|salair\w+|salaries?|licenci\w+|chomage|entreprises?|patrons?|pdg|usines?|industri\w+|marches?|dette|deficit|croissance|inflation|economi\w+|milliards?|millions? d'euros|chiffre d'affaires|commerce|commercia\w+|export\w+|concurrence|consommat\w+|investi\w+|depenses?|retraites?|greves?|loyers?|logements?)\b/;
/** Conflits et diplomatie : dans la presse économique, seuls ces sujets étrangers vont dans Monde. */
const CONFLIT = /\b(frappes?|raids?|guerres?|va-t-en-guerre|attaques? aeriennes?|missiles?|anti-drones?|militaires?|armees?|troupes|radars?|changement de regime|cessez-le-feu|diplomat\w+|elections?|electoral\w*|presidentielles?|legislatives|scrutin|coup d'etat)\b/;
/** Une œuvre ou un jouet : « Le tribunal des animaux, une pièce de théâtre » n'est pas un fait divers. */
const OEUVRE = /\b(expositions?|piece (jouee|de theatre)|spectacles?|peluches?|romans?|comedie)\b/;
const CYBER = /\b(cyberattaques?|cyberattaquee?s?|piratages?|pirates? informatiques?|fuites? de donnees|vols? de donnees)\b/;

export const ETRANGER = /\b(etats-unis|americaine?s?|trump|vance|washington|new york|californie|texas|floride|canad\w+|mexi\w+|cuba\w*|havane|venezuel\w+|bresil\w*|argentin\w*|colombi\w+|perou|chili|haiti\w*|russ(e|es|ie)|moscou|poutine|kremlin|ukrain\w+|kiev|zelensky|belarus|bielorussie|polog?n\w*|polonaise?s?|allemagne|allemande?s?|berlin|espagn\w+|madrid|portug\w+|itali\w+|rome|vatican|royaume-uni|britanni\w+|londres|irland\w+|belg(e|es|ique)|bruxelles|pays-bas|neerland\w+|suisse|autrich\w+|hongr\w+|serb\w+|grece|grecque?s?|turqui\w+|turcs?|turque|erdogan|roumani\w+|bulgari\w+|suede|suedoise?s?|norveg\w+|finland\w+|danemark|groenland|islande|israel\w*|netanyahou|gaza|hamas|palestin\w+|cisjordanie|liban\w*|hezbollah|syri\w+|irak\w*|iran\w*|teheran|yemen\w*|arabie saoudite|qatar\w*|emirats|egypt\w+|libye\w*|tunisi\w+|algerie|algerien\w*|maroc\w*|mali|malien\w*|niger|nigeria\w*|burkina\w*|tchad\w*|soudan\w*|ethiopi\w+|somali\w+|kenya\w*|congo\w*|rdc|rwanda\w*|cameroun\w*|senegal\w*|cote d.ivoire|afrique|chin(e|ois|oise|oises)|pekin|taiwan\w*|hongkong|hong kong|japon\w*|tokyo|coree|inde|indiens?|indienne|new delhi|pakistan\w*|afghan\w+|talibans?|bangladesh|birmanie|indonesi\w+|thailand\w+|vietnam\w*|philippin\w+|australi\w+|nouvelle-zelande|onu|otan|union europeenne)\b/;
const FRANCAIS = /\b(franc(e|ais|aise|aises)|paris\w*|macron|melenchon|le pen|bardella|elysee|assemblee nationale|senat|lyon|marseille|toulouse|bordeaux|lille|nantes|strasbourg|rennes|nice|cannes|montpellier|corse|bretagne|normandie|alsace|martinique|guadeloupe|guyane|reunion|mayotte|nouvelle-caledonie|polynesie|outre-mer|antilles)\b|\b(departement|prefet|prefecture)\b/;

const simple = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’]/g, "'").toLowerCase();
const trouves = (t: string, motif: RegExp) => new Set([...t.matchAll(motif)].map((m) => m[0].replace(/e?s$/, ''))).size;

function rubrique(url: string): string | null {
  let dossiers: string[];
  try {
    dossiers = simple(decodeURIComponent(new URL(url).pathname)).split('/').filter(Boolean).slice(0, -1).slice(0, 3);
  } catch {
    return null;
  }
  // La rubrique la plus précise est la plus profonde : /societe/sante/ relève de la santé.
  for (const d of dossiers.reverse()) {
    const trouve = RUBRIQUES.find(([, motif]) => motif.test(d));
    if (trouve) return trouve[0];
  }
  return null;
}

const TERRE_ANCIENNE = /\b(geolog\w+|tectonique\w*|(?<!(energies?|combustibles?|carburants?) )fossiles?|dinosaures?|paleo\w+|prehist\w+|astronom\w+|exoplanetes?|galax\w+|hubble|telescopes?|planete naine|il y a (plus de |environ |pres de )?\d+([ .]\d{3})* (ans|millions))\b/;
const IA = /\b(ia|openai|chatgpt|anthropic|microsoft|google|nvidia|tesla|perplexity|hyperscalers?|puces|cyber\w+)\b/;

/** Sujet d'une source crypto : il n'en sort que si rien dans son titre ne parle de crypto. */
function horsCrypto(titre: string): string {
  if (trouves(titre, MOTS.crypto!.fort) || trouves(titre, MOTS.crypto!.faible)) return 'crypto';
  // La Bourse d'abord : « Wall Street : Nvidia recule » est un sujet de marché.
  if (trouves(titre, MOTS.finance!.fort)) return 'finance';
  if (IA.test(titre)) return 'tech';
  return trouves(titre, MOTS.finance!.faible) ? 'finance' : 'crypto';
}

/** Points d'un thème. Il en faut 4 : un mot fort dans le titre, deux mots faibles, ou un seul confirmé par le résumé. */
function points(theme: string, titre: string, chapo: string): number {
  const { fort, faible } = MOTS[theme]!;
  const duTitre = 4 * trouves(titre, fort) + 2 * trouves(titre, faible);
  // Un résumé seul ne décide jamais : il cite souvent un autre sujet au passage.
  return duTitre && duTitre + Math.min(2, 2 * trouves(chapo, fort) + trouves(chapo, faible));
}

/** Le même calcul revient à chaque affichage : son résultat est gardé. */
const calcules = new Map<string, string>();
export function themeArticle(url: string, themeSource: string, titre = '', chapo = ''): string {
  if (!PRECISABLES[themeSource]) return themeSource;
  const cle = `${themeSource} ${url} ${titre}`;
  let theme = calcules.get(cle);
  if (theme === undefined) {
    if (calcules.size > 50_000) calcules.clear();
    calcules.set(cle, theme = calculer(url, themeSource, titre, chapo));
  }
  return theme;
}

/**
 * Thème d'un article : la rubrique lue dans l'adresse si elle est précise, sinon les mots du titre et du résumé.
 * Dans le doute, le thème de la source est gardé. Politique et justice ne concernent que la France.
 */
function calculer(url: string, themeSource: string, titre: string, chapo: string): string {
  const possibles = PRECISABLES[themeSource];
  if (!possibles) return themeSource;
  if (themeSource === 'crypto') return horsCrypto(simple(titre));
  const generaliste = themeSource === 'france' || themeSource === 'monde';
  const lue = rubrique(url);
  const [t, c] = [simple(titre), simple(chapo)];
  const etranger = ETRANGER.test(t) && !FRANCAIS.test(t);
  // Les revues scientifiques rangent sous « planète » la géologie, les fossiles et l'espace.
  if (themeSource === 'sciences' && TERRE_ANCIENNE.test(t)) return 'sciences';
  // « Entreprise / santé » parle de laboratoires et d'usines, pas de santé.
  const industrie = themeSource === 'economie' && lue === 'sante';
  const presse = themeSource === 'economie' && (lue === 'monde' || lue === 'politique' || lue === 'justice');
  if (lue && !industrie && !presse && (generaliste ? lue !== 'economie' : possibles.includes(lue))) return lue === 'justice' && etranger ? 'monde' : lue;

  const base = generaliste && lue === 'economie' ? 'economie' : themeSource;
  // Depuis une source internationale, la politique doit citer la France, et elle seule.
  const enFrance = base === 'monde' ? FRANCAIS.test(t) && !ETRANGER.test(t) : !etranger;
  if (base === 'economie' || base === 'sciences') {
    const argent = base === 'economie' ? (['crypto', 'finance'] as const).find((x) => points(x, t, c) >= 4) : undefined;
    if (argent) return argent;
    if (base === 'economie') {
      if (ECONOMIQUE.test(t)) return base;
      if (ETRANGER.test(t) && CONFLIT.test(t)) return 'monde';
      // « En prison, au cinéma » : un titre judiciaire ne dit pas de quoi il parle.
      if (trouves(t, MOTS.justice!.fort) || /\bprison\b/.test(t)) return base;
    }
    const sortie = SORTIES[base]!.find(([, motif]) => motif.test(t))?.[0];
    if (sortie) return sortie;
  }
  // Les victimes d'une cyberattaque ne font pas un fait divers ; un suspect jugé, si.
  if (base === 'france' && CYBER.test(t) && !trouves(t, MOTS.justice!.fort) && !trouves(t, MOTS.politique!.fort)) return 'tech';
  const seuil = OEUVRE.test(t) ? 8 : 4;
  const notes = PRECISABLES[base]!.filter((x) => MOTS[x]).filter((x) => enFrance || (x !== 'politique' && x !== 'justice'))
    .map((x) => [x, points(x, t, c)] as const).filter(([, n]) => n >= seuil);
  const meilleur = notes.reduce<readonly [string, number] | null>((m, n) => (!m || n[1] > m[1] ? n : m), null);
  if (meilleur) return meilleur[0];
  return base === 'france' && etranger ? 'monde' : base;
}
