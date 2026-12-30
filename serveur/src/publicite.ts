/** Dossier de l'adresse par lequel le média signale lui-même une publicité ou un article commercial. */
const DOSSIER = /\/(bons?-plans?|bonplan|shopping|deals?|codes?-promos?|guides?-d-?achats?|publi-?(redactionnel|communique|reportage)s?|sponsorise[es]*|contenus?-(sponsorises?|partenaires?|de-marque)|partenaires?|partenariats?|brand-?(content|studio)|communiques?-de-presse)(\/|$)/i;
/** Même chose dans les rubriques du flux. */
const RUBRIQUE = /^(bons? plans?|sponsoris\w*|partenaires?|partenariats?|publi-?\w*|codes? promo|offres? (de noel|partenaires?)|deals?|shopping|guides? d.achats?|contenus? (sponsoris\w*|partenaires?|de marque)|communiques? de presse)$/;

/** Annonces repérées au titre. Réservé aux sources spécialisées : ailleurs, les prix et les soldes sont de l'actualité. */
const SPECIALISEES = new Set(['tech', 'sciences', 'crypto', 'finance']);
const TITRES: [string, RegExp][] = [
  ['Contenu sponsorisé', /\b(sponsoris\w+|article partenaire|contenu partenaire|publi-?redactionnel)\b|[([|–—-] ?en partenariat avec\b/],
  ['Bon plan', /\b(bons? plans?|codes? promo|en promo|prix (casse|mini|choc|fou)s?|meilleurs? prix|black friday|cyber monday|french days|prime day)\b/],
  ['Bon plan', /\d ?(€|euros?|%) (de |d')(remise|reduction|rabais|economies?)\b|\ba (moins de|seulement|partir de) \d[\d ,.]*( ?€| euros)\s*$|\b(remise|rabais|reduction) (de|chez|sur (amazon|fnac|cdiscount|darty|boulanger))\b/],
  ['Bon plan', /\b(offres? (limitees?|exceptionnelles?|flash)|ventes? (flash|privees?)|meilleures offres (sur|de|chez|pour))\b|(^|[ :])- ?\d{2} ?% sur (ce|cet|cette|ces|nos|tout le site)\b/],
  ['Offre commerciale', /\b(\w+ de (recompenses|bonus|cashback)|bonus de bienvenue|offre de bienvenue|parrainages?|comment participer|jeu-?concours|a gagner)\b/],
  ['Guide d’achat', /^(les (\d+ )?|quels? sont les |quelles? sont les |top \d+ (des )?)?(meilleur(e?s)|meilleur) (alternatives?|vpn|smartphones?|casques?|ecouteurs|pc|ordinateurs?|tablettes?|televiseurs?|tv|montres?|aspirateurs?|voitures?|plateformes?|exchanges?|wallets?|portefeuilles?|cartes?|banques? en ligne|courtiers?|offres?|forfaits?)\b|\b(guide d.achat|comparatif)\b/],
  ['Test de produit', /^(\[?test\]?( (de la|de l'|du|des|de))? |test ?:|prise en main\b|on a teste\b|nous avons teste\b|j'ai teste\b)/],
];

/** Un appareil à petit prix, pas une action en Bourse ni une voiture : réservé à la tech et aux sciences, sous 3 000 euros. */
const PETIT_PRIX = /\b(ce|cet|cette|ces) .{3,80} ((pass|chut|tomb)(e|ent)|descend(ent)?|est|sont) (enfin |deja |desormais )?(a|sous) (seulement |moins de |(la barre des |les ))?([12][ .]?)?\d{1,3}([.,]\d+)? ?(€|euros?)/;

/** « Test nucléaire » ou « test de dépistage » : rien à vendre. */
const PAS_UN_PRODUIT = /\b(nucleaires?|sanguins?|depistages?|cancers?|alzheimer|genetiques?|adn|pcr|antigeniques?|salivaires?|cliniques?|medica\w+|vaccins?|patients?|missiles?|fusees?|en vol|armees?|coree|nasa|esa|chercheurs?|scientifiques?|sirenes?|alertes?)\b/;

/** Annonces reconnaissables dans n'importe quel média : il parle de lui-même, ou propose un achat de fête. */
const PARTOUT: [string, RegExp][] = [
  ['Appel aux dons', /\b(faites un don|vos dons nous|soutenez (notre|votre) (travail|journal|redaction|media|site)|notre campagne de dons?)\b/],
  ['Offre d’abonnement', /\b(nos offres d'abonnements?|notre offre d'abonnement|nos abonnements (cadeaux?|a prix|en promotion)|abonnez-vous (des|pour|maintenant|et (profitez|recevez|beneficiez)|a (nos|notre|votre|partir|l'offre|\d))|derniers jours pour (vous abonner|profiter de (nos|notre) offres?)|offrez (un|votre|l') ?abonnement|\d+ ?% sur (votre|notre|nos|l'|un) ?abonnements?|abonnement\b.{0,15}- ?\d+ ?% (pendant|jusqu|des|la premiere))\b/],
  ['Guide d’achat', /^quel(le)?s? .{2,40} (choisir|offrir) pour (les fetes|noel|le reveillon|le nouvel an|la saint-valentin|la fete des (meres|peres))\b|\b(idees?|pistes|conseils) (cadeaux? pour|pour (choisir )?(sa|son|une) (tenue|cadeau)\b)|\b(restaurants?|palaces?|hotels?) ou (vivre|passer|reserver|feter|celebrer)\b/],
];
/** Une arnaque aux dons, une loi sur les abonnements ou le bilan des soldes est une actualité. */
const ACTUALITE = /\b(arnaques?|escroquer\w+|fraudes?|faux|enquetes?|plaintes?|justice|tribunal|proces|condamn\w+|sanctionn\w+|amendes?|interdi\w+|pirat\w+|cyberattaques?|inqui\w+|recul\w+|ventes?(?! (flash|privee))|commercants?|industriels?|ministres?|ministere|gouvernement|senat|assemblee nationale|europe(en|enne|ens|ennes)?|bruxelles|hopita(l|ux)|electricite|petrole)\b/;

const simple = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'").replace(/[\u00a0\u202f]/g, ' ').replace(/[−‑]/g, '-').toLowerCase().trim();

/** Vrai si une rubrique du flux annonce une publicité. */
export const rubriquePub = (rubriques: string[]): boolean => rubriques.some((r) => RUBRIQUE.test(simple(r)));

/** Raison pour laquelle un article est une publicité, ou null. */
export function raisonPub(a: { url: string; titre: string; theme: string; pub: number | null }): string | null {
  if (a.pub || DOSSIER.test(a.url)) return 'Signalé comme commercial par le média';
  const t = simple(a.titre);
  // Dans le doute, l'article est gardé : une publicité de trop gêne moins qu'une actualité perdue.
  if (ACTUALITE.test(t)) return null;
  const partout = PARTOUT.find(([, motif]) => motif.test(t))?.[0];
  if (partout || !SPECIALISEES.has(a.theme)) return partout ?? null;
  if ((a.theme === 'tech' || a.theme === 'sciences') && PETIT_PRIX.test(t)) return 'Bon plan';
  const raison = TITRES.find(([, motif]) => motif.test(t))?.[0] ?? null;
  return raison === 'Test de produit' && PAS_UN_PRODUIT.test(t) ? null : raison;
}
