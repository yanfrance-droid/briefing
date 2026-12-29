import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

if (existsSync('.env')) process.loadEnvFile('.env');

const port = Number(process.env.BRIEFING_PORT ?? 8787);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`BRIEFING_PORT invalide : ${process.env.BRIEFING_PORT}`);
}

export const MINUTE = 60_000;
export const HEURE = 60 * MINUTE;
export const JOUR = 24 * HEURE;

export const config = {
  /** Seul endroit où la version est écrite : package.json. */
  version: (JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string }).version,
  port,
  hote: process.env.BRIEFING_HOTE ?? '127.0.0.1',
  base: process.env.BRIEFING_BASE ?? 'donnees/briefing.db',
  sauvegardes: process.env.BRIEFING_SAUVEGARDES ?? 'donnees/sauvegardes',
  /** Le même dossier vu de la machine, pour l'affichage : dans le conteneur, son nom est différent. */
  sauvegardesMachine: process.env.BRIEFING_SAUVEGARDES_MACHINE || resolve(process.env.BRIEFING_SAUVEGARDES ?? 'donnees/sauvegardes'),
  /** Fuseau de l'heure du briefing : le conteneur, lui, est à l'heure universelle. */
  fuseau: process.env.BRIEFING_FUSEAU ?? 'Europe/Paris',
  frequence: { haute: 5 * MINUTE, normale: 30 * MINUTE },
  /** Un article plus ancien à son arrivée est ignoré. Doit rester inférieur à la conservation. */
  ageMaxArrivee: 30 * JOUR,
  conservation: 90 * JOUR,
  conservationCollectes: 30 * JOUR,
  collectesSimultanees: 4,
};
