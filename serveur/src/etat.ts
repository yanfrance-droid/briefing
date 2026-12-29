import type { Source } from './base.ts';

export type Etat = 'attente' | 'pause' | 'ordre' | 'panne' | 'muette';

/** Nombre d'échecs de suite avant de signaler une panne (chaque échec compte déjà plusieurs essais). */
export const ECHECS_PANNE = 3;

export function etatSource(s: Source, maintenant = Date.now()): Etat {
  if (!s.active) return 'pause';
  if (s.echecs >= ECHECS_PANNE) return 'panne';
  if (s.dernier_succes === null) return 'attente';
  return (s.dernier_article ?? s.ajoutee_le) + s.delai_muet < maintenant ? 'muette' : 'ordre';
}
