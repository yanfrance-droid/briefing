import { decodeHTML } from 'entities';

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

/** Adresse sans paramètres de suivi ni ancre ; null si elle n'est pas une adresse web. */
export function adresseCanonique(brute: string): string | null {
  let url: URL;
  try {
    url = new URL(decodeHTML(brute.trim()));
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  url.hash = '';
  const suivis = [...url.searchParams.keys()].filter((c) => SUIVI.test(c));
  for (const c of suivis) url.searchParams.delete(c);
  return url.href;
}

/** Date en millisecondes. Absente, illisible ou future : heure de collecte. */
export function datePublication(brute: string, maintenant: number): number {
  const date = Date.parse(brute.trim());
  return Number.isNaN(date) || date > maintenant ? maintenant : date;
}
