import type { SourceDepart } from './sources-depart.ts';
import { JOUR } from './config.ts';
import type { Lieu } from './types.ts';

/** Recherche dans l'annuaire officiel des communes (geo.api.gouv.fr). */
export async function chercherCommunes(texte: string): Promise<Lieu[]> {
  const url = new URL('https://geo.api.gouv.fr/communes');
  url.searchParams.set(/^\d{5}$/.test(texte) ? 'codePostal' : 'nom', texte);
  url.searchParams.set('fields', 'nom,code,codesPostaux,departement,region');
  url.searchParams.set('boost', 'population');
  url.searchParams.set('limit', '8');
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Annuaire des communes : réponse HTTP ${r.status}`);
  const communes = await r.json() as {
    nom: string; code: string; codesPostaux?: string[];
    departement?: { code: string; nom: string }; region?: { code: string };
  }[];
  return communes.filter((c) => c.departement).map((c) => ({
    code: c.code,
    nom: c.nom,
    codePostal: c.codesPostaux?.includes(texte) ? texte : c.codesPostaux?.[0] ?? '',
    departement: c.departement!.nom,
    codeDepartement: c.departement!.code,
    codeRegion: c.region?.code ?? '',
  }));
}

/** Noms des départements, et de l'Andorre que Météo-France surveille aussi : servent à reconnaître les zones d'un bulletin. */
export const DEPARTEMENTS = `Ain|Aisne|Allier|Alpes-de-Haute-Provence|Hautes-Alpes|Alpes-Maritimes|Ardèche|Ardennes|Ariège|Aube|Aude|Aveyron|Bouches-du-Rhône|Calvados|Cantal|Charente
|Charente-Maritime|Cher|Corrèze|Corse-du-Sud|Haute-Corse|Côte-d'Or|Côtes-d'Armor|Creuse|Dordogne|Doubs|Drôme|Eure|Eure-et-Loir|Finistère|Gard|Haute-Garonne|Gers|Gironde|Hérault
|Ille-et-Vilaine|Indre|Indre-et-Loire|Isère|Jura|Landes|Loir-et-Cher|Loire|Haute-Loire|Loire-Atlantique|Loiret|Lot|Lot-et-Garonne|Lozère|Maine-et-Loire|Manche|Marne|Haute-Marne
|Mayenne|Meurthe-et-Moselle|Meuse|Morbihan|Moselle|Nièvre|Nord|Oise|Orne|Pas-de-Calais|Puy-de-Dôme|Pyrénées-Atlantiques|Hautes-Pyrénées|Pyrénées-Orientales|Bas-Rhin|Haut-Rhin
|Rhône|Haute-Saône|Saône-et-Loire|Sarthe|Savoie|Haute-Savoie|Paris|Seine-Maritime|Seine-et-Marne|Yvelines|Deux-Sèvres|Somme|Tarn|Tarn-et-Garonne|Var|Vaucluse|Vendée|Vienne
|Haute-Vienne|Vosges|Yonne|Territoire de Belfort|Essonne|Hauts-de-Seine|Seine-Saint-Denis|Val-de-Marne|Val-d'Oise|Andorre`.replaceAll('\n', '').split('|');

/** Régions INSEE → édition de France 3. */
const FRANCE3: Record<string, [string, string]> = {
  11: ['paris-ile-de-france', 'Paris Île-de-France'], 24: ['centre-val-de-loire', 'Centre-Val de Loire'],
  27: ['bourgogne-franche-comte', 'Bourgogne-Franche-Comté'], 28: ['normandie', 'Normandie'],
  32: ['hauts-de-france', 'Hauts-de-France'], 44: ['grand-est', 'Grand Est'], 52: ['pays-de-la-loire', 'Pays de la Loire'],
  53: ['bretagne', 'Bretagne'], 75: ['nouvelle-aquitaine', 'Nouvelle-Aquitaine'], 76: ['occitanie', 'Occitanie'],
  84: ['auvergne-rhone-alpes', 'Auvergne-Rhône-Alpes'], 93: ['provence-alpes-cote-d-azur', 'Provence-Alpes-Côte d’Azur'],
  94: ['corse', 'Corse'],
};

/** Stations « ici » (ex-France Bleu) et départements couverts. */
const ICI: [string, string, string][] = [
  ['alsace', 'Alsace', '67 68'], ['armorique', 'Armorique', '35 22 56'], ['auxerre', 'Auxerre', '89'], ['azur', 'Azur', '06'],
  ['belfort-montbeliard', 'Belfort-Montbéliard', '90 25 70'], ['berry', 'Berry', '18 36'], ['besancon', 'Besançon', '25 39 70'],
  ['bourgogne', 'Bourgogne', '21 71'], ['breizh-izel', 'Breizh Izel', '29 22 56'], ['champagne-ardenne', 'Champagne-Ardenne', '51 08'],
  ['cotentin', 'Cotentin', '50'], ['creuse', 'Creuse', '23'], ['drome-ardeche', 'Drôme Ardèche', '26 07'],
  ['gard-lozere', 'Gard Lozère', '30 48'], ['gascogne', 'Gascogne', '40'], ['gironde', 'Gironde', '33'], ['herault', 'Hérault', '34'],
  ['isere', 'Isère', '38'], ['la-rochelle', 'La Rochelle', '17'], ['limousin', 'Limousin', '87 19'],
  ['loire-ocean', 'Loire Océan', '44 85'], ['lorraine-nord', 'Lorraine Nord', '57 54'], ['maine', 'Maine', '72'],
  ['mayenne', 'Mayenne', '53'], ['nord', 'Nord', '59 62'], ['normandie-caen', 'Normandie (Calvados, Orne)', '14 61'],
  ['normandie-rouen', 'Normandie (Seine-Maritime, Eure)', '76 27'], ['orleans', 'Orléans', '45'], ['pays-basque', 'Pays Basque', '64'],
  ['pays-d-auvergne', 'Pays d’Auvergne', '63 03 15 43'], ['pays-de-savoie', 'Pays de Savoie', '73 74'], ['perigord', 'Périgord', '24'],
  ['picardie', 'Picardie', '80 60 02'], ['poitou', 'Poitou', '86 79'], ['provence', 'Provence', '13 83 04'], ['rcfm', 'RCFM', '2A 2B'],
  ['roussillon', 'Roussillon', '66'], ['saint-etienne-loire', 'Saint-Étienne Loire', '42'], ['sud-lorraine', 'Sud Lorraine', '54 88'],
  ['toulouse', 'Occitanie', '31 09 32 81 82'], ['touraine', 'Touraine', '37 41'], ['vaucluse', 'Vaucluse', '84'],
];

const locale = (cle: string, nom: string, url: string): SourceDepart => ({
  cle: `local-${cle}`, nom, media: cle, url, theme: 'local', priorite: 'normale', fiable: true, delaiMuet: 3 * JOUR,
});

/** Sources locales correspondant à un lieu choisi dans les paramètres. */
export function sourcesLocales(lieu: Lieu): SourceDepart[] {
  const region = FRANCE3[lieu.codeRegion];
  return [
    ...ICI.filter(([, , departements]) => departements.split(' ').includes(lieu.codeDepartement))
      .map(([cle, nom]) => locale(`ici-${cle}`, `ici ${nom}`, `https://www.ici.fr/rss/${cle}/a-la-une.xml`)),
    ...(region ? [locale(`france3-${region[0]}`, `France 3 ${region[1]}`, `https://france3-regions.franceinfo.fr/${region[0]}/rss`)] : []),
  ];
}
