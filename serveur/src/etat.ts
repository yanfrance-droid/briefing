import type { Source } from './base.ts';
import { MARGE_HORLOGE } from './config.ts';
import type { Etat } from './types.ts';

/** Nombre d'échecs de suite avant de signaler une panne (chaque échec compte déjà plusieurs essais). */
export const ECHECS_PANNE = 3;

export function etatSource(s: Source, maintenant = Date.now()): Etat {
  if (!s.active) return 'pause';
  if (s.echecs >= ECHECS_PANNE) return 'panne';
  if (s.dernier_succes === null) return 'attente';
  // Date future, laissée par une horloge en avance : rien à en déduire avant le prochain article.
  if (s.dernier_article !== null && s.dernier_article > maintenant + MARGE_HORLOGE) return 'ordre';
  return (s.dernier_article ?? s.ajoutee_le) + s.delai_muet < maintenant ? 'muette' : 'ordre';
}
