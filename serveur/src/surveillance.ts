import { statfsSync } from 'node:fs';
import { dirname } from 'node:path';
import { pannesOfficielles } from './alertes.ts';
import { generation, lireSources, type Base } from './base.ts';
import { config, HEURE, JOUR, MINUTE } from './config.ts';
import { etatSource } from './etat.ts';
import { lireJournal, noter, raisonReseau } from './journal.ts';
import { lireReglages } from './reglages.ts';
import { etatDonnees } from './sauvegarde.ts';
import type { ActionJournal, Probleme } from './types.ts';

/** Quatre essais manqués : un raté isolé n'est pas une panne. */
const SANS_REPONSE = 40 * MINUTE;
const DISQUE_BAS = 1e9;
/** Marge avant d'annoncer le retour à la normale, pour ne pas osciller autour du seuil. */
const DISQUE_SUFFISANT = 1.3e9;
/** Au-delà, une seule ligne : c'est la connexion, pas chaque source. */
const PANNES_GROUPEES = 4;
const demarrage = Date.now();

interface Panne { cle: string; action: ActionJournal; nom: string; detail: string; depuis: number | null }

export interface Contexte { maintenant: number; demarrage: number; dossier: string; libre: () => number }

/** Place libre, sur le plus rempli des deux disques. */
function espaceLibre(): number {
  return Math.min(...[config.sauvegardes, dirname(config.base)].map((d) => {
    try {
      const { bavail, bsize } = statfsSync(d);
      return bavail * bsize;
    } catch {
      return Infinity;
    }
  }));
}
const contexte = (c: Partial<Contexte>): Contexte =>
  ({ maintenant: Date.now(), demarrage, dossier: config.sauvegardes, libre: espaceLibre, ...c });

/** Pannes en cours, connues par leur clé. */
let connues: Map<string, Panne> | null = null;
let version = generation.numero;
/** Pour les tests : comme au démarrage. */
export const oublier = (): void => { connues = null; };

export function duree(ms: number): string {
  if (ms < HEURE) return `${Math.max(1, Math.round(ms / MINUTE))} min`;
  if (ms < 2 * JOUR) return `${Math.round(ms / HEURE)} h`;
  return `${Math.round(ms / JOUR)} jours`;
}

function chercherPannes(base: Base, c: Contexte): Panne[] {
  const pannes: Panne[] = lireSources(base).filter((s) => etatSource(s, c.maintenant) === 'panne').map((s) => ({
    cle: `source:${s.id}`, action: 'source', nom: s.nom, detail: raisonReseau(s.derniere_erreur ?? ''), depuis: s.dernier_succes }));

  const { lieux, alerteMeteo, alerteCrues } = lireReglages(base);
  const service = (cle: 'meteo' | 'crues', nom: string) => {
    const le = base.prepare('SELECT le FROM alertes WHERE source = ?').get(cle)?.le;
    // Après un arrêt, laisser le temps d'un premier essai.
    if (c.maintenant - Math.max(Number(le ?? 0), c.demarrage) < SANS_REPONSE) return;
    pannes.push({ cle, action: cle, nom, detail: raisonReseau(pannesOfficielles.get(cle) ?? ''), depuis: le ? Number(le) : null });
  };
  if (lieux.length && (alerteMeteo || alerteCrues)) service('meteo', 'Vigilance météo');
  if (lieux.length && alerteCrues) service('crues', 'Vigicrues');

  const libre = c.libre();
  if (libre < (connues?.has('disque') ? DISQUE_SUFFISANT : DISQUE_BAS)) {
    pannes.push({ cle: 'disque', action: 'disque', nom: '', detail: `Il reste ${Math.round(libre / 1e6).toLocaleString('fr-FR')} Mo`, depuis: null });
  }
  return pannes;
}

const ligne = (p: Panne) => [p.nom, p.detail].filter(Boolean).join(' : ');

/** Note au journal ce qui vient de tomber en panne et ce qui remarche. */
export function surveiller(base: Base, options: Partial<Contexte> = {}): void {
  const c = contexte(options);
  const ecrire = (action: ActionJournal, ok: boolean, detail: string) => noter(action, ok, detail, c.dossier, c.maintenant);
  const pannes = new Map(chercherPannes(base, c).map((p) => [p.cle, p]));
  if (!connues || version !== generation.numero) {
    // Au démarrage ou après une restauration : seules les pannes pas encore au journal sont nouvelles.
    const dernieres = lireJournal(c.dossier);
    connues = new Map([...pannes].filter(([, p]) => {
      const derniere = dernieres.find((l) => l.code === p.action && (l.detail.startsWith(p.nom) || l.detail.split(', ').includes(p.nom)));
      return derniere && !derniere.ok;
    }));
    version = generation.numero;
  }
  const avant = connues;
  // Retenu tout de suite : une erreur ci-dessous ne doit pas faire répéter les mêmes lignes.
  connues = pannes;

  const nouvelles = [...pannes.values()].filter((p) => !avant.has(p.cle));
  const suivies = new Map(lireSources(base).map((s) => [`source:${s.id}`, s]));
  // Une source supprimée ou mise en pause n'est pas rétablie pour autant.
  const finies = [...avant.values()].filter((p) => !pannes.has(p.cle) && (p.action !== 'source' || suivies.get(p.cle)?.active));
  const repartir = (liste: Panne[], ok: boolean, une: (p: Panne) => string, groupe: (n: number) => string) => {
    const sources = liste.filter((p) => p.action === 'source');
    const groupees = sources.length > PANNES_GROUPEES;
    if (groupees) ecrire('source', ok, `${groupe(sources.length)}${sources.map((p) => p.nom).join(', ')}`);
    for (const p of liste) if (!groupees || p.action !== 'source') ecrire(p.action, ok, une(p));
  };
  repartir(nouvelles, false, ligne, (n) => `${n} à la fois, connexion Internet sans doute coupée, `);
  repartir(finies, true, (p) => [p.nom, p.depuis && `après ${duree(c.maintenant - p.depuis)} sans réponse`].filter(Boolean).join(', '), (n) => `${n} à la fois, `);
}

/** Problèmes en cours, pour l'état général. */
export function lireProblemes(base: Base, options: Partial<Contexte> = {}): Probleme[] {
  const c = contexte(options);
  const pannes = chercherPannes(base, c);
  const sources = pannes.filter((p) => p.action === 'source');
  const depuis = (p: Panne) => (p.depuis ? `Sans réponse depuis ${duree(c.maintenant - p.depuis)}` : '');
  const problemes: Probleme[] = sources.length > PANNES_GROUPEES
    ? [{ titre: `${sources.length} sources en panne`, detail: sources.map((p) => p.nom).join(', ') }]
    : sources.map((p) => ({ titre: `Source en panne : ${p.nom}`, detail: [depuis(p), p.detail].filter(Boolean).join(' : ') }));
  for (const p of pannes) {
    if (p.action === 'disque') problemes.push({ titre: 'Disque presque plein', detail: p.detail });
    else if (p.action !== 'source') problemes.push({ titre: `${p.nom} injoignable`, detail: [depuis(p), p.detail].filter(Boolean).join(' : ') });
  }
  const { probleme } = etatDonnees(base, c.maintenant, c.dossier);
  if (probleme) {
    problemes.push({ titre: probleme === 'echec' ? 'Sauvegarde automatique en échec' : 'Sauvegarde automatique en retard',
      detail: 'Voir Paramètres → Sauvegarde' });
  }
  return problemes;
}

/** Au démarrage : un arrêt sans trace veut dire coupure ou plantage. */
export function noterDemarrage(dossier = config.sauvegardes, maintenant = Date.now()): void {
  const dernier = lireJournal(dossier).find((l) => l.code === 'demarrage' || l.code === 'arret');
  if (dernier?.code === 'demarrage') noter('arret', false, 'Coupure de courant, arrêt forcé ou plantage', dossier, maintenant);
  noter('demarrage', true, `Version ${config.version}`, dossier, maintenant);
}
