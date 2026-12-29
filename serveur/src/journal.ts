import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './config.ts';
import type { ActionJournal, LigneJournal } from './types.ts';

/** À côté des sauvegardes et non dans la base : une restauration ne l'efface pas. Les scripts y écrivent aussi. */
export const FICHIER_JOURNAL = 'journal.log';
const LIGNES_MAX = 1000;

const TITRES: Record<ActionJournal, string> = {
  'sauvegarde-auto': 'Sauvegarde automatique', 'sauvegarde-manuelle': 'Sauvegarde manuelle', 'sauvegarde-mise-a-jour': 'Sauvegarde avant mise à jour',
  restauration: 'Restauration', verification: 'Vérification', import: 'Import', suppression: 'Suppression', 'mise-a-jour': 'Mise à jour',
};

/** Une ligne : date, action, « ok » ou « echec », détail, séparés par des tabulations. */
export function noter(action: ActionJournal, ok: boolean, detail: string, dossier = config.sauvegardes, maintenant = Date.now()): void {
  const ligne = [new Date(maintenant).toISOString(), action, ok ? 'ok' : 'echec', detail.replace(/\s+/g, ' ')].join('\t');
  (ok ? console.log : console.error)(`${TITRES[action]} : ${ok ? 'réussite' : 'échec'}. ${detail}`);
  try {
    mkdirSync(dossier, { recursive: true });
    const fichier = join(dossier, FICHIER_JOURNAL);
    appendFileSync(fichier, `${ligne}\n`);
    const lignes = readFileSync(fichier, 'utf8').split('\n');
    if (lignes.length > LIGNES_MAX * 1.2) writeFileSync(fichier, lignes.slice(-LIGNES_MAX).join('\n'));
  } catch (e) {
    // Le journal ne doit jamais faire échouer l'opération qu'il décrit.
    console.error('Journal :', (e as Error).message);
  }
}

/** De la plus récente à la plus ancienne. */
export function lireJournal(dossier = config.sauvegardes): LigneJournal[] {
  let texte: string;
  try {
    texte = readFileSync(join(dossier, FICHIER_JOURNAL), 'utf8');
  } catch {
    return [];
  }
  return texte.split('\n').flatMap((l) => {
    const [date = '', action = '', resultat = '', detail = ''] = l.split('\t');
    const le = Date.parse(date);
    return Number.isNaN(le) || !resultat ? [] : [{ le, action: TITRES[action as ActionJournal] ?? action, ok: resultat === 'ok', detail }];
  }).reverse();
}

export const journalTexte = (dossier = config.sauvegardes): string => lireJournal(dossier).map((l) => [
  new Date(l.le).toLocaleString('fr-FR', { timeZone: config.fuseau }), l.ok ? 'RÉUSSITE' : 'ÉCHEC', l.action, l.detail].join(' | ')).join('\r\n');

/** Message compréhensible à partir d'une erreur technique. */
export function raison(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/ENOSPC|disk is full/i.test(m)) return 'le disque de la machine est plein';
  if (/EACCES|EPERM|EROFS|ENOTDIR|EEXIST|unable to open|readonly/i.test(m)) return 'le dossier des sauvegardes est inaccessible';
  if (/not a database|malformed|fichier abîmé/i.test(m)) return 'le fichier est abîmé';
  if (/ENOENT/.test(m)) return 'le fichier est introuvable';
  return m;
}
