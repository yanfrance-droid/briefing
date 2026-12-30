import type { Evenement, Liste } from '../../serveur/src/types.ts';

export const cle = (e: Evenement) => (e.id === null ? `f${e.favori}` : String(e.id));

/**
 * Ajoute la page suivante à la liste affichée. `depuis` : sujets affichés que le serveur compte encore, sans ceux lus ou retirés entre-temps.
 * Null si des sujets sont arrivés plus haut depuis l'affichage : ils ne sont pas dans la suite, la liste est à recharger.
 */
export function ajouterSuite(affiches: Evenement[], depuis: number, recue: Liste): Pick<Liste, 'total' | 'evenements'> | null {
  const connus = new Set(affiches.map(cle));
  const nouveaux = recue.evenements.filter((e) => !connus.has(cle(e)));
  if (!nouveaux.length && recue.total > depuis) return null;
  // L'écran retire lui-même du total les sujets traités : ils y sont donc remis.
  return { total: recue.total + affiches.length - depuis, evenements: [...affiches, ...nouveaux] };
}

/** Réponse à une actualisation demandée. `nouveaux` manque dans les listes qui ne reçoivent rien d'elles-mêmes. */
export const annoncer = (nouveaux?: number): string => (nouveaux === undefined ? 'Liste à jour'
  : nouveaux ? `${nouveaux} ${nouveaux > 1 ? 'nouveaux sujets' : 'nouveau sujet'}` : 'Rien de nouveau');

/** « 21 h 14 », ou « hier à 21 h 14 » sur un écran resté ouvert. */
export function heureActualisation(ms: number, maintenant = Date.now()): string {
  const d = new Date(ms);
  const heure = `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
  const jours = Math.round((new Date(maintenant).setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 86_400_000);
  return jours === 0 ? `à ${heure}` : jours === 1 ? `hier à ${heure}` : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} à ${heure}`;
}

/** Repère laissé dans l'historique par un sujet ou une recherche déjà fermés autrement : « retour » doit le passer. */
export const repereMort = (etat: { detail?: boolean; recherche?: boolean } | null, rechercheOuverte: boolean): boolean =>
  !!etat?.detail || (!!etat?.recherche && !rechercheOuverte);
