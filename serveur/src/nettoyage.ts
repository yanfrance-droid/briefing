import { decodeHTML } from 'entities';
import { local } from './calendrier.ts';

const BLOCS = /<\/?(?:p|div|br|li|ul|ol|h[1-6]|figure|figcaption|blockquote|table|tr|td|img|hr)\b[^>]*>/gi;

/** Au-delà, un résumé n'est plus un résumé. */
const TAILLE_MAX = 100_000;

/**
 * Remplace seulement jusqu'à la dernière fin possible. Sans cette limite, un texte rempli de débuts de balises
 * jamais fermées est relu en entier pour chacun d'eux : 24 secondes de blocage pour 200 Ko.
 */
function retirer(texte: string, motif: RegExp, fin: string, par = ' '): string {
  const i = texte.lastIndexOf(fin);
  return i < 0 ? texte : texte.slice(0, i + fin.length).replace(motif, par) + texte.slice(i + fin.length);
}

/** Transforme un fragment HTML, échappé ou non, en texte simple sur une ligne. */
export function texteSimple(brut: string): string {
  let t = decodeHTML(brut.slice(0, TAILLE_MAX)).replace(/<\/(script|style)\s*>/gi, (f) => (/script/i.test(f) ? '</script>' : '</style>'));
  t = retirer(t, /<script\b[\s\S]*?<\/script>/gi, '</script>');
  t = retirer(t, /<style\b[\s\S]*?<\/style>/gi, '</style>');
  t = retirer(t, /<!--[\s\S]*?-->/g, '-->');
  t = retirer(t, BLOCS, '>');
  return decodeHTML(retirer(t, /<\/?[a-z][^>]*>/gi, '>', '')).replace(/[\u200B\uFEFF\u00AD]/g, '').replace(/\s+/g, ' ').trim();
}

/** Retire du chapô les mentions automatiques sans information. */
export function nettoyerChapo(brut: string): string {
  return texteSimple(brut)
    .replace(/^Publié le \d{1,2}\/\d{1,2}\/\d{4}$/, '')
    .replace(/\s*(?:L[’']article|Cet article) .{0,300} est apparu en premier sur .{1,80}$/, '')
    .trim();
}

const SUIVI = /^(?:utm_.*|xtor|at_.*|fbclid|gclid|mc_cid|mc_eid)$/i;

/** Adresse sans paramètres de suivi ni ancre ; null si elle n'est pas une adresse web. Une adresse incomplète part de `depuis`. */
export function adresseCanonique(brute: string, depuis?: string): string | null {
  const adresse = decodeHTML(brute.trim());
  if (!adresse) return null;
  let url: URL;
  try {
    url = new URL(/^www\./i.test(adresse) ? `https://${adresse}` : adresse, depuis);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  url.hash = '';
  const suivis = [...url.searchParams.keys()].filter((c) => SUIVI.test(c));
  for (const c of suivis) url.searchParams.delete(c);
  return url.href;
}

const MOIS = ['jan', 'f[eé]v|feb', 'mar', 'avr|apr', 'mai|may', 'juin|jun', 'juil|jul', 'ao[uû]|aug', 'sep', 'oct', 'nov', 'd[eé]c'].map((m) => new RegExp(`^(${m})`));
const HEURE_LUE = '(?:,?(?: |t)(?:[àa] )?(\\d{1,2})(?:[:h](\\d{2}))?(?::(\\d{2})(?:\\.\\d+)?)?)?';
/** « mar. 29 décembre 2026 10:00 », « 29/12/2026 » (jour d'abord) et « 2026-12-29 10:00 ». */
const EN_LETTRES = new RegExp(`^(?:\\p{L}+\\.?,? )?(\\d{1,2})(?:er)? (\\p{L}+)\\.?,? (\\d{4})${HEURE_LUE} ?(.*)$`, 'u');
const EN_CHIFFRES = new RegExp(`^(\\d{1,2})/(\\d{1,2})/(\\d{4})${HEURE_LUE} ?(.*)$`);
const SANS_FUSEAU = new RegExp(`^(\\d{4})-(\\d{2})-(\\d{2})${HEURE_LUE}$`);

/** Décalage en minutes ; null pour l'heure de l'application, undefined si l'écriture est inconnue. */
function decalage(zone: string): number | null | undefined {
  if (!zone || zone === 'europe/paris') return null;
  if (/^(z|ut|utc|gmt)$/.test(zone)) return 0;
  if (zone === 'cet') return 60;
  if (zone === 'cest') return 120;
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(zone);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : undefined;
}

/** Les écritures que `Date.parse` refuse ou comprend de travers : mois en français, jour en premier, heure sans fuseau. */
function lireDate(brute: string): number {
  const t = brute.trim().slice(0, 100).toLowerCase().replace(/\s+/g, ' ');
  let m = EN_LETTRES.exec(t);
  let [jour, mois, annee] = m ? [Number(m[1]), MOIS.findIndex((x) => x.test(m![2]!)) + 1, Number(m[3])] : [0, 0, 0];
  if (!m && (m = EN_CHIFFRES.exec(t))) [jour, mois, annee] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (!m && (m = SANS_FUSEAU.exec(t)) && m[4]) [annee, mois, jour] = [Number(m[1]), Number(m[2]), Number(m[3])];
  // Mois en premier, à l'américaine : seulement si l'autre lecture est impossible.
  if (mois > 12 && jour <= 12) [jour, mois] = [mois, jour];
  const zone = decalage((m?.[7] ?? '').replace(/[()]/g, '').trim());
  if (!m || zone === undefined || mois < 1 || mois > 12 || jour < 1 || jour > 31) return Date.parse(brute.trim());
  const utc = Date.UTC(annee, mois - 1, jour, Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0));
  if (zone !== null) return utc - zone * 60_000;
  const ici = (ms: number) => { const l = local(ms); return Date.parse(`${l.jour}T${l.heure}:00Z`) - Math.floor(ms / 60_000) * 60_000; };
  // Deux fois : le décalage peut changer entre les deux instants, au passage à l'heure d'été.
  return utc - ici(utc - ici(utc));
}

/** Date en millisecondes. Absente, illisible ou future : heure de collecte. */
export function datePublication(brute: string, maintenant: number): number {
  const date = lireDate(brute);
  return Number.isNaN(date) || date > maintenant ? maintenant : date;
}
