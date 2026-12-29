// Utilisé par restore.sh, application arrêtée : remplace la base par une sauvegarde, avec retour possible.
// Usage : node serveur/src/restaurer.ts verifier|remplacer <fichier> ; copier <fichier> ; revenir ; terminer ; garder
import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.ts';
import { copier, verifierBase } from './sauvegarde.ts';

const [action, nom = ''] = process.argv.slice(2);
const base = config.base;
const attente = join(dirname(base), 'avant-restauration');
const FICHIERS = ['', '-wal', '-shm'];

function fichier(): string {
  if (!/^[\w-]+\.db$/.test(nom)) throw new Error('nom de sauvegarde incorrect');
  return join(config.sauvegardes, nom);
}

const effacer = () => FICHIERS.forEach((f) => rmSync(base + f, { force: true }));

function revenir(): void {
  if (!existsSync(attente)) return;
  effacer();
  for (const f of FICHIERS) {
    const mis = join(attente, basename(base) + f);
    if (existsSync(mis)) renameSync(mis, base + f);
  }
  rmSync(attente, { recursive: true });
}

const ACTIONS: Record<string, () => void> = {
  verifier: () => console.log(`Contenu : ${verifierBase(fichier())}`),
  copier: () => {
    fichier();
    const actuelle = new DatabaseSync(base);
    try {
      copier(actuelle, nom);
    } finally {
      actuelle.close();
    }
  },
  remplacer: () => {
    const source = fichier();
    verifierBase(source);
    // Reste d'une restauration interrompue : la base d'origine est d'abord remise.
    revenir();
    mkdirSync(attente);
    for (const f of FICHIERS) if (existsSync(base + f)) renameSync(base + f, join(attente, basename(base) + f));
    try {
      copyFileSync(source, base);
      console.log(`Restauré et contrôlé : ${verifierBase(base)}`);
    } catch (e) {
      revenir();
      throw e;
    }
  },
  revenir,
  /** La base remplacée était illisible : elle est mise de côté, sans pouvoir être reprise par erreur. */
  garder: () => {
    const illisible = join(dirname(base), 'base-illisible');
    rmSync(illisible, { recursive: true, force: true });
    renameSync(attente, illisible);
  },
  terminer: () => rmSync(attente, { recursive: true, force: true }),
};

try {
  if (!ACTIONS[action ?? '']) throw new Error('action inconnue');
  ACTIONS[action!]!();
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
