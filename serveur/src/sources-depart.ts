import { HEURE, JOUR } from './config.ts';

export interface SourceDepart {
  cle: string;
  nom: string;
  /** Deux flux d'un même média comptent pour une seule source indépendante. */
  media: string;
  url: string;
  theme: string;
  priorite: 'haute' | 'normale';
  fiable: boolean;
  /** Sans article plus récent que ce délai, le flux est signalé muet. */
  delaiMuet: number;
}

const s = (
  cle: string, nom: string, media: string, theme: string,
  priorite: 'haute' | 'normale', fiable: boolean, delaiMuet: number, url: string,
): SourceDepart => ({ cle, nom, media, theme, priorite, fiable, delaiMuet, url });

/** Sources ajoutées au démarrage si elles manquent ; voir docs/sources.md. */
export const sourcesDepart: SourceDepart[] = [
  s('franceinfo', 'franceinfo', 'franceinfo', 'france', 'haute', true, 12 * HEURE, 'https://www.franceinfo.fr/titres.rss'),
  s('lemonde', 'Le Monde', 'lemonde', 'france', 'haute', true, 12 * HEURE, 'https://www.lemonde.fr/rss/en_continu.xml'),
  s('lefigaro', 'Le Figaro', 'lefigaro', 'france', 'haute', true, 12 * HEURE, 'https://www.lefigaro.fr/rss/figaro_flash-actu.xml'),
  s('liberation', 'Libération', 'liberation', 'france', 'normale', true, JOUR, 'https://www.liberation.fr/arc/outboundfeeds/rss-all/?outputType=xml'),
  s('france24', 'France 24', 'france24', 'monde', 'haute', true, 12 * HEURE, 'https://www.france24.com/fr/rss'),
  s('rfi', 'RFI', 'rfi', 'monde', 'haute', true, 12 * HEURE, 'https://www.rfi.fr/fr/rss'),
  s('courrier', 'Courrier international', 'courrier', 'monde', 'normale', false, 2 * JOUR, 'https://www.courrierinternational.com/feed/all/rss.xml'),
  s('latribune', 'La Tribune', 'latribune', 'economie', 'normale', true, 2 * JOUR, 'https://www.latribune.fr/rss/homepage'),
  s('challenges', 'Challenges', 'challenges', 'economie', 'normale', false, 2 * JOUR, 'https://www.challenges.fr/rss.xml'),
  s('bfmbourse', 'BFM Bourse', 'bfm', 'finance', 'normale', false, 4 * JOUR, 'https://www.tradingsat.com/rssbourse.xml'),
  s('lemonde-argent', 'Le Monde Argent', 'lemonde', 'finance', 'normale', false, 4 * JOUR, 'https://www.lemonde.fr/argent/rss_full.xml'),
  s('amf', 'AMF', 'amf', 'finance', 'normale', false, 21 * JOUR, 'https://www.amf-france.org/fr/flux-rss/display/21'),
  s('cryptoast', 'Cryptoast', 'cryptoast', 'crypto', 'normale', false, 3 * JOUR, 'https://cryptoast.fr/feed/'),
  s('coinacademy', 'Coin Academy', 'coinacademy', 'crypto', 'normale', false, 3 * JOUR, 'https://coinacademy.fr/feed/'),
  s('next', 'Next', 'next', 'tech', 'normale', false, 4 * JOUR, 'https://next.ink/feed/free'),
  s('numerama', 'Numerama', 'numerama', 'tech', 'normale', false, 2 * JOUR, 'https://www.numerama.com/feed/'),
  s('briefia', 'Brief IA', 'briefia', 'tech', 'normale', false, 3 * JOUR, 'https://www.briefia.fr/rss.xml'),
  s('ansm-actualites', 'ANSM (actualités)', 'ansm', 'sante', 'normale', true, 10 * JOUR, 'https://ansm.sante.fr/rss/actualites'),
  s('ansm-securite', 'ANSM (sécurité)', 'ansm', 'materiel-medical', 'normale', true, 10 * JOUR, 'https://ansm.sante.fr/rss/informations_securite'),
  s('has-recommandations', 'HAS (recommandations)', 'has', 'sante', 'normale', true, 45 * JOUR, 'https://www.has-sante.fr/feed/Rss2.jsp?id=p_3081452'),
  s('has-dispositifs', 'HAS (dispositifs médicaux)', 'has', 'materiel-medical', 'normale', true, 45 * JOUR, 'https://www.has-sante.fr/feed/Rss2.jsp?id=p_3081446'),
  s('ticpharma', 'TICpharma', 'ticpharma', 'sante', 'normale', false, 21 * JOUR, 'https://www.ticpharma.com/FluxRSS'),
  s('sciencesetavenir', 'Sciences et Avenir', 'sciencesetavenir', 'sciences', 'normale', false, 3 * JOUR, 'https://www.sciencesetavenir.fr/rss.xml'),
  s('futura', 'Futura', 'futura', 'sciences', 'normale', false, 3 * JOUR, 'https://www.futura-sciences.com/rss/actualites.xml'),
  s('lequipe', 'L’Équipe', 'lequipe', 'sport', 'normale', false, JOUR, 'https://dwh.lequipe.fr/api/edito/rss?path=/'),
  s('franceinfo-culture', 'franceinfo culture', 'franceinfo', 'culture', 'normale', true, 3 * JOUR, 'https://www.franceinfo.fr/culture.rss'),
  s('bsky-afp', 'AFP', 'afp', 'france', 'haute', true, JOUR, 'https://bsky.app/profile/afp.com'),
  s('bsky-afp-factuel', 'AFP Factuel', 'afp', 'france', 'normale', false, 14 * JOUR, 'https://bsky.app/profile/factuel.afp.com'),
  s('bsky-mediapart', 'Mediapart', 'mediapart', 'france', 'normale', true, 2 * JOUR, 'https://bsky.app/profile/mediapart.fr'),
  s('bsky-meteofrance', 'Météo-France', 'meteofrance', 'france', 'normale', false, 14 * JOUR, 'https://bsky.app/profile/meteofrance.com'),
  s('bsky-santepubliquefrance', 'Santé publique France', 'santepubliquefrance', 'sante', 'normale', false, 30 * JOUR, 'https://bsky.app/profile/santepubliquefrance.fr'),
  s('bsky-cnrs', 'CNRS', 'cnrs', 'sciences', 'normale', false, 21 * JOUR, 'https://bsky.app/profile/cnrs.fr'),
  s('bsky-insee', 'Insee', 'insee', 'economie', 'normale', false, 21 * JOUR, 'https://bsky.app/profile/insee.fr'),
  s('bsky-anssi', 'ANSSI', 'anssi', 'tech', 'normale', false, 21 * JOUR, 'https://bsky.app/profile/anssi-fr.bsky.social'),
  s('mastodon-laquadrature', 'La Quadrature du Net', 'laquadrature', 'tech', 'normale', false, 30 * JOUR, 'https://mamot.fr/@LaQuadrature.rss'),
];
