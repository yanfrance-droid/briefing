import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { ajouterSource, lireSources, transaction, type Base, type Source } from './base.ts';
import { collecterSource } from './collecte.ts';
import { JOUR } from './config.ts';
import { etatSource } from './etat.ts';
import { lireContenu, nomContenu } from './flux.ts';
import { sourcesLocales } from './lieux.ts';
import { adresseCollecte, lirePage, reseauDe } from './reseaux.ts';
import { Invalide, lireReglages } from './reglages.ts';
import { telecharger } from './telechargement.ts';
import { THEMES } from './themes.ts';
import type { EssaiFlux, SourceLocale, SourceVue } from './types.ts';

const prives = new BlockList();
for (const [reseau, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.168.0.0', 16], ['224.0.0.0', 3]] as const) prives.addSubnet(reseau, bits, 'ipv4');
for (const [reseau, bits] of [['::', 127], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) prives.addSubnet(reseau, bits, 'ipv6');

/** Refuse les adresses du réseau local : un flux est toujours sur Internet. */
export async function adressePublique(brute: unknown): Promise<string> {
  let url: URL;
  try {
    url = new URL(String(brute).trim());
  } catch {
    throw new Invalide('Adresse incorrecte. Elle doit commencer par https://');
  }
  if (!/^https?:$/.test(url.protocol) || url.username) throw new Invalide('Adresse incorrecte. Elle doit commencer par https://');
  const hote = url.hostname.replace(/^\[|\]$/g, '');
  const adresses = isIP(hote) ? [{ address: hote, family: isIP(hote) }] : await lookup(hote, { all: true }).catch(() => []);
  if (!adresses.length) throw new Invalide('Site introuvable. Vérifier l’adresse.');
  if (adresses.some((a) => prives.check(a.address, a.family === 6 ? 'ipv6' : 'ipv4'))) {
    throw new Invalide('Cette adresse appartient à un réseau local.');
  }
  return url.href;
}

export async function essayerFlux(brute: unknown): Promise<EssaiFlux & { url: string }> {
  const page = lirePage(String(brute));
  const url = await adressePublique(page?.url ?? brute);
  try {
    const { xml } = await telecharger(adresseCollecte(url), { etag: null, modifieHttp: null }, { pauses: [1000], delai: 10_000 });
    const articles = lireContenu(url, xml, Date.now());
    return { url, nom: nomContenu(url, xml) || page?.compte || new URL(url).hostname, total: articles.length, titres: articles.slice(0, 3).map((a) => a.titre) };
  } catch (e) {
    if (page) throw new Invalide(page.reseau === 'Bluesky' ? 'Page Bluesky introuvable ou fermée au public'
      : 'Page introuvable. Seuls les flux RSS, Bluesky et Mastodon sont acceptés.');
    throw new Invalide(`Flux inutilisable : ${(e as Error).message}`);
  }
}

const themeValide = (t: unknown): string => {
  if (!THEMES.includes(t as string)) throw new Invalide('Thème inconnu');
  return t as string;
};

const nomValide = (n: unknown): string => {
  const nom = typeof n === 'string' ? n.trim() : '';
  if (!nom || nom.length > 60) throw new Invalide('Le nom doit avoir entre 1 et 60 caractères');
  return nom;
};

export async function creerSource(base: Base, demande: Record<string, unknown>): Promise<void> {
  const theme = themeValide(demande.theme);
  const nom = nomValide(demande.nom);
  const { url } = await essayerFlux(demande.url);
  if (lireSources(base).some((s) => s.url === url)) throw new Invalide('Cette source est déjà dans la liste');
  const page = lirePage(url);
  const site = page?.compte ?? new URL(url).hostname.replace(/^www\./, '');
  // La page d'un média déjà suivi ne compte pas comme un média de plus.
  const media = lireSources(base).find((s) => s.media === site.split('.')[0])?.media ?? site;
  ajouterSource(base, {
    cle: `perso-${randomUUID()}`, nom, media, url, theme,
    priorite: 'normale', fiable: false, delaiMuet: (page ? 30 : 7) * JOUR,
  });
  await collecterSource(base, lireSources(base).find((s) => s.url === url)!);
}

export function listerLocales(base: Base): SourceLocale[] {
  const presentes = new Set(lireSources(base).map((s) => s.cle));
  const vues = new Map<string, SourceLocale>();
  for (const lieu of lireReglages(base).lieux) {
    for (const s of sourcesLocales(lieu)) {
      if (!vues.has(s.cle)) vues.set(s.cle, { cle: s.cle, nom: s.nom, zone: lieu.nom, ajoutee: presentes.has(s.cle) });
    }
  }
  return [...vues.values()];
}

export async function ajouterLocale(base: Base, cle: unknown): Promise<void> {
  const s = lireReglages(base).lieux.flatMap(sourcesLocales).find((x) => x.cle === cle);
  if (!s) throw new Invalide('Cette source ne correspond à aucun lieu choisi');
  ajouterSource(base, s);
  await collecterSource(base, lireSources(base).find((x) => x.cle === cle)!);
}

const supprimable = (s: Source) => /^(perso|local)-/.test(s.cle);

export function listerSources(base: Base): SourceVue[] {
  return lireSources(base).map((s) => ({
    id: s.id, nom: s.nom, url: s.url, reseau: reseauDe(s.url), theme: s.theme, priorite: s.priorite, active: s.active === 1, etat: etatSource(s),
    dernierSucces: s.dernier_succes, dernierArticle: s.dernier_article, erreur: s.derniere_erreur, supprimable: supprimable(s),
  }));
}

export function modifierSource(base: Base, id: number, d: Record<string, unknown>): void {
  const s = lireSources(base).find((x) => x.id === id);
  if (!s) throw new Invalide('Cette source n’existe plus');
  if (d.priorite !== undefined && d.priorite !== 'haute' && d.priorite !== 'normale') throw new Invalide('Priorité incorrecte');
  if (d.active !== undefined && typeof d.active !== 'boolean') throw new Invalide('État incorrect');
  base.prepare('UPDATE sources SET nom = ?, theme = ?, priorite = ?, active = ? WHERE id = ?').run(
    d.nom === undefined ? s.nom : nomValide(d.nom),
    d.theme === undefined ? s.theme : themeValide(d.theme),
    (d.priorite as string | undefined) ?? s.priorite,
    d.active === undefined ? s.active : Number(d.active),
    id);
}

export function supprimerSource(base: Base, id: number): void {
  const s = lireSources(base).find((x) => x.id === id);
  if (!s) return;
  if (!supprimable(s)) throw new Invalide('Une source de départ se met en pause, elle ne se supprime pas');
  transaction(base, () => {
    base.prepare('DELETE FROM articles WHERE source_id = ?').run(id);
    base.prepare('DELETE FROM collectes WHERE source_id = ?').run(id);
    base.prepare('DELETE FROM sources WHERE id = ?').run(id);
    base.exec('DELETE FROM evenements WHERE id NOT IN (SELECT evenement_id FROM articles)');
  });
}
