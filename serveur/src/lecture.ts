import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';
import type { Base } from './base.ts';
import { Invalide } from './reglages.ts';
import { adressePublique } from './sources.ts';
import { telecharger } from './telechargement.ts';
import type { Bloc, Lecture } from './types.ts';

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

const memoire = new Map<string, Lecture>();

/** Seules les adresses déjà connues de l'application peuvent être lues. */
function connue(base: Base, url: string): boolean {
  if (base.prepare('SELECT 1 FROM articles WHERE url = ?').get(url)) return true;
  const cherche = JSON.stringify(url);
  return ['SELECT 1 FROM favoris WHERE instr(copie, ?)', 'SELECT 1 FROM passe WHERE instr(faits, ?)',
    'SELECT 1 FROM briefings WHERE instr(contenu, ?)'].some((sql) => base.prepare(sql).get(cherche));
}

export async function lireArticle(base: Base, url: unknown): Promise<Lecture> {
  if (typeof url !== 'string' || !connue(base, url)) throw new Invalide('Article inconnu');
  const garde = memoire.get(url);
  if (garde) return garde;
  let html: string;
  try {
    html = (await telecharger(await adressePublique(url), { etag: null, modifieHttp: null }, { pauses: [1000], delai: 10_000 })).xml;
  } catch {
    // Un refus du site est respecté : le résumé et le lien restent disponibles.
    throw new Invalide('Ce site ne permet pas la lecture dans l’application.');
  }
  if (payant(html)) throw new Invalide('Article réservé aux abonnés du site.');
  const blocs = extraireTexte(html);
  const mots = blocs.reduce((n, b) => n + b.texte.split(' ').length, 0);
  if (mots < 60) throw new Invalide('Le texte de cet article n’a pas pu être récupéré.');
  const lecture: Lecture = { blocs, minutes: Math.max(1, Math.round(mots / 230)), partiel: COUPURE.test(html) };
  // Mémoire courte : le texte complet n'est jamais enregistré dans la base.
  memoire.set(url, lecture);
  if (memoire.size > 50) memoire.delete(memoire.keys().next().value!);
  return lecture;
}
