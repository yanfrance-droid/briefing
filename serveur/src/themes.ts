/** Thèmes connus, dans l'ordre par défaut. */
export const THEMES = ['france', 'monde', 'local', 'economie', 'tech', 'sante', 'materiel-medical', 'sciences', 'sport', 'culture'];

const RUBRIQUES: [string, RegExp][] = [
  ['sport', /^(sports?|football|foot|rugby|tennis|cyclisme)$/],
  ['sante', /^(sante|medecine)$/],
  ['tech', /^(pixels|high-tech|internet|tech|numerique|economie-numerique)$/],
  ['sciences', /^(sciences?|espace|planete|environnement|climat|biodiversite|connaissances)$/],
  ['culture', /^(culture|cinema|musique|livres|series|arts)$/],
  ['economie', /^(economie|eco-tech|conjoncture|societes|entreprises|argent|bourse|immobilier)$/],
  ['monde', /^(international|monde|afrique|europe|ameriques?|asie-pacifique|moyen-orient|proche-orient|guerre-.*)$/],
  ['france', /^(france|politique|societe|faits-divers|police-justice|elections?-.*)$/],
];

/** Pour un média généraliste, la rubrique lue dans l'adresse est plus juste que le thème du flux. */
export function themeArticle(url: string, themeSource: string): string {
  if (themeSource !== 'france' && themeSource !== 'monde') return themeSource;
  let dossiers: string[];
  try {
    dossiers = decodeURIComponent(new URL(url).pathname).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
      .split('/').filter(Boolean).slice(0, -1).slice(0, 3);
  } catch {
    return themeSource;
  }
  // La rubrique la plus précise est la plus profonde : /societe/sante/ relève de la santé.
  for (const d of dossiers.reverse()) {
    const trouve = RUBRIQUES.find(([, motif]) => motif.test(d));
    if (trouve) return trouve[0];
  }
  return themeSource;
}
