import { decodeHTML } from 'entities';

const BLOCS = /<\/?(?:p|div|br|li|ul|ol|h[1-6]|figure|figcaption|blockquote|table|tr|td|img|hr)\b[^>]*>/gi;

/** Transforme un fragment HTML, échappé ou non, en texte simple sur une ligne. */
export function texteSimple(brut: string): string {
  return decodeHTML(
    decodeHTML(brut)
      .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(BLOCS, ' ')
      .replace(/<\/?[a-z][^>]*>/gi, ''),
  ).replace(/[\u200B\uFEFF\u00AD]/g, '').replace(/\s+/g, ' ').trim();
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
