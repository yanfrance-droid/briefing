import { parseHTML } from 'linkedom';
import type { Base } from './base.ts';
import { faitsArchives, melanger } from './briefing.ts';
import { local, unAnAvant } from './calendrier.ts';
import { HEURE } from './config.ts';
import { Regroupeur, ressemblance } from './doublons.ts';
import { lireReglages } from './reglages.ts';
import { telecharger } from './telechargement.ts';
import type { FaitPasse } from './types.ts';

const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];

export function adresseArchives(jour: string): string {
  const [annee, mois, j] = jour.split('-') as [string, string, string];
  return `https://www.franceinfo.fr/archives/${annee}/${j}-${MOIS[Number(mois) - 1]}-${annee}.html`;
}

/** Émissions, météo et jeux : ni des faits, ni des titres lisibles. */
const HORS_SUJET = /\/(replay-[^/]+|meteo|podcasts?|jeux|loto|programme-tv)\//;
const TITRE_SERVICE = /^(podcast|replay|vid[ée]os?|carte|infographies?|direct|en direct|tableau de bord|quelles? sont les pr[ée]visions|quiz|t[ée]moignages?|reportage|entretien|grand entretien)\b/i;

/** Les sujets les plus couverts ce jour-là, d'après le nombre d'articles du média. */
export function extraireFaits(html: string): FaitPasse[] {
  const { document } = parseHTML(html);
  const liens = new Map<string, string>();
  for (const a of document.querySelectorAll('.page-archives__day-links a[href]')) {
    const titre = (a.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (titre.length > 25) liens.set(new URL(a.getAttribute('href')!, 'https://www.franceinfo.fr').href, titre);
  }
  const articles = [...liens].map(([url, titre]) => ({ url, titre, chapo: '', publieLe: 0 }));
  const mesure = new Regroupeur({ prepare: () => ({ all: () => [] }) } as unknown as Base, articles);
  const groupes: { vecteur: ReturnType<Regroupeur['vecteur']>; article: (typeof articles)[number] }[][] = [];
  for (const article of articles) {
    const vecteur = mesure.vecteur(article);
    const groupe = groupes.find((g) => g.some((x) => ressemblance(x.vecteur, vecteur) >= 0.22));
    if (groupe) groupe.push({ vecteur, article });
    else groupes.push([{ vecteur, article }]);
  }
  // Un même reportage est rediffusé dans plusieurs journaux télévisés : il compte peu.
  const poids = (g: (typeof groupes)[number]) => g.reduce((s, x) => s + (HORS_SUJET.test(x.article.url) ? 0.25 : 1), 0);
  const faits = groupes.sort((a, b) => poids(b) - poids(a)).flatMap((g): FaitPasse[] => {
    const lisible = g.map((x) => x.article).find((a) => !HORS_SUJET.test(a.url) && !TITRE_SERVICE.test(a.titre));
    return lisible ? [{ titre: lisible.titre, url: lisible.url, zone: /\/monde\//.test(lisible.url) ? 'monde' : 'france' }] : [];
  });
  return melanger(faits);
}

let prochainEssai = 0;

/** Récupère une fois par jour les faits de l'année précédente. */
export async function preparerPasse(base: Base, maintenant = Date.now()): Promise<void> {
  if (!lireReglages(base).unAn || (maintenant < prochainEssai && prochainEssai - maintenant <= HEURE)) return;
  const jour = unAnAvant(local(maintenant).jour);
  if (base.prepare('SELECT 1 FROM passe WHERE jour = ?').get(jour)) return;
  prochainEssai = maintenant + HEURE;
  let faits = faitsArchives(base, jour);
  let source = 'Vos briefings';
  if (!faits.length) {
    source = 'franceinfo';
    faits = extraireFaits((await telecharger(adresseArchives(jour), { etag: null, modifieHttp: null })).xml);
  }
  if (!faits.length) throw new Error(`Aucun fait trouvé pour le ${jour}`);
  base.prepare('INSERT OR REPLACE INTO passe (jour, source, faits) VALUES (?, ?, ?)').run(jour, source, JSON.stringify(faits));
  prochainEssai = 0;
}
