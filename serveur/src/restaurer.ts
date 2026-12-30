// Utilisé par restore.sh, application arrêtée.
// Usage : node serveur/src/restaurer.ts verifier|remplacer <fichier> ; copier <fichier> ; reprendre ; revenir ; terminer ; garder
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.ts';
import { garder, remplacer, reprendre, revenir, terminer } from './remplacement.ts';
import { copier, verifierBase } from './sauvegarde.ts';

const [action, nom = ''] = process.argv.slice(2);
const { base } = config;

function fichier(): string {
  if (!/^[\w-]+\.db$/.test(nom)) throw new Error('nom de sauvegarde incorrect');
  return join(config.sauvegardes, nom);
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
  remplacer: () => console.log(`Restauré et contrôlé : ${remplacer(base, fichier())}`),
  /** Après une coupure : la bonne base en place, et aucun reste. */
  reprendre: () => {
    if (reprendre(base)) console.log('La base d’avant la restauration interrompue a été remise.');
    terminer(base);
  },
  revenir: () => revenir(base),
  garder: () => garder(base),
  terminer: () => terminer(base),
};

try {
  if (!ACTIONS[action ?? '']) throw new Error('action inconnue');
  ACTIONS[action!]!();
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
