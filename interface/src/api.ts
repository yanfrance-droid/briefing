export type * from '../../serveur/src/types.ts';

export async function api<T>(methode: string, chemin: string, corps?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/${chemin}`, methode === 'GET' ? {} : {
      method: methode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps ?? {}),
    });
  } catch {
    throw new Error('Serveur injoignable. Hors de la maison, vérifier que Tailscale est actif.');
  }
  const contenu = await r.json().catch(() => null);
  if (!r.ok) throw new Error(contenu?.erreur ?? 'Le serveur a rencontré un problème');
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
