// Remplacement du fichier de la base par une sauvegarde, application arrêtée. Une coupure à n'importe quel moment doit laisser retrouver la bonne base.
import fs from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { verifierBase } from './sauvegarde.ts';

const FICHIERS = ['', '-wal', '-shm'];

function lieux(base: string) {
  const attente = join(dirname(base), 'avant-restauration');
  return {
    /** Base remplacée, gardée jusqu'au redémarrage réussi. */
    attente,
    principal: join(attente, basename(base)),
    /** Présent du premier déplacement à la mise en place de la nouvelle base : tant qu'il est là, l'ancienne fait foi. */
    repere: join(attente, 'en-cours'),
    nouvelle: `${base}.nouvelle`,
  };
}
const effacer = (fichier: string) => FICHIERS.forEach((f) => fs.rmSync(fichier + f, { force: true }));

/** Remet la base d'avant le remplacement. Peut être coupé puis relancé. */
export function revenir(base: string): void {
  const { attente, principal, repere } = lieux(base);
  if (!fs.existsSync(attente)) return;
  fs.writeFileSync(repere, '');
  // Sans fichier principal dans l'attente, la base d'origine n'a pas bougé, ou est déjà revenue : ne rien effacer.
  if (fs.existsSync(principal)) effacer(base);
  // Le fichier principal d'abord : il indique, en cas de coupure, que le reste ne doit plus être effacé.
  for (const f of FICHIERS) if (fs.existsSync(principal + f)) fs.renameSync(principal + f, base + f);
  fs.rmSync(attente, { recursive: true });
}

/** Après une coupure : remet la base d'origine si le remplacement n'était pas terminé. Renvoie vrai dans ce cas. */
export function reprendre(base: string): boolean {
  const { attente, repere, principal, nouvelle } = lieux(base);
  effacer(nouvelle);
  const interrompu = fs.existsSync(repere) || (fs.existsSync(principal) && !fs.existsSync(base));
  if (interrompu && fs.existsSync(attente)) revenir(base);
  return interrompu;
}

/** Restauration réussie : la base remplacée n'est plus utile. */
export const terminer = (base: string): void => fs.rmSync(lieux(base).attente, { recursive: true, force: true });

/** La base remplacée était illisible : elle est mise de côté, sans pouvoir être reprise par erreur. */
export function garder(base: string): void {
  const illisible = join(dirname(base), 'base-illisible');
  fs.rmSync(illisible, { recursive: true, force: true });
  fs.renameSync(lieux(base).attente, illisible);
}

/** Renvoie ce que contient la nouvelle base. */
export function remplacer(base: string, source: string): string {
  const { attente, principal, repere, nouvelle } = lieux(base);
  reprendre(base);
  // Reste d'une restauration terminée : la base en place est la bonne.
  terminer(base);
  try {
    fs.copyFileSync(source, nouvelle);
    const contenu = verifierBase(nouvelle);
    const f = fs.openSync(nouvelle, 'r+');
    try {
      fs.fsyncSync(f);
    } finally {
      fs.closeSync(f);
    }
    fs.mkdirSync(attente);
    fs.writeFileSync(repere, '');
    // Le fichier principal en dernier : tant qu'il est en place, rien n'est perdu.
    for (const x of FICHIERS.toReversed()) if (fs.existsSync(base + x)) fs.renameSync(base + x, principal + x);
    fs.renameSync(nouvelle, base);
    fs.rmSync(repere);
    return contenu;
  } catch (e) {
    effacer(nouvelle);
    revenir(base);
    throw e;
  }
}
