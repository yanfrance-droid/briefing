import { Worker } from 'node:worker_threads';
import { adressePublique } from './adresses.ts';
import type { Base } from './base.ts';
import type { Analyse } from './extraction.ts';
import { Injoignable, Invalide } from './reglages.ts';
import { ErreurCollecte, telecharger } from './telechargement.ts';
import type { Lecture } from './types.ts';

const DELAI_ANALYSE = 10_000;

/** Analyse dans un fil séparé, arrêté s'il dure trop : l'application continue de répondre. */
export const analyserAPart = (html: string, delai = DELAI_ANALYSE): Promise<Analyse> => new Promise((ok, echec) => {
  const fil = new Worker(new URL('./fil-lecture.ts', import.meta.url), { workerData: html, resourceLimits: { maxOldGenerationSizeMb: 256 } });
  const minuterie = setTimeout(() => {
    echec(new Error('Analyse trop longue'));
    void fil.terminate();
  }, delai);
  fil.once('message', ok);
  fil.once('error', echec);
  fil.once('exit', () => {
    clearTimeout(minuterie);
    echec(new Error('Analyse interrompue'));
  });
});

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
  } catch (e) {
    if (e instanceof Injoignable || (e instanceof ErreurCollecte && !e.refus)) throw new Injoignable('Le site ne répond pas pour le moment.');
    // Un refus du site est respecté : le résumé et le lien restent disponibles.
    throw new Invalide('Ce site ne permet pas la lecture dans l’application.');
  }
  const { payant, partiel, blocs } = await analyserAPart(html).catch(() => {
    throw new Invalide('Le texte de cet article n’a pas pu être récupéré.');
  });
  if (payant) throw new Invalide('Article réservé aux abonnés du site.');
  const mots = blocs.reduce((n, b) => n + b.texte.split(' ').length, 0);
  if (mots < 60) throw new Invalide('Le texte de cet article n’a pas pu être récupéré.');
  const lecture: Lecture = { blocs, minutes: Math.max(1, Math.round(mots / 230)), partiel };
  // Mémoire courte : le texte complet n'est jamais enregistré dans la base.
  memoire.set(url, lecture);
  if (memoire.size > 50) memoire.delete(memoire.keys().next().value!);
  return lecture;
}
