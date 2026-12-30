import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config, JOUR } from './config.ts';
import { sourcesDepart, type SourceDepart } from './sources-depart.ts';

export type Base = DatabaseSync;

/** Augmente à chaque restauration : une collecte commencée avant ne doit rien écrire après. */
export const generation = { numero: 0, le: 0 };

export interface Source {
  id: number;
  cle: string;
  nom: string;
  media: string;
  url: string;
  theme: string;
  priorite: 'haute' | 'normale';
  fiable: number;
  active: number;
  delai_muet: number;
  ajoutee_le: number;
  etag: string | null;
  modifie_http: string | null;
  derniere_tentative: number | null;
  dernier_succes: number | null;
  dernier_article: number | null;
  echecs: number;
  derniere_erreur: string | null;
}

// Toutes les dates sont en millisecondes UTC.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS sources (
  id INTEGER PRIMARY KEY,
  cle TEXT NOT NULL UNIQUE,
  nom TEXT NOT NULL,
  media TEXT NOT NULL,
  url TEXT NOT NULL,
  theme TEXT NOT NULL,
  priorite TEXT NOT NULL CHECK (priorite IN ('haute', 'normale')),
  fiable INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  delai_muet INTEGER NOT NULL,
  ajoutee_le INTEGER NOT NULL,
  etag TEXT,
  modifie_http TEXT,
  derniere_tentative INTEGER,
  dernier_succes INTEGER,
  dernier_article INTEGER,
  echecs INTEGER NOT NULL DEFAULT 0,
  derniere_erreur TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS evenements (
  id INTEGER PRIMARY KEY,
  cree_le INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS articles (
  id INTEGER PRIMARY KEY,
  source_id INTEGER NOT NULL REFERENCES sources(id),
  evenement_id INTEGER NOT NULL REFERENCES evenements(id),
  guid TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  titre TEXT NOT NULL,
  chapo TEXT NOT NULL,
  publie_le INTEGER NOT NULL,
  collecte_le INTEGER NOT NULL,
  modifie_le INTEGER,
  UNIQUE (source_id, guid)
) STRICT;
CREATE INDEX IF NOT EXISTS articles_publie ON articles(publie_le);
CREATE INDEX IF NOT EXISTS articles_evenement ON articles(evenement_id);
CREATE TABLE IF NOT EXISTS collectes (
  id INTEGER PRIMARY KEY,
  source_id INTEGER NOT NULL REFERENCES sources(id),
  debut INTEGER NOT NULL,
  duree INTEGER NOT NULL,
  statut TEXT NOT NULL CHECK (statut IN ('ok', 'inchange', 'erreur')),
  essais INTEGER NOT NULL,
  recus INTEGER NOT NULL DEFAULT 0,
  nouveaux INTEGER NOT NULL DEFAULT 0,
  modifies INTEGER NOT NULL DEFAULT 0,
  ignores INTEGER NOT NULL DEFAULT 0,
  erreur TEXT
) STRICT;
CREATE INDEX IF NOT EXISTS collectes_debut ON collectes(debut);
CREATE TABLE IF NOT EXISTS reglages (
  cle TEXT PRIMARY KEY,
  valeur TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS etats (
  evenement_id INTEGER PRIMARY KEY REFERENCES evenements(id) ON DELETE CASCADE,
  lu_le INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS favoris (
  id INTEGER PRIMARY KEY,
  evenement_id INTEGER UNIQUE REFERENCES evenements(id) ON DELETE SET NULL,
  ajoute_le INTEGER NOT NULL,
  retire_le INTEGER,
  copie TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS avis (
  id INTEGER PRIMARY KEY,
  evenement_id INTEGER UNIQUE REFERENCES evenements(id) ON DELETE SET NULL,
  valeur INTEGER NOT NULL CHECK (valeur IN (-1, 1)),
  le INTEGER NOT NULL,
  theme TEXT NOT NULL,
  titre TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS briefings (
  jour TEXT PRIMARY KEY,
  prepare_le INTEGER NOT NULL,
  contenu TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS alertes (
  source TEXT PRIMARY KEY,
  contenu TEXT NOT NULL,
  le INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS alertes_masquees (
  cle TEXT PRIMARY KEY,
  niveau INTEGER NOT NULL,
  vue_le INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS passe (
  jour TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  faits TEXT NOT NULL
) STRICT;
`;

export function ouvrirBase(chemin: string, depart: SourceDepart[] = sourcesDepart): Base {
  if (chemin !== ':memory:') mkdirSync(dirname(chemin), { recursive: true });
  const base = new DatabaseSync(chemin);
  base.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
  base.exec(SCHEMA);
  // Colonne ajoutée par la version 0.5.0.
  if (!base.prepare("SELECT 1 FROM pragma_table_info('articles') WHERE name = 'theme'").get()) base.exec('ALTER TABLE articles ADD COLUMN theme TEXT');
  // Colonne ajoutée par la version 0.7.0.
  if (!base.prepare("SELECT 1 FROM pragma_table_info('articles') WHERE name = 'pub'").get()) base.exec('ALTER TABLE articles ADD COLUMN pub INTEGER');
  // Une source déjà présente n'est jamais réécrite : ses réglages appartiennent à l'utilisateur.
  // Son adresse compte autant que sa clé : l'utilisateur a pu l'ajouter à la main avant qu'elle soit dans la liste.
  const adresses = new Set(lireSources(base).map((s) => s.url));
  for (const s of depart) if (!adresses.has(s.url)) ajouterSource(base, s);
  return base;
}

let dernierNumero = 0;
/**
 * Numéro d'un nouvel élément, tiré de l'heure et plus grand que tous les précédents. SQLite redonnerait celui d'un élément supprimé,
 * et une restauration ferait revenir le compte en arrière : un appareil resté ouvert agirait alors sur un autre élément.
 */
export function nouveauNumero(base: Base, table: 'sources' | 'evenements' | 'favoris'): number {
  const max = Number(base.prepare(`SELECT max(id) AS n FROM ${table}`).get()!.n ?? 0);
  dernierNumero = Math.max(max + 1, dernierNumero + 1, Date.now());
  return dernierNumero;
}

export function ajouterSource(base: Base, s: SourceDepart): void {
  base.prepare(`INSERT OR IGNORE INTO sources
    (id, cle, nom, media, url, theme, priorite, fiable, delai_muet, ajoutee_le) VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(nouveauNumero(base, 'sources'), s.cle, s.nom, s.media, s.url, s.theme, s.priorite, s.fiable ? 1 : 0, s.delaiMuet, Date.now());
}

export function transaction<T>(base: Base, action: () => T): T {
  base.exec('BEGIN IMMEDIATE');
  try {
    const resultat = action();
    base.exec('COMMIT');
    return resultat;
  } catch (e) {
    // Disque plein : SQLite a déjà annulé, et un second refus cacherait la vraie raison.
    if (base.isTransaction) base.exec('ROLLBACK');
    throw e;
  }
}

export function lireSources(base: Base): Source[] {
  return base.prepare('SELECT * FROM sources ORDER BY nom').all() as unknown as Source[];
}

export function purger(base: Base, maintenant = Date.now(), conservation = config.conservation): number {
  return transaction(base, () => {
    // Comptée depuis le dernier article portant sa propre date : une horloge en avance n'efface rien trop tôt.
    // Un article sans date, ou d'une date future, a reçu celle de sa collecte : il ne prouve rien.
    const repere = base.prepare('SELECT publie_le AS le FROM articles WHERE publie_le <= ? AND publie_le <> collecte_le ORDER BY publie_le DESC LIMIT 1').get(maintenant);
    const { changes } = base.prepare('DELETE FROM articles WHERE publie_le < ?').run(Number(repere?.le ?? maintenant) - conservation);
    base.exec('DELETE FROM evenements WHERE id NOT IN (SELECT evenement_id FROM articles)');
    base.prepare('DELETE FROM favoris WHERE retire_le < ?').run(maintenant - JOUR);
    base.prepare('DELETE FROM collectes WHERE debut < ?').run(maintenant - config.conservationCollectes);
    return Number(changes);
  });
}
