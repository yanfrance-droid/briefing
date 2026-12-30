import type { ArticleRecu } from './flux.ts';
import { adresseCanonique, datePublication } from './nettoyage.ts';

export type Reseau = 'Bluesky' | 'Mastodon';

/** Reconnaît une page Bluesky ou Mastodon, telle que copiée dans un navigateur ; null pour un flux ordinaire. */
export function lirePage(brute: string): { reseau: Reseau; url: string; compte: string } | null {
  let u: URL;
  try {
    u = new URL(brute.trim());
  } catch {
    return null;
  }
  if (u.hostname === 'bsky.app') {
    const compte = /^\/profile\/([\w.:-]+)/.exec(u.pathname)?.[1]?.toLowerCase();
    return compte ? { reseau: 'Bluesky', compte, url: `https://bsky.app/profile/${compte}` } : null;
  }
  // Un compte d'un autre serveur s'écrit /@nom@serveur : son propre serveur fait foi.
  const m = /^\/@(\w[\w.-]*?)(?:@([\w.-]+))?(?:\.rss|\/.*)?$/.exec(u.pathname);
  if (!m) return null;
  const hote = m[2]?.replace(/\.rss$/, '') ?? u.host;
  return { reseau: 'Mastodon', compte: `${m[1]}@${hote}`, url: `https://${hote}/@${m[1]}.rss` };
}

export const reseauDe = (url: string): Reseau | null => lirePage(url)?.reseau ?? null;

/** Adresse réellement interrogée. L'accès public de Bluesky ne demande ni compte ni clé. */
export function adresseCollecte(url: string): string {
  const page = lirePage(url);
  if (page?.reseau !== 'Bluesky') return url;
  return `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(page.compte)}&limit=50&filter=posts_no_replies`;
}

/** Rendez-vous, recrutement ou anecdote : en tête du message, tout le reste en parle. */
const ANNONCE = /^\W*newsletter\b|\b(candidatez|nous recrutons|on recrute|recrute ses|we(’|')re hiring|webinaire|save the date|jeu[- ]concours|le saviez-vous)/i;
/** Vœux, recrutement, dons et invitations : pas de l'actualité. */
const SANS_INFO = /^\s*newsletter\b|\b(joyeux no[ëe]l|joyeuses f[êe]tes|bonnes f[êe]tes|bonne ann[ée]e|meilleurs v[œo]e?ux|candidatez|nous recrutons|on recrute|recrute ses|rejoignez[- ]?(nous|le|la)?|we(’|')re hiring|webinaire|inscrivez-vous|abonnez-vous|faites un don|le saviez-vous|save the date|jeu[- ]concours)/i;
const VOEUX = /\b(joyeux no[ëe]l|joyeuses f[êe]tes|bonnes f[êe]tes|bonne ann[ée]e|meilleurs v[œo]e?ux)/i;
/** Sujets trop sérieux pour être perdus à cause d'une formule de politesse ou d'une invitation. */
const SERIEUX = /\b(vigilance|alertes?|urgence|danger\w*|temp[êe]tes?|cyclones?|crues?|inondations?|canicule|[ée]pid[ée]mies?|contamin\w+|rappel (de|du|des)|vuln[ée]rabilit[ée]s?|failles?|cyberattaques?|[ée]vacu\w+|d[ée]c[èe]s|morts?)(?![\p{L}])/iu;
const LONGUEUR_TITRE = 150;
/** Bien au-delà d'un vrai message : un texte démesuré bloquerait l'application pendant son découpage. */
const MESSAGE_MAX = 5000;

function nettoyer(texte: string): string[] {
  return texte.replace(/\r/g, '').split('\n').map((ligne) => ligne
    .replace(/(?:https?:\/\/)?(?:[\w-]+\.)+[a-z]{2,}\/\S*/gi, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    // « #IdéeReçue | » en tête change le sens de la phrase : l'étiquette reste, sous la forme « Idée reçue : ».
    .replace(/#([\p{L}\p{N}_]+)\s*\|/u, (_, e: string) => ` ${e.replace(/(?<=\p{Ll})\p{Lu}(?=\p{Ll})/gu, (c) => ` ${c.toLowerCase()}`)} : `)
    .replace(/➕/g, ' plus ').replace(/\.bsky\.social\b/g, '')
    .replace(/#(?=[\p{L}\p{N}])/gu, '')
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u200D\uFE0F\u20E3\u2B07\u2935\u27A1\u2797\u2795]/gu, ' ')
    .replace(/\s+/g, ' ').replace(/^[\s|:,-]+/, '')
    .replace(/(?:en savoir plus|en savoir|lire (?:ici|la suite|l[’']article)|à lire(?: ici)?|rendez-vous sur|découvrez l[’']article|le bulletin complet|plus d[’']informations sur)\s*:?\s*$/i, '')
    .trim()).filter((l) => /[\p{L}\p{N}]{2}/u.test(l));
}

/** Retire les phrases d'invitation ; null si le message ne contient rien d'autre d'utile. */
function utile(message: string): string | null {
  if (!SANS_INFO.test(message)) return message;
  // Les séparateurs sont gardés un rang sur deux, pour rendre le reste du message tel quel.
  const morceaux = message.split(/((?<=[.!?…])\s+|\n+)/);
  const premiere = morceaux.find((m) => /[\p{L}\p{N}]{2}/u.test(m)) ?? '';
  if (ANNONCE.test(premiere)) return null;
  const reste = morceaux.map((m) => {
    if (!SANS_INFO.test(m)) return m;
    // « Prudence sur les routes : abonnez-vous à nos alertes » : seul le début informe.
    const debut = /^(.*?)\s+:\s/su.exec(m)?.[1] ?? '';
    return SANS_INFO.test(debut) ? '' : debut;
  }).join('');
  return !SANS_INFO.test(premiere.split(/\s+:\s/)[0]!) && !VOEUX.test(message) || SERIEUX.test(reste) ? reste : null;
}

/** Sépare un message en titre et résumé ; null s'il n'apporte pas d'information. */
export function decouper(brut: string): { titre: string; chapo: string } | null {
  const message = utile(brut.slice(0, MESSAGE_MAX));
  if (message === null) return null;
  const lignes = nettoyer(message);
  while (lignes.length > 1 && lignes[0]!.length < 15) lignes.splice(0, 2, `${lignes[0]} ${lignes[1]}`);
  const complet = lignes.join(' ');
  if (complet.length < 40) return null;
  let titre = lignes[0]!;
  titre = /^.{30,150}?[.!?…](?=\s+[\p{Lu}«"])/u.exec(titre)?.[0] ?? titre;
  if (titre.length > LONGUEUR_TITRE) {
    // Phrase trop longue : titre coupé, texte entier dans le résumé.
    const debut = titre.slice(0, LONGUEUR_TITRE - 20);
    const coupe = /^.{100,}(?=[,;] )/.exec(debut)?.[0] ?? debut.replace(/[\s,;:(«"]+\S*$/, '');
    return { titre: `${coupe}…`, chapo: complet };
  }
  // « Lire le communiqué : » n'a plus de sens une fois le lien retiré.
  const chapo = complet.slice(titre.length).replace(/(^|[.!?…]\s+)[^.!?…]*:\s*$/, '$1').trim();
  return { titre: titre.replace(/\s*:$/, '').replace(/(?<!\.)\.$/, ''), chapo };
}

/** Les agences signalent les pays par des drapeaux : France seule, ou étranger. */
export function themeDrapeaux(message: string): string | undefined {
  const drapeaux: string[] = message.match(/\p{Regional_Indicator}{2}/gu) ?? [];
  if (!drapeaux.length) return undefined;
  const france = drapeaux.includes('🇫🇷');
  if (france && drapeaux.some((d) => d !== '🇫🇷')) return undefined;
  return france ? 'france' : 'monde';
}

interface Message {
  reason?: unknown;
  post: {
    uri: string;
    indexedAt: string;
    author: { handle: string; displayName?: string; labels?: { val: string }[] };
    record: { text?: string; createdAt?: string; reply?: unknown };
    embed?: { external?: Carte; media?: { external?: Carte } };
  };
}
interface Carte { uri: string; title?: string; description?: string }

function messages(json: string): Message[] {
  const recu = JSON.parse(json) as { feed?: Message[] };
  if (!Array.isArray(recu.feed)) throw new Error('Réponse de Bluesky inattendue');
  // Ni partages, ni réponses ; et rien des comptes qui refusent la lecture sans connexion.
  return recu.feed.filter((m) => !m.reason && !m.post.record.reply
    && !m.post.author.labels?.some((l) => l.val === '!no-unauthenticated'));
}

export const nomBluesky = (json: string): string => messages(json)[0]?.post.author.displayName?.trim() ?? '';

export function lireBluesky(json: string, maintenant: number): ArticleRecu[] {
  const articles = new Map<string, ArticleRecu>();
  for (const { post } of messages(json)) {
    const message = (post.record.text ?? '').slice(0, MESSAGE_MAX);
    const texte = decouper(message);
    if (!texte) continue;
    const carte = post.embed?.external ?? post.embed?.media?.external;
    const titreCarte = carte?.title?.replace(/\s+/g, ' ').trim() ?? '';
    const lien = titreCarte.length >= 15 ? adresseCanonique(carte!.uri) : null;
    const url = lien ?? `https://bsky.app/profile/${post.author.handle}/post/${post.uri.split('/').at(-1)}`;
    const complet = nettoyer(utile(message) ?? '').join(' ');
    const theme = themeDrapeaux(message);
    // Un même article annoncé plusieurs fois n'est gardé qu'une fois, à sa première date.
    articles.set(url, {
      guid: post.uri, url,
      ...(lien ? { titre: titreCarte, chapo: complet.replace(titreCarte, '').trim() } : texte),
      publieLe: datePublication(post.record.createdAt ?? post.indexedAt, maintenant),
      ...(theme && { theme }),
    });
  }
  return [...articles.values()];
}
