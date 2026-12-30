import type { Base } from '../serveur/src/base.ts';

/** Jour et heure affichés sur les captures : toujours les mêmes, pour comparer d'une version à l'autre. */
export const INSTANT = Date.parse('2027-01-12T07:12:00Z');

// Tout est inventé : médias, ville, faits. Les adresses en « .example » n'existent pas et ne peuvent pas exister.
// Une seule adresse est réelle, celle de l'agence : c'est elle qui donne le repère « Officiel ». Elle n'est jamais consultée.
const MEDIAS = {
  phare: ['Le Phare du Matin', 'france', 'haute'], etoile: ['L’Étoile du Soir', 'france', 'haute'], boreale: ['Info Boréale', 'france', 'haute'],
  zephyr: ['Radio Zéphyr', 'monde', 'haute'], planisphere: ['Planisphère', 'monde', 'normale'], carnet: ['Le Carnet Éco', 'economie', 'normale'],
  octet: ['Octet et Cie', 'tech', 'normale'], cosmos: ['Cosmos Curieux', 'sciences', 'normale'], dossard: ['Le Dossard', 'sport', 'normale'],
  rideau: ['Rideau Rouge', 'culture', 'normale'], lumierois: ['Le Petit Lumiérois', 'local', 'normale'], boursicoteur: ['Le Boursicoteur', 'finance', 'normale'],
  jeton: ['Jeton Magazine', 'crypto', 'normale'], agence: ['Agence sanitaire', 'sante', 'normale'],
} as const;
type Media = keyof typeof MEDIAS;

interface Sujet { dossier: string; il_y_a: number; titre: string; chapo: string; medias: Media[]; variantes?: [titre: string, chapo: string][]; pub?: boolean; favori?: boolean; lu?: boolean }

const SUJETS: Sujet[] = [
  { dossier: 'international', il_y_a: 24, medias: ['zephyr', 'phare', 'etoile', 'boreale', 'planisphere', 'carnet'],
    titre: 'Un accord mondial protège un tiers des océans après dix ans de négociations',
    chapo: 'Cent vingt pays s’engagent à créer des zones sans pêche industrielle. Les premières seront ouvertes dès le printemps, avec un contrôle par satellite.',
    variantes: [['Océans : cent vingt pays signent un accord historique', 'Le texte entre en vigueur au printemps. Reste à financer la surveillance en haute mer.'],
      ['Protection des océans : ce que change l’accord signé cette nuit', 'Zones protégées, contrôles, aides aux pêcheurs : les réponses aux principales questions.'],
      ['Pêche industrielle : un tiers des mers bientôt protégé', 'Les armateurs demandent un délai, les associations saluent une avancée.']] },
  { dossier: 'politique', il_y_a: 47, medias: ['boreale', 'phare', 'etoile', 'carnet', 'zephyr'], favori: true,
    titre: 'Transports : le Parlement adopte le billet unique valable dans toute la France',
    chapo: 'Train, bus, tramway et vélo en libre-service seront accessibles avec une seule carte. Le texte prévoit un lancement dans six régions pilotes.',
    variantes: [['Billet unique : le texte définitivement adopté', 'Six régions l’essaieront dès l’automne.']] },
  { dossier: 'sciences', il_y_a: 65, medias: ['cosmos', 'phare', 'octet', 'boreale'],
    titre: 'Une sonde rapporte sur Terre les premiers échantillons d’une comète',
    chapo: 'La capsule s’est posée à l’heure prévue. Les chercheurs espèrent y lire l’histoire de l’eau sur notre planète.',
    variantes: [['La capsule de la comète a atterri sans dommage', 'Les premières analyses dureront trois mois.']] },
  { dossier: 'economie', il_y_a: 90, medias: ['carnet', 'etoile', 'boreale', 'phare'],
    titre: 'L’emploi industriel progresse pour le sixième trimestre de suite',
    chapo: 'Les ateliers de réparation et l’énergie tirent les embauches. Les petites entreprises restent les plus prudentes.' },
  { dossier: 'faits-divers', il_y_a: 110, medias: ['phare', 'boreale', 'etoile'],
    titre: 'Un tableau volé il y a trente ans retrouvé dans un grenier',
    chapo: 'La toile avait disparu d’un musée de province. Les enquêteurs l’ont identifiée grâce à une étiquette collée au dos.' },
  { dossier: 'tech', il_y_a: 125, medias: ['octet', 'phare', 'carnet'],
    titre: 'Une batterie sans lithium entre en production dans une usine française',
    chapo: 'Moins puissante mais plus durable, elle vise d’abord le stockage de l’électricité dans les maisons.' },
  { dossier: 'local', il_y_a: 140, medias: ['lumierois'],
    titre: 'Port-Lumière : la nouvelle passerelle du port ouvre samedi aux piétons',
    chapo: 'Elle relie la gare au marché couvert en cinq minutes. Une fête est prévue sur les quais à partir de 14 heures.' },
  { dossier: 'alertes', il_y_a: 155, medias: ['agence'],
    titre: 'Rappel d’un lot de tensiomètres : vérifier le numéro au dos de l’appareil',
    chapo: 'Un défaut d’affichage peut donner une mesure trop basse. L’échange est gratuit en pharmacie.' },
  { dossier: 'environnement', il_y_a: 170, medias: ['etoile', 'cosmos', 'planisphere'],
    titre: 'Le retour des castors réduit les inondations dans trois vallées',
    chapo: 'Leurs barrages ralentissent les crues, selon un suivi de huit ans. Plusieurs communes veulent s’en inspirer.' },
  { dossier: 'bourse', il_y_a: 185, medias: ['boursicoteur', 'carnet'],
    titre: 'Épargne : ce qui change pour les livrets au 1er février',
    chapo: 'Taux, plafonds et versements : les nouvelles règles expliquées en trois points.' },
  { dossier: 'sport', il_y_a: 200, medias: ['dossard', 'boreale', 'phare'],
    titre: 'Handball : les Bleues en finale au bout du suspense',
    chapo: 'Menées de quatre buts à la pause, elles s’imposent dans les dernières secondes.' },
  { dossier: 'culture', il_y_a: 230, medias: ['rideau', 'etoile'],
    titre: 'Le plus vieux théâtre du pays rouvre après six ans de travaux',
    chapo: 'La machinerie en bois d’origine a été restaurée. La première saison met à l’honneur de jeunes troupes.' },
  { dossier: 'crypto', il_y_a: 250, medias: ['jeton', 'carnet'],
    titre: 'Bitcoin : de nouvelles règles pour les plateformes européennes',
    chapo: 'Elles devront mieux séparer leur argent de celui de leurs clients.' },
  { dossier: 'velo', il_y_a: 35, medias: ['dossard'], titre: 'Cyclo-cross : la relève s’impose dans la boue',
    chapo: 'À dix-neuf ans, elle remporte sa première grande course.' },
  { dossier: 'conso/bons-plans', il_y_a: 80, medias: ['octet'], pub: true, titre: 'Ce casque sans fil passe sous la barre des 100 €',
    chapo: 'Une remise de 40 % pour quelques jours seulement.' },
  { dossier: 'conso/bons-plans', il_y_a: 210, medias: ['cosmos'], pub: true, titre: 'Les meilleurs radiateurs d’appoint de l’hiver',
    chapo: 'Notre sélection de six modèles, avec les liens pour les acheter.' },
  { dossier: 'sciences', il_y_a: 330, medias: ['cosmos', 'boreale'], lu: true, titre: 'Les abeilles sauraient compter jusqu’à cinq', chapo: 'Une expérience avec des fleurs dessinées le suggère.' },
];

const VILLE = { code: '99001', nom: 'Port-Lumière', codePostal: '99000', departement: 'Val-Lumière', codeDepartement: '99', codeRegion: '99' };

/** Remplit une base vide. Aucune source réelle, aucun accès à Internet. */
export function remplir(base: Base, outils: {
  modifierReglages: (b: Base, r: Record<string, unknown>) => unknown; preparer: (b: Base, le: number) => void; ajouterFavori: (b: Base, id: number) => unknown;
  marquerLus: (b: Base, ids: number[], lu: boolean) => void; jourPasse: string;
}): void {
  const sources = new Map<Media, number>();
  for (const [cle, [nom, theme, priorite]] of Object.entries(MEDIAS) as [Media, (typeof MEDIAS)[Media]][]) {
    const url = cle === 'agence' ? 'https://ansm.sante.fr/demonstration' : `https://${cle}.example/flux`;
    const { lastInsertRowid } = base.prepare(`INSERT INTO sources (cle, nom, media, url, theme, priorite, fiable, delai_muet, ajoutee_le,
      derniere_tentative, dernier_succes, dernier_article) VALUES (?,?,?,?,?,?,1,31536000000,?,?,?,?)`)
      .run(cle, nom, cle, url, theme, priorite, INSTANT, INSTANT, INSTANT - 120_000, INSTANT - 1_500_000);
    sources.set(cle, Number(lastInsertRowid));
  }
  outils.modifierReglages(base, { lieux: [VILLE], heureSemaine: '07:00' });
  const favoris: number[] = [];
  const lus: number[] = [];
  let n = 0;
  for (const s of SUJETS) {
    const quand = INSTANT - s.il_y_a * 60_000;
    const id = Number(base.prepare('INSERT INTO evenements (cree_le) VALUES (?)').run(quand).lastInsertRowid);
    for (const [i, m] of s.medias.entries()) {
      const url = `https://${m}.example/${s.dossier}/sujet-${++n}`;
      base.prepare('INSERT INTO articles (source_id, evenement_id, guid, url, titre, chapo, publie_le, collecte_le, pub) VALUES (?,?,?,?,?,?,?,?,?)')
        .run(sources.get(m)!, id, url, url, ...(s.variantes?.[i - 1] ?? [s.titre, i ? `${s.chapo} Par la rédaction de ${MEDIAS[m][0]}.` : s.chapo]), quand - i * 240_000, quand, s.pub ? 1 : null);
    }
    if (s.favori) favoris.push(id);
    if (s.lu) lus.push(id);
  }
  base.prepare('INSERT INTO passe (jour, source, faits) VALUES (?,?,?)').run(outils.jourPasse, 'Vos briefings', JSON.stringify([
    { titre: 'Un village alimenté uniquement par la marée pendant un an', url: 'https://phare.example/a', zone: 'france' },
    { titre: 'Découverte d’une cité engloutie au large d’une île grecque', url: 'https://zephyr.example/b', zone: 'monde' },
    { titre: 'Le tramway de nuit adopté par douze villes', url: 'https://etoile.example/c', zone: 'france' }]));
  for (const id of favoris) outils.ajouterFavori(base, id);
  outils.preparer(base, INSTANT - 10 * 60_000);
  outils.marquerLus(base, lus, true);
  vigilance(base, false);
}

/** Affiche ou retire une fausse vigilance orange. */
export function vigilance(base: Base, active: boolean): void {
  const garder = (source: string, contenu: unknown) => base.prepare('INSERT OR REPLACE INTO alertes (source, contenu, le) VALUES (?,?,?)').run(source, JSON.stringify(contenu), INSTANT);
  garder('crues', []);
  garder('meteo', active ? [{ departement: 'vallumiere', phenomene: 'Vent violent', crues: false, niveau: 2, debut: INSTANT - 3_600_000, fin: INSTANT + 10 * 3_600_000,
    conseil: 'Limitez vos déplacements et rangez les objets exposés au vent.' }] : []);
}
