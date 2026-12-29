import { XMLParser } from 'fast-xml-parser';
import { adresseCanonique, datePublication, nettoyerChapo, texteSimple } from './nettoyage.ts';

export interface ArticleRecu {
  guid: string;
  url: string;
  titre: string;
  chapo: string;
  publieLe: number;
}

// Les entités sont décodées par nettoyage.ts, pas par le lecteur XML.
const lecteur = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  parseTagValue: false,
  parseAttributeValue: false,
  processEntities: false,
  isArray: (nom) => nom === 'item' || nom === 'entry' || nom === 'link',
});

type Noeud = Record<string, unknown>;

function texte(valeur: unknown): string {
  if (typeof valeur === 'string') return valeur;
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

function racineFlux(xml: string): Noeud {
  const doc = lecteur.parse(xml) as Noeud;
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

/** Lit un flux RSS 2.0, RDF ou Atom. Lève une erreur si le document n'est pas un flux. */
export function lireFlux(xml: string, maintenant: number): ArticleRecu[] {
  const racine = racineFlux(xml);
  const articles: ArticleRecu[] = [];
  for (const e of (racine.item ?? racine.entry ?? []) as Noeud[]) {
    const url = adresseCanonique(lien(e.link));
    const titre = texteSimple(texte(e.title));
    if (!url || !titre) continue;
    articles.push({
      guid: texte(e.guid ?? e.id).trim() || url,
      url,
      titre,
      chapo: nettoyerChapo(texte(e.description ?? e.summary)),
      publieLe: datePublication(texte(e.pubDate ?? e['dc:date'] ?? e.published ?? e.updated), maintenant),
    });
  }
  return articles;
}
