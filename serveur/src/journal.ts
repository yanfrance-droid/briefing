import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { config, JOUR, MINUTE } from './config.ts';
import type { ActionJournal, GenreJournal, LigneJournal } from './types.ts';

/** À côté des sauvegardes et non dans la base : une restauration ne l'efface pas. Les scripts y écrivent aussi. */
export const FICHIER_JOURNAL = 'journal.log';
const LIGNES_MAX = 1000;

const SAUVEGARDES: Partial<Record<string, string>> = {
  'sauvegarde-auto': 'Sauvegarde automatique', 'sauvegarde-manuelle': 'Sauvegarde manuelle', 'sauvegarde-mise-a-jour': 'Sauvegarde avant mise à jour',
  restauration: 'Restauration', verification: 'Vérification', import: 'Import', export: 'Export', suppression: 'Suppression',
};
/** Titre d'une réussite, puis d'un échec. */
const SYSTEME: Partial<Record<string, [string, string]>> = {
  source: ['Source rétablie', 'Source en panne'], meteo: ['Météo rétablie', 'Météo injoignable'], crues: ['Crues rétablies', 'Crues injoignables'],
  horloge: ['Horloge à l’heure', 'Horloge déréglée'],
  disque: ['Espace disque suffisant', 'Disque presque plein'], demarrage: ['Démarrage', 'Démarrage'], arret: ['Arrêt', 'Arrêt anormal'],
  erreur: ['Erreur', 'Erreur'], 'mise-a-jour': ['Mise à jour réussie', 'Échec de la mise à jour'],
  'retour-version': ['Retour à la version précédente réussi', 'Échec du retour à la version précédente'],
};
const titreDe = (code: string, ok: boolean): string =>
  SYSTEME[code]?.[ok ? 0 : 1] ?? `${SAUVEGARDES[code] ?? code} : ${ok ? 'réussite' : 'échec'}`;
const genreDe = (code: string): GenreJournal => (code === 'source' ? 'sources' : SAUVEGARDES[code] ? 'sauvegardes' : 'systeme');

/** Ligne : date, action, « ok » ou « echec », détail, puis nombre de fois et première date si elle s'est répétée. */
const ecrireLigne = (l: Pick<LigneJournal, 'le' | 'depuis' | 'fois' | 'code' | 'ok' | 'detail'>): string =>
  [new Date(l.le).toISOString(), l.code, l.ok ? 'ok' : 'echec', l.detail, ...(l.fois > 1 ? [l.fois, new Date(l.depuis).toISOString()] : [])].join('\t');

/** Même échec que la dernière fois, ou redémarrages en boucle : la ligne est comptée au lieu d'être répétée. */
function repetition(lignes: LigneJournal[], action: ActionJournal, ok: boolean, detail: string, maintenant: number): number {
  const i = lignes.findIndex((l) => l.code === action);
  const l = lignes[i];
  const delai = action === 'demarrage' ? 10 * MINUTE : ok ? 0 : JOUR;
  return l && l.ok === ok && l.detail === detail && maintenant - l.le < delai ? i : -1;
}

export function noter(action: ActionJournal, ok: boolean, texte: string, dossier = config.sauvegardes, maintenant = Date.now()): void {
  const detail = texte.replace(/\s+/g, ' ').trim().slice(0, 500);
  (ok ? console.log : console.error)(`${titreDe(action, ok)}. ${detail}`);
  try {
    mkdirSync(dossier, { recursive: true });
    const fichier = join(dossier, FICHIER_JOURNAL);
    const lignes = lireJournal(dossier);
    const i = repetition(lignes, action, ok, detail, maintenant);
    const nouvelle = { le: maintenant, depuis: maintenant, fois: 1, code: action, ok, detail };
    if (i < 0 && lignes.length < LIGNES_MAX * 1.2) return appendFileSync(fichier, `${ecrireLigne(nouvelle)}\n`);
    const [repetee] = i < 0 ? [] : lignes.splice(i, 1);
    if (repetee) Object.assign(nouvelle, { depuis: repetee.depuis, fois: repetee.fois + 1 });
    const provisoire = join(dossier, 'journal.tmp');
    writeFileSync(provisoire, [...lignes.slice(0, LIGNES_MAX - 1).reverse(), nouvelle].map((l) => `${ecrireLigne(l)}\n`).join(''));
    renameSync(provisoire, fichier);
  } catch (e) {
    // Le journal ne doit jamais faire échouer l'opération qu'il décrit.
    console.error('Journal :', (e as Error).message);
  }
}

/** Erreur interne : le détail technique va dans les logs Docker, une phrase dans le journal. */
export function signaler(contexte: string, e: unknown, dossier = config.sauvegardes): void {
  console.error(`${contexte} :`, e);
  noter('erreur', false, `${contexte} : ${raison(e)}`, dossier);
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
    const [date = '', code = '', resultat = '', detail = '', fois = '', premiere = ''] = l.split('\t');
    const le = Date.parse(date);
    if (Number.isNaN(le) || !resultat) return [];
    const ok = resultat === 'ok';
    return [{ le, depuis: Date.parse(premiere) || le, fois: Number(fois) || 1, code, genre: genreDe(code), titre: titreDe(code, ok), ok, detail }];
  }).reverse();
}

export const journalTexte = (dossier = config.sauvegardes): string => {
  const date = (ms: number) => new Date(ms).toLocaleString('fr-FR', { timeZone: config.fuseau });
  return lireJournal(dossier).map((l) => [date(l.le), l.ok ? 'OK' : 'ERREUR', l.titre, l.detail,
    ...(l.fois > 1 ? [`${l.fois} fois depuis le ${date(l.depuis)}`] : [])].join(' | ')).join('\r\n');
};

export const disquePlein = (e: unknown): boolean => /ENOSPC|disk is full/i.test(e instanceof Error ? e.message : String(e));

/** Message compréhensible à partir d'une erreur technique. */
export function raison(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (disquePlein(e)) return 'le disque de la machine est plein';
  if (/EACCES|EPERM|EROFS|ENOTDIR|EEXIST|unable to open|readonly/i.test(m)) return 'le dossier des sauvegardes est inaccessible';
  if (/not a database|image is malformed|fichier abîmé/i.test(m)) return 'le fichier est abîmé';
  if (/ENOENT/.test(m)) return 'le fichier est introuvable';
  return m;
}

/** Raison d'une panne de réseau en français simple ; le code HTTP est gardé, il aide à chercher. */
export function raisonReseau(message: string): string {
  const code = Number(/\b([45]\d\d)\b/.exec(message)?.[1]);
  if (code === 401 || code === 403) return `le site refuse l’accès (${code})`;
  if (code === 404 || code === 410) return `l’adresse n’existe plus (${code})`;
  if (code === 429) return 'le site demande de ralentir (429)';
  if (code >= 500) return `le site est en panne (${code})`;
  if (/ENOTFOUND|EAI_AGAIN/.test(message)) return 'adresse introuvable, ou connexion Internet coupée';
  if (/timeout|timed out|aborted|ETIMEDOUT/i.test(message)) return 'le site ne répond pas';
  if (/certificat|CERT_|SSL|TLS/i.test(message)) return 'le certificat de sécurité du site pose problème';
  if (/fetch failed|ECONN|ENET|EHOST|socket/i.test(message)) return 'le site est injoignable';
  return message;
}
