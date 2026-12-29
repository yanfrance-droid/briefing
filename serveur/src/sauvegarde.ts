import { mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Base } from './base.ts';
import { local } from './calendrier.ts';
import { config, HEURE } from './config.ts';
import type { EtatDonnees } from './types.ts';

export const REGLES_SAUVEGARDE = {
  /** Avant l'heure habituelle du briefing. */
  heure: '03:30',
  gardees: 7,
  /** Au-delà, la dernière sauvegarde est signalée comme trop ancienne. */
  retard: 36 * HEURE,
  nouvelEssai: HEURE,
};

const AUTO = /^auto-\d{4}-\d\d-\d\d\.db$/;
let echec: { le: number; message: string } | null = null;

/** Vérifie qu'un fichier est une base Briefing complète et lisible ; lève une erreur sinon. */
export function verifierBase(chemin: string): void {
  const base = new DatabaseSync(chemin, { readOnly: true });
  try {
    if (base.prepare('PRAGMA quick_check').get()?.quick_check !== 'ok') throw new Error('fichier abîmé');
    const tables = base.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN ('sources', 'articles', 'evenements')").get();
    if (tables?.n !== 3) throw new Error('ce fichier n’est pas une sauvegarde de Briefing');
  } finally {
    base.close();
  }
}

/** Copie complète, sans arrêter l'application. La copie précédente du même nom n'est remplacée qu'une fois la nouvelle vérifiée. */
export function copier(base: Base, nom: string, dossier = config.sauvegardes): void {
  mkdirSync(dossier, { recursive: true });
  const provisoire = join(dossier, 'en-cours.tmp');
  rmSync(provisoire, { force: true });
  try {
    base.prepare('VACUUM INTO ?').run(provisoire);
    verifierBase(provisoire);
    renameSync(provisoire, join(dossier, nom));
  } finally {
    rmSync(provisoire, { force: true });
  }
}

const automatiques = (dossier: string) => {
  try {
    return readdirSync(dossier).filter((f) => AUTO.test(f)).sort().reverse();
  } catch {
    return [];
  }
};

/** Une sauvegarde par jour : celle du même jour est remplacée. */
export function sauvegarder(base: Base, maintenant = Date.now(), dossier = config.sauvegardes): void {
  try {
    copier(base, `auto-${local(maintenant).jour}.db`, dossier);
    for (const ancienne of automatiques(dossier).slice(REGLES_SAUVEGARDE.gardees)) rmSync(join(dossier, ancienne), { force: true });
    echec = null;
  } catch (e) {
    echec = { le: maintenant, message: (e as Error).message };
    throw e;
  }
}

/** Appelée régulièrement : une machine éteinte la nuit est sauvegardée à son réveil. */
export function sauvegarderSiBesoin(base: Base, maintenant = Date.now(), dossier = config.sauvegardes): boolean {
  const { jour, heure } = local(maintenant);
  if (heure < REGLES_SAUVEGARDE.heure || automatiques(dossier).includes(`auto-${jour}.db`)) return false;
  if (echec && maintenant - echec.le < REGLES_SAUVEGARDE.nouvelEssai) return false;
  sauvegarder(base, maintenant, dossier);
  return true;
}

export function etatDonnees(maintenant = Date.now(), dossier = config.sauvegardes): EtatDonnees {
  const copies = automatiques(dossier).map((f) => statSync(join(dossier, f)));
  const derniere = copies.length ? Math.max(...copies.map((c) => c.mtimeMs)) : null;
  return {
    derniere, nombre: copies.length, taille: copies[0]?.size ?? 0,
    probleme: echec ? 'echec' : derniere !== null && maintenant - derniere > REGLES_SAUVEGARDE.retard ? 'retard' : null,
  };
}
