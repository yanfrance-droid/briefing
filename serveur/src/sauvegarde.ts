import { copyFileSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { generation, ouvrirBase, transaction, type Base } from './base.ts';
import { local } from './calendrier.ts';
import { config, credible, HEURE, JOUR, MARGE_HORLOGE } from './config.ts';
import { noter, raison } from './journal.ts';
import { Invalide, lireReglages } from './reglages.ts';
import type { ActionJournal, Controle, EtatDonnees, Origine, Reglages, SauvegardeVue } from './types.ts';

const NOUVEL_ESSAI = HEURE;
const RESTAURATIONS_GARDEES = 2;
/** L'heure manque dans les noms de la version 0.6.0. */
const AUTO = /^auto-(\d{4}-\d\d-\d\d)(?:-(\d\d)(\d\d))?\.db$/;
const NOM = /^[\w-]+\.db$/;
const ORIGINES: [string, Origine][] = [['auto-', 'auto'], ['manuelle-', 'manuelle'], ['briefing-', 'mise-a-jour'],
  ['avant-import', 'import'], ['avant-restauration-', 'restauration']];
/** Moment du dernier échec, tant qu'aucune sauvegarde n'a réussi depuis. */
let echec: number | null = null;

const tables = (base: Base, schema = 'main') => base
  .prepare(`SELECT name FROM ${schema}.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`).all().map((t) => String(t.name));
const compter = (base: Base, table: string, schema = 'main') => Number(base.prepare(`SELECT count(*) AS n FROM ${schema}."${table}"`).get()!.n);

function bilan(base: Base): string {
  const presentes = tables(base);
  return (['articles', 'favoris', 'sources'] as const).map((table) => {
    const n = presentes.includes(table) ? compter(base, table) : 0;
    return `${n.toLocaleString('fr-FR')} ${n > 1 ? table : table.slice(0, -1)}`;
  }).join(', ').replace(/, ([^,]*)$/, ' et $1');
}

/** Contrôle qu'un fichier est une base Briefing complète et lisible ; lève une erreur sinon. Renvoie ce qu'il contient. */
export function verifierBase(fichier: string): string {
  const base = new DatabaseSync(fichier, { readOnly: true });
  try {
    if (base.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok') throw new Error('fichier abîmé');
    const presentes = tables(base);
    if (!['sources', 'articles', 'evenements'].every((t) => presentes.includes(t))) throw new Error('ce fichier n’est pas une sauvegarde de Briefing');
    return bilan(base);
  } finally {
    base.close();
  }
}

/** La copie doit contenir autant de lignes que l'application, dans chaque table. */
function comparer(base: Base, fichier: string): void {
  const copie = new DatabaseSync(fichier, { readOnly: true });
  try {
    const presentes = tables(copie);
    for (const table of tables(base)) {
      if (!presentes.includes(table) || compter(base, table) !== compter(copie, table)) throw new Error(`copie incomplète (${table})`);
    }
  } finally {
    copie.close();
  }
}

type Controles = Record<string, Controle & { taille: number; modifie: number }>;
const CONTROLES = 'controles.json';

function lireControles(dossier: string): Controles {
  try {
    return JSON.parse(readFileSync(join(dossier, CONTROLES), 'utf8')) as Controles;
  } catch {
    return {};
  }
}

function retenir(nom: string, controle: Controle, dossier: string): void {
  const { size, mtimeMs } = statSync(join(dossier, nom));
  const presents = new Set(readdirSync(dossier));
  const tous = Object.fromEntries(Object.entries(lireControles(dossier)).filter(([n]) => presents.has(n)));
  tous[nom] = { ...controle, taille: size, modifie: Math.round(mtimeMs) };
  writeFileSync(join(dossier, CONTROLES), JSON.stringify(tous));
}

/** Copie complète, sans arrêter l'application. La copie précédente du même nom n'est remplacée qu'une fois la nouvelle contrôlée. */
export function copier(base: Base, nom: string, dossier = config.sauvegardes): string {
  mkdirSync(dossier, { recursive: true });
  const provisoire = join(dossier, 'en-cours.tmp');
  rmSync(provisoire, { force: true });
  try {
    base.prepare('VACUUM INTO ?').run(provisoire);
    const detail = verifierBase(provisoire);
    comparer(base, provisoire);
    renameSync(provisoire, join(dossier, nom));
    retenir(nom, { le: Date.now(), ok: true, detail }, dossier);
    return detail;
  } finally {
    rmSync(provisoire, { force: true });
  }
}

/** Recontrôle une sauvegarde ; le résultat est retenu et noté au journal. */
export function verifier(nom: string, dossier = config.sauvegardes): Controle {
  const fichier = chemin(nom, dossier);
  let controle: Controle;
  try {
    controle = { le: Date.now(), ok: true, detail: verifierBase(fichier) };
  } catch (e) {
    controle = { le: Date.now(), ok: false, detail: raison(e) };
  }
  retenir(nom, controle, dossier);
  noter('verification', controle.ok, `${nom} : ${controle.detail}`, dossier);
  return controle;
}

/** Contrôle une sauvegarde qui ne l'a jamais été, par exemple celle d'une mise à jour. */
export function verifierSuivante(dossier = config.sauvegardes): void {
  const s = lister(dossier).find((x) => !x.controle);
  if (s) verifier(s.nom, dossier);
}

export function lister(dossier = config.sauvegardes): SauvegardeVue[] {
  let noms: string[];
  try {
    noms = readdirSync(dossier).filter((f) => NOM.test(f));
  } catch {
    return [];
  }
  const controles = lireControles(dossier);
  return noms.map((nom) => {
    const { mtimeMs, size } = statSync(join(dossier, nom));
    const c = controles[nom];
    // Un fichier modifié depuis son contrôle est à recontrôler.
    const controle = c && c.taille === size && c.modifie === Math.round(mtimeMs) ? { le: c.le, ok: c.ok, detail: c.detail } : null;
    return { nom, origine: ORIGINES.find(([debut]) => nom.startsWith(debut))?.[1] ?? 'autre', le: Math.round(mtimeMs), taille: size, controle };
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

/** Note la réussite ou l'échec au journal ; l'erreur transmise est compréhensible. */
export function suivre(action: ActionJournal, faire: () => string, dossier = config.sauvegardes): string {
  try {
    const detail = faire();
    noter(action, true, detail, dossier);
    return detail;
  } catch (e) {
    noter(action, false, raison(e), dossier);
    throw e instanceof Invalide ? e : new Invalide(`${raison(e).replace(/^./, (c) => c.toUpperCase())}.`);
  }
}

/** Gardée jusqu'à ce que l'utilisateur la supprime. */
export const sauvegarder = (base: Base, maintenant = Date.now(), dossier = config.sauvegardes): string =>
  suivre('sauvegarde-manuelle', () => copier(base, `manuelle-${horodatage(maintenant)}.db`, dossier), dossier);

export const supprimer = (nom: string, dossier = config.sauvegardes): string => suivre('suppression', () => {
  rmSync(chemin(nom, dossier));
  return nom;
}, dossier);

/** Sauvegardes automatiques, de la plus récente à la plus ancienne, avec leur moment « AAAA-MM-JJ HH:MM ». */
const automatiques = (dossier: string) => lister(dossier).flatMap(({ nom }) => {
  const m = AUTO.exec(nom);
  return m ? [{ nom, moment: `${m[1]} ${m[2] ?? '00'}:${m[3] ?? '00'}` }] : [];
}).sort((a, b) => (a.moment < b.moment ? 1 : -1));

/** Sans celles d'une horloge en avance : elles feraient attendre la suivante et effacer les vraies. Une heure de marge pour l'heure d'hiver. */
function automatiquesPassees(dossier: string, maintenant: number) {
  const { jour, heure } = local(maintenant + HEURE + MARGE_HORLOGE);
  return automatiques(dossier).filter((s) => s.moment <= `${jour} ${heure}`);
}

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
  const derniere = automatiquesPassees(dossier, maintenant)[0];
  if (derniere && derniere.moment >= dernierPrevu(reglages, maintenant)) return false;
  if (echec && maintenant - credible(echec, maintenant) < NOUVEL_ESSAI) return false;
  try {
    const { jour, heure } = local(maintenant);
    suivre('sauvegarde-auto', () => copier(base, `auto-${jour}-${heure.replace(':', '')}.db`, dossier), dossier);
    for (const { nom } of automatiquesPassees(dossier, maintenant).slice(reglages.sauvegardesGardees)) rmSync(join(dossier, nom), { force: true });
    echec = null;
    return true;
  } catch (e) {
    echec = maintenant;
    throw e;
  }
}

/** Remplace tout le contenu par celui d'une sauvegarde, sans arrêter l'application. L'état actuel est copié avant. */
export const restaurer = (base: Base, nom: string, maintenant = Date.now(), dossier = config.sauvegardes): string =>
  suivre('restauration', () => {
    const { le } = lister(dossier).find((s) => s.nom === nom) ?? { le: 0 };
    const detail = remplacer(base, chemin(nom, dossier), maintenant, dossier);
    return `État du ${new Date(le).toLocaleString('fr-FR', { timeZone: config.fuseau, dateStyle: 'short', timeStyle: 'short' })} remis : ${detail}`;
  }, dossier);

function remplacer(base: Base, source: string, maintenant: number, dossier: string): string {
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
        for (const table of tables(base)) {
          const colonnes = base.prepare('SELECT name FROM pragma_table_info(?)').all(table).map((c) => `"${c.name}"`).join(', ');
          base.exec(`DELETE FROM main."${table}"; INSERT INTO main."${table}" (${colonnes}) SELECT ${colonnes} FROM copie."${table}"`);
          // Contrôle avant validation : au moindre écart, la transaction est annulée et l'état d'avant reste en place.
          const ecart = base.prepare(`SELECT 1 FROM (SELECT ${colonnes} FROM copie."${table}" EXCEPT SELECT ${colonnes} FROM main."${table}") LIMIT 1`).get();
          if (ecart || compter(base, table) !== compter(base, table, 'copie')) throw new Error(`contenu différent de la sauvegarde (${table})`);
        }
        if (base.prepare('PRAGMA main.foreign_key_check').get()) throw new Error('liens incohérents dans la sauvegarde');
      });
      generation.numero++;
      generation.le = maintenant;
    } finally {
      base.exec('PRAGMA foreign_keys = ON; DETACH copie');
    }
  } finally {
    nettoyer();
  }
  for (const s of lister(dossier).filter((x) => x.origine === 'restauration' && credible(x.le, Date.now())).slice(RESTAURATIONS_GARDEES)) rmSync(join(dossier, s.nom), { force: true });
  return bilan(base);
}

export function etatDonnees(base: Base, maintenant = Date.now(), dossier = config.sauvegardes): EtatDonnees {
  const { sauvegardeAuto, sauvegardeFrequence } = lireReglages(base);
  const sauvegardes = lister(dossier);
  const derniere = sauvegardes.find((s) => s.origine === 'auto' && credible(s.le, maintenant));
  // Un jour de marge : l'heure ou le jour ont pu être changés.
  const limite = (sauvegardeFrequence === 'semaine' ? 8 : 2) * JOUR;
  return {
    dossier: config.sauvegardesMachine, sauvegardes,
    probleme: echec ? 'echec' : sauvegardeAuto && derniere && maintenant - derniere.le > limite ? 'retard' : null,
  };
}
