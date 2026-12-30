import { decodeHTML } from 'entities';
import { XMLParser } from 'fast-xml-parser';
import { adresseCanonique, datePublication, nettoyerChapo, texteSimple } from './nettoyage.ts';
import { rubriquePub } from './publicite.ts';
import { decouper, lireBluesky, nomBluesky, reseauDe } from './reseaux.ts';

export interface ArticleRecu {
  guid: string;
  url: string;
  titre: string;
  chapo: string;
  publieLe: number;
  /** Thème propre à l'article, quand le message l'indique. */
  theme?: string;
  /** Rangé par le média parmi ses publicités. */
  pub?: boolean;
}

// Les entités sont décodées par nettoyage.ts, pas par le lecteur XML.
const reglages = {
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  parseTagValue: false,
  parseAttributeValue: false,
  processEntities: false,
  isArray: (nom: string) => nom === 'item' || nom === 'entry' || nom === 'link',
  // Leur mise en forme est du texte, pas de la structure : sinon « Le <i>vrai</i> titre » perd un mot.
  stopNodes: ['title', 'description', 'summary', 'content', 'content:encoded'].map((nom) => `*.${nom}`),
};
const lecteur = new XMLParser(reglages);

/** Les flux suivis en donnent 200 au plus. */
const ARTICLES_MAX = 1000;

type Noeud = Record<string, unknown>;

function texte(valeur: unknown): string {
  if (typeof valeur === 'string') return valeur.includes('<![CDATA[') ? valeur.replaceAll('<![CDATA[', '').replaceAll(']]>', '') : valeur;
  if (Array.isArray(valeur)) return texte(valeur[0]);
  if (valeur && typeof valeur === 'object') return texte((valeur as Noeud)['#text']);
  return '';
}

function lien(valeur: unknown): string {
  const liens = Array.isArray(valeur) ? valeur : [valeur];
  for (const l of liens) {
    if (typeof l === 'string' && l.trim()) return l;
    if (l && typeof l === 'object') {
      const rel = (l as Noeud)['@rel'];
      const href = (l as Noeud)['@href'];
      if (typeof href === 'string' && (rel === undefined || rel === 'alternate')) return href;
      if (texte(l)) return texte(l);
    }
  }
  return '';
}

const rubriques = (v: unknown): string[] => (Array.isArray(v) ? v : [v])
  .map((c) => texteSimple(texte(c) || texte((c as Noeud | undefined)?.['@term']))).filter(Boolean);

/** Certains flux écrivent `<atom:feed>` et `<atom:entry>` : le même flux, avec un préfixe partout. */
function lireXml(xml: string): Noeud {
  const doc = lecteur.parse(xml) as Noeud;
  const prefixe = Object.keys(doc).find((nom) => /^[\w-]+:feed$/.test(nom))?.replace(/feed$/, '');
  return prefixe ? new XMLParser({ ...reglages, transformTagName: (nom) => (nom.startsWith(prefixe) ? nom.slice(prefixe.length) : nom) }).parse(xml) as Noeud : doc;
}

function racineFlux(xml: string): Noeud {
  const doc = lireXml(xml);
  const rss = doc.rss as Noeud | undefined;
  const rdf = doc['rdf:RDF'] as Noeud | undefined;
  const racine = (rss?.channel ?? rdf ?? doc.feed) as Noeud | undefined;
  if (racine === undefined) throw new Error('Le document reçu n’est pas un flux RSS ou Atom');
  // Un canal vide est lu comme une chaîne de caractères.
  return typeof racine === 'object' ? racine : {};
}

export function titreFlux(xml: string): string {
  return texteSimple(texte(racineFlux(xml).title)).slice(0, 60);
}

const EXTRAIT = 500;
/** Sans résumé, le début de l'article en tient lieu. */
function extrait(v: unknown): string {
  const t = nettoyerChapo(texte(v));
  return t.length > EXTRAIT ? `${t.slice(0, EXTRAIT).replace(/\s+\S*$/, '')}…` : t;
}

/** Une adresse de fiche sert de lien quand le flux n'en donne pas d'autre. */
function permalien(guid: unknown): string {
  const t = texte(guid).trim();
  return /^https?:\/\//i.test(t) && (guid as Noeud | undefined)?.['@isPermaLink'] !== 'false' ? t : '';
}

/** Lit un flux RSS 2.0, RDF ou Atom. Lève une erreur si le document n'est pas un flux. `adresse` complète les liens relatifs. */
export function lireFlux(xml: string, maintenant: number, adresse?: string): ArticleRecu[] {
  const racine = racineFlux(xml);
  const depuis = [racine['@xml:base'], lien(racine.link), adresse].map((a) => (typeof a === 'string' ? adresseCanonique(a, adresse) : null)).find(Boolean) ?? undefined;
  const mastodon = /^Mastodon/.test(texte(racine.generator));
  const articles: ArticleRecu[] = [];
  for (const e of ((racine.item ?? racine.entry ?? []) as Noeud[]).slice(0, ARTICLES_MAX)) {
    const url = adresseCanonique(lien(e.link) || permalien(e.guid), depuis);
    let titre = texteSimple(texte(e.title));
    let chapo = nettoyerChapo(texte(e.description ?? e.summary)) || extrait(e['content:encoded'] ?? e.content);
    if (!titre && mastodon) {
      // Un message n'a pas de titre : il est tiré de sa première phrase.
      const message = decouper(decodeHTML(texte(e.description)).split(/<br\s*\/?>|<\/p>/i).map(texteSimple).join('\n'));
      if (message) ({ titre, chapo } = message);
    }
    if (!url || !titre) continue;
    articles.push({
      guid: texte(e.guid ?? e.id).trim() || url,
      url,
      titre,
      chapo,
      ...(rubriquePub(rubriques(e.category)) && { pub: true }),
      publieLe: datePublication(texte(e.pubDate ?? e['dc:date'] ?? e.published ?? e.updated), maintenant),
    });
  }
  return articles;
}

/** Lit ce qu'une source a répondu : flux RSS, Atom, Mastodon ou page Bluesky. */
export const lireContenu = (url: string, contenu: string, maintenant: number): ArticleRecu[] =>
  (reseauDe(url) === 'Bluesky' ? lireBluesky(contenu, maintenant) : lireFlux(contenu, maintenant, url));

export const nomContenu = (url: string, contenu: string): string =>
  (reseauDe(url) === 'Bluesky' ? nomBluesky(contenu) : titreFlux(contenu)).slice(0, 60);
