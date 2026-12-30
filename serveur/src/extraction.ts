import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';
import type { Bloc } from './types.ts';

/** Phrases d'habillage des sites, sans intérêt dans le texte. */
const HABILLAGE = /^(publi[ée] le\b.{0,120}|mis à jour le\b.{0,80}|publicit[ée]|l['’][ée]quipepublicit[ée].*|(à|a) lire (aussi|également).*|lire aussi.*|cela vous intéressera aussi.*|\[en vidéo\].*|pour afficher ce contenu.*|temps de lecture.*|partager.{0,40}|s['’]abonner.*|réagir|commenter|newsletter.*|podcast|flux rss|ajoutez .{2,30} à votre écran d['’]accueil.*|en cliquant sur.*|quel plaisir de vous retrouver.*|mots-clés associés.*|l['’][ée]quipe|afp ?,?|\d+ (commentaire|réaction)s?.*|les commentaires (sont|ont été) .*|en vous abonnant, .*|shorts|exemple : \S+@\S+|toute l['’]actu .{2,40}|.*(accepter les cookies|cookies ou (autres )?traceurs).*)$/i;
const COUPURE = /pour accéder à la suite|la suite (de cet article )?est réservée|il vous reste .{1,20} à lire/i;

const net = (t: string | null) => (t ?? '').replace(/\(?nouvelle fenêtre\)?/gi, '').replace(/\s+/g, ' ').trim();

/** Extrait le texte de l'article en blocs simples : aucun code du site n'est conservé. */
export function extraireTexte(html: string): Bloc[] {
  const { document } = parseHTML(html);
  const article = new Readability(document as never).parse();
  if (!article?.content) return [];
  const racine = parseHTML(`<!doctype html><html><body>${article.content}</body></html>`).document.body;
  const blocs: Bloc[] = [];
  const vus = new Set<string>();
  for (const n of racine.querySelectorAll('p, h2, h3, h4, li, blockquote')) {
    // Un paragraphe placé dans une citation ou une liste est repris par son parent.
    if (n.parentElement?.closest('blockquote, li, p')) continue;
    if (n.closest('figure, figcaption, aside, nav')) continue;
    const texte = net(n.textContent);
    // Un bloc fait uniquement de liens renvoie vers d'autres articles.
    const liens = [...n.querySelectorAll('a')].reduce((s, a) => s + net(a.textContent).length, 0);
    if (n.tagName !== 'BLOCKQUOTE' && liens > texte.length * 0.7) continue;
    if (texte.length < 3 || COUPURE.test(texte) || HABILLAGE.test(texte) || vus.has(texte)) continue;
    vus.add(texte);
    const type = /^H/.test(n.tagName) ? 'titre' : n.tagName === 'LI' ? 'liste' : n.tagName === 'BLOCKQUOTE' ? 'citation' : 'texte';
    blocs.push({ type, texte });
  }
  // Le titre de l'article est déjà affiché ; un intertitre final n'annonce plus rien.
  // Aux deux bouts, les fragments sans phrase sont des rubriques, signatures ou boutons.
  const miette = (b: Bloc | undefined) => b !== undefined && (b.type === 'titre' || (b.texte.length < 60 && !/[.!?…»"]$/.test(b.texte)));
  while (miette(blocs[0])) blocs.shift();
  while (miette(blocs.at(-1))) blocs.pop();
  return blocs;
}

const payant = (html: string) => /"isAccessibleForFree"\s*:\s*"?false/i.test(html);

export interface Analyse { payant: boolean; partiel: boolean; blocs: Bloc[] }

export function analyserPage(html: string): Analyse {
  if (payant(html)) return { payant: true, partiel: false, blocs: [] };
  return { payant: false, partiel: COUPURE.test(html), blocs: extraireTexte(html) };
}
