export type * from '../../serveur/src/types.ts';

/** Attente maximale en secondes : une réponse ordinaire arrive en moins de 2 s, une grosse sauvegarde peut durer. */
const ATTENTES: [RegExp, number][] = [[/^(sauvegarde|import)/, 600], [/^sources/, 90], [/^lecture/, 45], [/./, 15]];

/** Coupure du réseau, du serveur ou d'un site : réessayer peut suffire. */
export class Passagere extends Error {}

export async function api<T>(methode: string, chemin: string, corps?: unknown): Promise<T> {
  const signal = AbortSignal.timeout(ATTENTES.find(([motif]) => motif.test(chemin))![1] * 1000);
  // Les deux pannes gardent le même début : la restauration s'en sert pour dire que son résultat est inconnu.
  const panne = () => new Passagere(signal.aborted ? 'Serveur injoignable : il ne répond pas. Réessayer dans un instant.'
    : 'Serveur injoignable. Hors de la maison, vérifier que Tailscale est actif.');
  let r: Response;
  try {
    r = await fetch(`/api/${chemin}`, methode === 'GET' ? { signal } : {
      signal, method: methode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps ?? {}),
    });
  } catch {
    throw panne();
  }
  const contenu = await r.json().catch(() => {
    // La réponse a commencé puis s'est interrompue : ce n'est pas une réponse vide.
    if (r.ok) throw panne();
    return null;
  });
  if (!r.ok) throw new (r.status === 503 ? Passagere : Error)(contenu?.erreur ?? 'Le serveur a rencontré un problème');
  return contenu as T;
}

export const lire = <T>(chemin: string) => api<T>('GET', chemin);

export const THEMES: Record<string, string> = {
  france: 'France', politique: 'Politique', justice: 'Justice et faits divers', monde: 'Monde', local: 'Local',
  economie: 'Économie', finance: 'Argent et Bourse', crypto: 'Crypto', tech: 'Tech', sante: 'Santé',
  'materiel-medical': 'Matériel médical', sciences: 'Sciences', environnement: 'Environnement', sport: 'Sport', culture: 'Culture',
};

export function quand(ms: number): string {
  const minutes = Math.round((Date.now() - ms) / 60_000);
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  if (minutes < 12 * 60) return `il y a ${Math.round(minutes / 60)} h`;
  const date = new Date(ms);
  const heure = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const jours = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 86_400_000);
  if (jours === 0) return `aujourd’hui ${heure}`;
  if (jours === 1) return `hier ${heure}`;
  return `${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} ${heure}`;
}
