import { copyFileSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { generation, ouvrirBase, transaction, type Base } from './base.ts';
import { local } from './calendrier.ts';
import { config, HEURE, JOUR } from './config.ts';
import { Invalide, lireReglages } from './reglages.ts';
import type { EtatDonnees, Origine, Reglages, SauvegardeVue } from './types.ts';

const NOUVEL_ESSAI = HEURE;
const RESTAURATIONS_GARDEES = 2;
/** L'heure manque dans les noms de la version 0.6.0. */
const AUTO = /^auto-(\d{4}-\d\d-\d\d)(?:-(\d\d)(\d\d))?\.db$/;
const NOM = /^[\w-]+\.db$/;
const ORIGINES: [string, Origine][] = [['auto-', 'auto'], ['manuelle-', 'manuelle'], ['briefing-', 'mise-a-jour'],
  ['avant-import', 'import'], ['avant-restauration-', 'restauration']];
/** Moment du dernier échec, tant qu'aucune sauvegarde n'a réussi depuis. */
let echec: number | null = null;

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

export function lister(dossier = config.sauvegardes): SauvegardeVue[] {
  let noms: string[];
  try {
    noms = readdirSync(dossier).filter((f) => NOM.test(f));
  } catch {
    return [];
  }
  return noms.map((nom) => {
    const { mtimeMs, size } = statSync(join(dossier, nom));
    return { nom, origine: ORIGINES.find(([debut]) => nom.startsWith(debut))?.[1] ?? 'autre', le: Math.round(mtimeMs), taille: size };
  }).sort((a, b) => b.le - a.le);
}

/** Chemin d'une sauvegarde présente dans la liste ; aucun autre fichier n'est accessible. */
export function chemin(nom: string, dossier = config.sauvegardes): string {
  if (!lister(dossier).some((s) => s.nom === nom)) throw new Invalide('Cette sauvegarde n’existe plus');
  return join(dossier, nom);
}

const horodatage = (ms: number) => {
  const { jour, heure } = local(ms);
  return `${jour.replaceAll('-', '')}-${heure.replace(':', '')}${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
};

/** Gardée jusqu'à ce que l'utilisateur la supprime. */
export const sauvegarder = (base: Base, maintenant = Date.now(), dossier = config.sauvegardes): void =>
  copier(base, `manuelle-${horodatage(maintenant)}.db`, dossier);

export const supprimer = (nom: string, dossier = config.sauvegardes): void => rmSync(chemin(nom, dossier));

/** Sauvegardes automatiques, de la plus récente à la plus ancienne, avec leur moment « AAAA-MM-JJ HH:MM ». */
const automatiques = (dossier: string) => lister(dossier).flatMap(({ nom }) => {
  const m = AUTO.exec(nom);
  return m ? [{ nom, moment: `${m[1]} ${m[2] ?? '00'}:${m[3] ?? '00'}` }] : [];
}).sort((a, b) => (a.moment < b.moment ? 1 : -1));

/** Dernier moment prévu, déjà passé : « AAAA-MM-JJ HH:MM ». */
export function dernierPrevu(r: Reglages, maintenant: number): string {
  const actuel = local(maintenant);
  const jour = new Date(`${actuel.jour}T12:00Z`);
  const reculer = () => jour.setUTCDate(jour.getUTCDate() - 1);
  if (actuel.heure < r.sauvegardeHeure) reculer();
  while (r.sauvegardeFrequence === 'semaine' && jour.getUTCDay() !== r.sauvegardeJour) reculer();
  return `${jour.toISOString().slice(0, 10)} ${r.sauvegardeHeure}`;
}

/** Appelée chaque minute. Une sauvegarde manquée, machine éteinte, est faite au réveil. */
export function sauvegarderSiBesoin(base: Base, maintenant = Date.now(), dossier = config.sauvegardes): boolean {
  const reglages = lireReglages(base);
  if (!reglages.sauvegardeAuto) {
    echec = null;
    return false;
  }
  const derniere = automatiques(dossier)[0];
  if (derniere && derniere.moment >= dernierPrevu(reglages, maintenant)) return false;
  if (echec && maintenant - echec < NOUVEL_ESSAI) return false;
  try {
    const { jour, heure } = local(maintenant);
    copier(base, `auto-${jour}-${heure.replace(':', '')}.db`, dossier);
    for (const { nom } of automatiques(dossier).slice(reglages.sauvegardesGardees)) rmSync(join(dossier, nom), { force: true });
    echec = null;
    return true;
  } catch (e) {
    echec = maintenant;
    throw e;
  }
}

/** Remplace tout le contenu par celui d'une sauvegarde, sans arrêter l'application. L'état actuel est copié avant. */
export function restaurer(base: Base, nom: string, maintenant = Date.now(), dossier = config.sauvegardes): void {
  const source = chemin(nom, dossier);
  const travail = join(dossier, 'restauration.tmp');
  const nettoyer = () => ['', '-wal', '-shm'].forEach((f) => rmSync(travail + f, { force: true }));
  nettoyer();
  try {
    // Travail sur un double : la sauvegarde reste intacte, et une ancienne est mise au format actuel.
    copyFileSync(source, travail);
    verifierBase(travail);
    ouvrirBase(travail).close();
    copier(base, `avant-restauration-${horodatage(maintenant)}.db`, dossier);
    base.prepare('ATTACH ? AS copie').run(travail);
    // Sans effet dans une transaction, donc réglé avant : les tables sont vidées une à une.
    base.exec('PRAGMA foreign_keys = OFF');
    try {
      transaction(base, () => {
        const tables = base.prepare("SELECT name FROM main.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((t) => String(t.name));
        for (const table of tables) {
          const colonnes = base.prepare('SELECT name FROM pragma_table_info(?)').all(table).map((c) => `"${c.name}"`).join(', ');
          base.exec(`DELETE FROM main."${table}"; INSERT INTO main."${table}" (${colonnes}) SELECT ${colonnes} FROM copie."${table}"`);
        }
      });
      generation.numero++;
    } finally {
      base.exec('PRAGMA foreign_keys = ON; DETACH copie');
    }
  } finally {
    nettoyer();
  }
  for (const s of lister(dossier).filter((x) => x.origine === 'restauration').slice(RESTAURATIONS_GARDEES)) rmSync(join(dossier, s.nom), { force: true });
}

export function etatDonnees(base: Base, maintenant = Date.now(), dossier = config.sauvegardes): EtatDonnees {
  const { sauvegardeAuto, sauvegardeFrequence } = lireReglages(base);
  const sauvegardes = lister(dossier);
  const derniere = sauvegardes.find((s) => s.origine === 'auto');
  // Un jour de marge : l'heure ou le jour ont pu être changés.
  const limite = (sauvegardeFrequence === 'semaine' ? 8 : 2) * JOUR;
  return {
    dossier: config.sauvegardesMachine, sauvegardes,
    probleme: echec ? 'echec' : sauvegardeAuto && derniere && maintenant - derniere.le > limite ? 'retard' : null,
  };
}
