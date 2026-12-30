import { decodeXML } from 'entities';
import { generation, type Base } from './base.ts';
import { credible, HEURE, JOUR, MARGE_HORLOGE, MINUTE } from './config.ts';
import { chercher, detail, ecarte } from './evenements.ts';
import { DEPARTEMENTS } from './lieux.ts';
import { lireReglages } from './reglages.ts';
import { telecharger } from './telechargement.ts';
import type { Alerte, Alertes, NiveauAlerte } from './types.ts';
import { conflitConnu, devenuImportant, devenuUrgent, REGLES_URGENCE } from './urgences.ts';

const METEO = 'https://feeds.meteoalarm.org/api/v1/warnings/feeds-france';
const CRUES = 'https://www.vigicrues.gouv.fr/territoire/rss';
const STATIONS = 'https://www.vigicrues.gouv.fr/services';

export const REGLES_ALERTE = {
  /** Durée d'affichage d'une grosse actualité : depuis l'annonce en orange, depuis que la gravité est connue en rouge. */
  dureeActu: 6 * HEURE,
  /** Sans nouvelles de Vigicrues depuis ce délai, ses alertes ne sont plus affichées. */
  perime: 6 * HEURE,
  /** Un service muet depuis ce délai est signalé : quatre essais manqués, un raté isolé n'est pas une panne. */
  muet: 40 * MINUTE,
  /** Une alerte masquée qui a disparu depuis ce délai est terminée : la suivante sera montrée. */
  episode: 3 * HEURE,
  /** Cours d'eau nommés dans le bandeau. */
  rivieres: 3,
};

/** Vigilance d'un phénomène, telle que reçue : toute la France est gardée, le tri par lieu se fait à la lecture. */
interface Vigilance {
  departement: string;
  /** Nom reçu, seulement si ce n'est pas un département connu. */
  zone?: string;
  phenomene: string;
  crues: boolean;
  niveau: NiveauAlerte;
  debut: number;
  fin: number;
  conseil: string;
}
interface Crue {
  code: string;
  nom: string;
  niveau: NiveauAlerte;
  departements: string[];
}

/** Numéros européens des phénomènes ; à défaut, le nom français du bulletin est repris. */
const PHENOMENES: Record<string, string> = {
  1: 'Vent violent', 2: 'Neige et verglas', 3: 'Orages', 4: 'Brouillard', 5: 'Canicule', 6: 'Grand froid',
  7: 'Vagues-submersion', 8: 'Feux de forêt', 9: 'Avalanches', 10: 'Pluie', 12: 'Crues', 13: 'Pluie-inondation',
};
const COULEURS: Record<string, NiveauAlerte> = { jaune: 1, orange: 2, rouge: 3 };

const nomSimple = (t: string) => t.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase();
const CONNUS = new Set(DEPARTEMENTS.map(nomSimple));

interface Info {
  language: string;
  event: string;
  instruction?: string;
  onset: string;
  expires: string;
  responseType?: string[];
  parameter?: { value: string; valueName: string }[];
  area?: { areaDesc?: string }[];
}
interface Bulletin {
  identifier: string;
  sent: string;
  msgType: string;
  status: string;
  references?: string;
  info?: Info[];
}

/**
 * Lit les vigilances de Météo-France relayées par MeteoAlarm.
 * `illisibles` : alertes en cours sans niveau, date ou zone compréhensible. `lisibles` : les autres bulletins.
 */
export function lireBulletins(json: string, maintenant = 0): { vigilances: Vigilance[]; lisibles: number; illisibles: number } {
  const recu = JSON.parse(json) as { warnings?: { alert: Bulletin }[] };
  if (!Array.isArray(recu.warnings)) throw new Error('Réponse de MeteoAlarm inattendue');
  const bulletins = recu.warnings.map((w) => w.alert).filter((b) => b.status === 'Actual');
  const remplaces = new Set(bulletins.flatMap((b) => (b.references ?? '').split(' ').map((r) => r.split(',')[1])));

  let lisibles = 0;
  let illisibles = 0;
  const lus = bulletins.filter((b) => !remplaces.has(b.identifier)).flatMap((b) => {
    const i = b.info?.find((x) => x.language?.startsWith('fr')) ?? b.info?.[0];
    const parametre = (nom: string) => i?.parameter?.find((p) => p.valueName === nom)?.value ?? '';
    const type = parseInt(parametre('awareness_type'), 10);
    const levee = b.msgType === 'Cancel' || i?.responseType?.includes('AllClear');
    const couleur = parseInt(parametre('awareness_level'), 10);
    const envoi = Date.parse(b.sent);
    // Sans heure de début, l'alerte vaut dès son envoi.
    const debut = Date.parse(i?.onset ?? '') || envoi;
    // Une alerte sans heure de fin reste affichée un jour, plutôt que d'être perdue.
    const fin = Date.parse(i?.expires ?? '') || debut + JOUR;
    // Une levée arrive souvent sans zone : c'est normal, et elle ne cache aucun danger.
    if (!levee && !(fin <= maintenant) && !(i?.area?.length && couleur >= 1 && envoi && debut)) illisibles++;
    else lisibles++;
    if (!i?.area || !envoi || !debut) return [];
    const niveau = levee ? 0 : Math.min(3, couleur - 1 || 0);
    const phenomene = PHENOMENES[type] ?? (i.event ?? 'Vigilance').replace(/^vigilance \S+ /i, '').replace(/^./, (c) => c.toUpperCase());
    return i.area.map(({ areaDesc = '' }) => ({
      departement: nomSimple(areaDesc), ...(CONNUS.has(nomSimple(areaDesc)) ? {} : { zone: areaDesc.slice(0, 80) }), phenomene, crues: type === 12, niveau, conseil: i.instruction ?? '', debut, fin, envoi,
    }));
  });
  // Aucune zone reconnue : le service écrit autrement ses départements, et aucune alerte n'atteindrait le bon lieu.
  const zones = lus.filter((v) => v.niveau > 0 && v.fin > maintenant);
  if (zones.length && !zones.some((v) => CONNUS.has(v.departement))) return { vigilances: [], lisibles: 0, illisibles: zones.length };

  // Un bulletin plus récent sur le même phénomène remplace les précédents, même pour lever l'alerte.
  const vigilances = [...Map.groupBy(lus, (v) => `${v.departement} ${v.phenomene}`).values()].flatMap((groupe) => {
    const dernier = Math.max(...groupe.map((v) => v.envoi));
    return groupe.filter((v) => v.niveau > 0 && v.fin > v.debut && v.envoi > dernier - 5 * MINUTE)
      .map(({ envoi: _, ...v }) => ({ ...v, niveau: v.niveau as NiveauAlerte }));
  });
  return { vigilances, lisibles, illisibles };
}

/** Enregistre ce qui est lisible et retient s'il manque quelque chose. Si rien n'est lisible, la réponse précédente est gardée. */
async function actualiserMeteo(base: Base, maintenant: number): Promise<void> {
  const { vigilances, lisibles, illisibles } = lireBulletins(await prendre(METEO), maintenant);
  garder(base, 'meteo-illisibles', illisibles, maintenant);
  if (illisibles && !lisibles) throw new Error('Bulletins de MeteoAlarm illisibles');
  garder(base, 'meteo', vigilances, maintenant);
}

const TITRE_CRUE = /<title>\s*([\s\S]+?)\s*:\s*(jaune|orange|rouge)\s*<\/title>/i;
const CODE_CRUE = /<link>[^<]*#(\w+)\s*<\/link>/;

/** Lit la liste des cours d'eau en vigilance publiée par Vigicrues. */
export function lireCrues(xml: string): Omit<Crue, 'departements'>[] {
  if (!/<rss[\s>]/.test(xml)) throw new Error('Réponse de Vigicrues inattendue');
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)];
  const crues = items.flatMap(([, item]) => {
    const titre = TITRE_CRUE.exec(item!);
    const code = CODE_CRUE.exec(item!)?.[1];
    return titre && code ? [{ code, nom: decodeXML(titre[1]!), niveau: COULEURS[titre[2]!.toLowerCase()]! }] : [];
  });
  // Des lignes présentes mais illisibles : mieux vaut signaler une panne qu'annoncer « aucune crue ».
  if (items.length && !items.some(([, i]) => /:\s*(vert|jaune|orange|rouge)\s*<\/title>|\baucun/i.test(i!))) throw new Error('Réponse de Vigicrues inattendue');
  return crues;
}

/** Lignes que `lireCrues` ne peut pas rendre : orange ou rouge sans code ou sans nom, ou niveau inconnu. Leur nom, vide s'il manque. */
function cruesIllisibles(xml: string): string[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    const titre = decodeXML((/<title>([\s\S]*?)<\/title>/i.exec(item!)?.[1] ?? '').replace(/<!\[CDATA\[|\]\]>/g, '')).trim();
    const niveau = /:\s*(vert|jaune|orange|rouge)$/i.exec(titre)?.[1]!.toLowerCase();
    const perdue = niveau ? COULEURS[niveau]! > 1 && !(TITRE_CRUE.test(item!) && CODE_CRUE.test(item!))
      : !/\baucun/i.test(titre.includes(':') ? titre : item!);
    return perdue ? [titre.replace(/\s*:[^:]*$/, '').slice(0, 80)] : [];
  });
}

const garder = (base: Base, source: string, contenu: unknown, le: number) =>
  base.prepare('INSERT OR REPLACE INTO alertes (source, contenu, le) VALUES (?, ?, ?)').run(source, JSON.stringify(contenu), le);

function lireSource<T>(base: Base, source: string): { contenu: T; le: number } | null {
  const l = base.prepare('SELECT contenu, le FROM alertes WHERE source = ?').get(source);
  return l ? { contenu: JSON.parse(String(l.contenu)) as T, le: Number(l.le) } : null;
}

const prendre = async (url: string) => (await telecharger(url, { etag: null, modifieHttp: null }, { pauses: [3000], delai: 15_000 })).xml;

/** Départements traversés par un cours d'eau, d'après la commune de ses stations de mesure. */
async function departementsDe(code: string): Promise<string[]> {
  type Reponse = { ListEntVigiCru?: { aNMoinsUn?: { CdEntVigiCruInferieur: string }[]; CdCommune?: string }[] };
  const lire = async (chemin: string) => (JSON.parse(await prendre(`${STATIONS}/${chemin}`)) as Reponse).ListEntVigiCru?.[0];
  const stations = (await lire(`TronEntVigiCru.json?CdEntVigiCru=${code}&TypEntVigiCru=8`))?.aNMoinsUn ?? [];
  const communes = await Promise.all(stations.map((s) =>
    lire(`StaEntVigiCru.json?CdEntVigiCru=${encodeURIComponent(s.CdEntVigiCruInferieur)}&TypEntVigiCru=7`)));
  return [...new Set(communes.flatMap((c) => (/^\d[\dAB]\d{3}$/.test(c?.CdCommune ?? '') ? [c!.CdCommune!.slice(0, 2)] : [])))];
}

/** Cours d'eau restés sans département : heure du dernier essai. */
const zonesVides = new Map<string, number>();

async function actualiserCrues(base: Base, maintenant: number): Promise<void> {
  const xml = await prendre(CRUES);
  const illisibles = cruesIllisibles(xml);
  // Signalées avant la lecture, qui échoue si aucune ligne n'est lisible ; effacées seulement si elle réussit.
  if (illisibles.length) garder(base, 'crues-illisibles', illisibles, maintenant);
  const crues = lireCrues(xml);
  if (!illisibles.length) garder(base, 'crues-illisibles', [], maintenant);
  const zones = lireSource<Record<string, string[]>>(base, 'zones-crues')?.contenu ?? {};
  // Les zones ne changent pas : quelques nouveaux cours d'eau à chaque passage, les plus graves d'abord.
  // Une réponse vide n'est pas retenue : elle est redemandée une heure plus tard.
  const inconnus = crues.filter((c) => !zones[c.code]?.length && maintenant - credible(zonesVides.get(c.code), maintenant) >= HEURE).sort((a, b) => b.niveau - a.niveau).slice(0, 10);
  for (const c of inconnus) {
    try {
      zones[c.code] = await departementsDe(c.code);
      if (!zones[c.code]!.length) zonesVides.set(c.code, maintenant);
    } catch (e) {
      console.error(`Vigicrues, zone de ${c.nom} :`, (e as Error).message);
    }
  }
  if (inconnus.length) garder(base, 'zones-crues', zones, maintenant);
  garder(base, 'crues', crues.map((c) => ({ ...c, departements: zones[c.code] ?? [] })), maintenant);
}

/** Raison du dernier échec de chaque service, tant qu'il n'a pas répondu depuis. */
export const pannesOfficielles = new Map<'meteo' | 'crues', string>();

/** Interroge les services officiels. Rien n'est demandé tant qu'aucun lieu n'est choisi. */
export async function actualiserOfficielles(base: Base, maintenant = Date.now()): Promise<void> {
  const { lieux, alerteMeteo, alerteCrues } = lireReglages(base);
  // Les actualités masquées sont suivies même sans ville.
  if (!lieux.length) return void lireAlertes(base, maintenant);
  const essais = [
    alerteMeteo || alerteCrues ? actualiserMeteo(base, maintenant) : null,
    alerteCrues ? actualiserCrues(base, maintenant) : null,
  ];
  const services = ['meteo', 'crues'] as const;
  for (const [i, r] of (await Promise.allSettled(essais)).entries()) {
    if (r.status === 'fulfilled') pannesOfficielles.delete(services[i]!);
    else {
      const message = (r.reason as Error).message;
      pannesOfficielles.set(services[i]!, message);
      console.error('Alertes :', message);
    }
  }
  // Note que les alertes masquées durent encore, même si personne n'ouvre l'application.
  lireAlertes(base, maintenant);
}

/**
 * À appeler souvent : interroge les services toutes les 10 minutes, ou aussitôt après un changement de lieu ou de réglage, ou une restauration.
 * Jamais deux passages à la fois : le plus lent écraserait une réponse plus récente. Un changement survenu pendant un passage attend l'appel suivant.
 */
export function creerPassages(base: Base, interroger = actualiserOfficielles): (maintenant?: number) => Promise<void> {
  let dernier = { choix: '', le: 0 };
  let enCours = false;
  return async (maintenant = Date.now()) => {
    if (enCours) return;
    const r = lireReglages(base);
    const choix = JSON.stringify([r.lieux, r.alerteMeteo, r.alerteCrues, generation.numero]);
    if (choix === dernier.choix && maintenant - credible(dernier.le, maintenant) < 10 * MINUTE) return;
    dernier = { choix, le: maintenant };
    enCours = true;
    try {
      await interroger(base, maintenant);
    } finally {
      enCours = false;
    }
  };
}

/** Ni terminée, ni annoncée par une horloge en avance : elle resterait affichée des jours, et cacherait une vraie alerte sur le même sujet. */
const enCoursA = (a: Alerte, maintenant: number, retenue = 0): boolean =>
  a.fin! + retenue > maintenant && a.fin! <= maintenant + REGLES_ALERTE.dureeActu + MARGE_HORLOGE;

/** Cherche les grosses actualités après chaque collecte. */
export function chercherUrgences(base: Base, maintenant = Date.now()): void {
  const reglages = lireReglages(base);
  const { alerteActu, alerteImportante, motsUrgents } = reglages;
  // Une alerte rouge terminée est retenue encore un temps, sans être affichée : le même sujet ne la rallume pas.
  const avant = lireSource<Alerte[]>(base, 'actu')?.contenu
    .filter((a) => enCoursA(a, maintenant, a.niveau === 3 ? REGLES_URGENCE.fraicheur : 0)) ?? [];
  if (!alerteActu && !alerteImportante) return garderSiChange(base, []);
  // Par adresse d'article et non par nom : une source ajoutée peut porter le nom d'un média fiable.
  const fiable = base.prepare('SELECT 1 FROM articles a JOIN sources s ON s.id = a.source_id WHERE a.url = ? AND s.fiable = 1');
  const recents = chercher(base, { vue: 'fil', tri: 'date', theme: null, toutThemes: true, avecLus: true, debut: maintenant - REGLES_URGENCE.fraicheur, fin: maintenant + HEURE }, maintenant)
    .filter((e) => e.medias.length >= REGLES_URGENCE.medias);
  const nouvelles = recents.flatMap((e): Alerte[] => {
    const deja = avant.find((a) => a.evenement === e.id);
    if (deja?.niveau === 3) return [];
    const articles = detail(base, e.id!)!.articles.filter((a) => fiable.get(a.url));
    const connu = () => conflitConnu(base, articles.map((a) => a.titre), Math.min(...articles.map((a) => a.publieLe)));
    const urgent = devenuUrgent(articles, motsUrgents, e.theme, connu);
    // Un sujet lu, un thème masqué ou un mot exclu retire les actualités importantes, jamais une info urgente.
    const passer = deja || e.lu || ecarte(e, reglages);
    const important = urgent || passer ? null : devenuImportant(articles, e.theme);
    if (urgent?.niveau === 2 && passer) return [];
    const debut = urgent?.debut ?? important;
    if (debut === null) return [];
    // Un bilan peut s'alourdir bien après les premiers articles : le rouge compte ses heures à partir de maintenant.
    const grave = urgent?.niveau === 3 && maintenant < urgent.annonce + REGLES_URGENCE.fraicheur;
    if (!grave && debut + REGLES_ALERTE.dureeActu <= maintenant) return [];
    return [{
      cle: `actu:${e.id}`, type: 'actu', niveau: urgent?.niveau ?? 2, titre: e.titre, lieu: '', detail: `${e.medias.length} médias en parlent`,
      conseil: '', url: null, evenement: e.id, debut, fin: (grave ? maintenant : debut) + REGLES_ALERTE.dureeActu,
    }];
  });
  // Un sujet important devenu grave remplace sa première annonce.
  garderSiChange(base, [...nouvelles, ...avant.filter((a) => !nouvelles.some((n) => n.cle === a.cle))]);

  function garderSiChange(b: Base, alertes: Alerte[]): void {
    if (alertes.length || lireSource(b, 'actu')) garder(b, 'actu', alertes, maintenant);
  }
}

/** Fausse alerte de dix minutes, pour vérifier l'affichage. */
export function creerTest(base: Base, maintenant = Date.now()): void {
  const test: Alerte = {
    cle: `test:${maintenant}`, type: 'test', niveau: 3, titre: 'TEST : ceci n’est pas une vraie alerte', lieu: '',
    detail: 'Le bandeau fonctionne. Il disparaît seul dans 10 minutes.', conseil: '', url: null, evenement: null,
    debut: maintenant, fin: maintenant + 10 * MINUTE,
  };
  garder(base, 'test', [test], maintenant);
}

/** Les plus graves d'abord ; le site officiel donne la liste complète. */
function nommer(noms: string[]): string {
  const autres = noms.length - REGLES_ALERTE.rivieres;
  return autres > 1 ? `${noms.slice(0, REGLES_ALERTE.rivieres).join(', ')} et ${autres} autres` : noms.join(', ');
}

let demarrage = Date.now();

/** Services officiels attendus mais sans réponse, avec l'heure de la dernière. */
export function servicesMuets(base: Base, maintenant = Date.now(), depart?: number): { service: 'meteo' | 'crues'; depuis: number | null }[] {
  const { lieux, alerteMeteo, alerteCrues } = lireReglages(base);
  if (!lieux.length) return [];
  // Horloge en avance, puis corrigée : le délai repart de maintenant, sans fausse panne ni attente d'une date fausse.
  if (!credible(demarrage, maintenant)) demarrage = maintenant;
  const debut = credible(depart ?? demarrage, maintenant);
  return ([['meteo', alerteMeteo || alerteCrues], ['crues', alerteCrues]] as const).flatMap(([service, attendu]) => {
    const le = base.prepare('SELECT le FROM alertes WHERE source = ?').get(service)?.le;
    // Après un arrêt ou une restauration, laisser le temps d'un premier essai.
    const muet = attendu && maintenant - Math.max(...[Number(le ?? 0), debut, generation.le].map((x) => credible(x, maintenant))) >= REGLES_ALERTE.muet;
    return muet ? [{ service, depuis: le ? Number(le) : null }] : [];
  });
}

/** Services qui ont répondu, mais dont une alerte en cours n'a pas pu être lue ou située : elle concerne peut-être l'utilisateur. */
function servicesIncertains(base: Base, meteo: Vigilance[], crues: Crue[], maintenant: number, muets: Alertes['muets']): Alertes['incertains'] {
  const { lieux, alerteMeteo, alerteCrues } = lireReglages(base);
  if (!lieux.length) return [];
  const muet = (service: 'meteo' | 'crues') => muets.some((m) => m.service === service);
  const perdues = alerteCrues ? [...crues.filter((c) => c.niveau > 1 && !c.departements.length).sort((a, b) => b.niveau - a.niveau).map((c) => c.nom),
    ...lireSource<string[]>(base, 'crues-illisibles')?.contenu ?? []] : [];
  const illisibles = (alerteMeteo || alerteCrues) && (lireSource<number>(base, 'meteo-illisibles')?.contenu ?? 0) > 0;
  const zones = meteo.filter((v) => v.niveau > 1 && v.fin > maintenant && v.zone !== undefined && (v.crues ? alerteCrues : alerteMeteo))
    .sort((a, b) => b.niveau - a.niveau).map((v) => v.zone!);
  return [
    ...((illisibles || zones.length) && !muet('meteo') ? [{ service: 'meteo' as const, cours: nommer([...new Set(zones)].filter(Boolean)) }] : []),
    ...(perdues.length && !muet('crues') ? [{ service: 'crues' as const, cours: nommer(perdues.filter(Boolean)) }] : []),
  ];
}

/** Alertes à afficher pour les lieux et les réglages actuels, les plus graves d'abord. */
export function lireAlertes(base: Base, maintenant = Date.now()): Alertes {
  const { lieux, alerteMeteo, alerteCrues, alerteActu, alerteImportante } = lireReglages(base);
  const meteo = lireSource<Vigilance[]>(base, 'meteo');
  const crues = lireSource<Crue[]>(base, 'crues');
  const departements = [...new Map(lieux.map((l) => [l.codeDepartement, l.departement]))];
  const alertes: Alerte[] = [];

  for (const [code, nom] of departements) {
    const ici = (meteo?.contenu ?? []).filter((v) => v.departement === nomSimple(nom) && v.fin > maintenant);
    const rivieres = alerteCrues && crues && maintenant - credible(crues.le, maintenant) < REGLES_ALERTE.perime
      ? crues.contenu.filter((c) => c.departements.includes(code)).sort((a, b) => b.niveau - a.niveau) : [];
    for (const [phenomene, groupe] of Map.groupBy(ici.filter((v) => (v.crues ? alerteCrues : alerteMeteo)), (v) => v.phenomene)) {
      const niveau = Math.max(...groupe.map((v) => v.niveau)) as NiveauAlerte;
      const pires = groupe.filter((v) => v.niveau === niveau);
      if (groupe[0]!.crues && rivieres.length) continue;
      alertes.push({
        cle: `${groupe[0]!.crues ? 'crues' : 'meteo'}:${code}:${phenomene}`, type: groupe[0]!.crues ? 'crues' : 'meteo', niveau, titre: phenomene, lieu: nom,
        detail: '', conseil: pires[0]!.conseil, url: groupe[0]!.crues ? 'https://www.vigicrues.gouv.fr/' : 'https://vigilance.meteofrance.fr/fr',
        evenement: null, debut: Math.min(...pires.map((v) => v.debut)), fin: Math.max(...pires.map((v) => v.fin)),
      });
    }
    if (rivieres.length) {
      const officielle = ici.filter((v) => v.crues);
      // Vigicrues ne donne pas de durée : celle du bulletin de Météo-France est reprise.
      const heures = officielle.length ? { debut: Math.min(...officielle.map((v) => v.debut)), fin: Math.max(...officielle.map((v) => v.fin)) }
        : { debut: null, fin: null };
      alertes.push({
        cle: `crues:${code}:Crues`, type: 'crues', titre: 'Crues', lieu: nom,
        niveau: Math.max(rivieres[0]!.niveau, ...officielle.map((v) => v.niveau)) as NiveauAlerte,
        detail: `Cours d’eau : ${nommer(rivieres.map((c) => c.nom))}`, conseil: officielle[0]?.conseil ?? '',
        url: 'https://www.vigicrues.gouv.fr/', evenement: null, ...heures,
      });
    }
  }
  const temporaires = (source: string) => (lireSource<Alerte[]>(base, source)?.contenu ?? []).filter((a) => enCoursA(a, maintenant));
  alertes.push(...temporaires('actu').filter((a) => (a.niveau === 3 ? alerteActu : alerteImportante)).map((a) => (
    base.prepare('SELECT 1 FROM articles WHERE evenement_id = ?').get(a.evenement) ? a : { ...a, evenement: null })));
  alertes.push(...temporaires('test'));

  // Une alerte masquée ne l'est que pour l'épisode en cours.
  base.prepare('DELETE FROM alertes_masquees WHERE vue_le < ? OR vue_le > ?').run(maintenant - REGLES_ALERTE.episode, maintenant + MARGE_HORLOGE);
  const masquees = new Map(base.prepare('SELECT cle, niveau FROM alertes_masquees').all().map((l) => [String(l.cle), Number(l.niveau)]));
  // Le niveau masqué suit celui de l'alerte : redescendue en jaune puis revenue en orange, elle est de nouveau montrée.
  const vue = base.prepare('UPDATE alertes_masquees SET vue_le = ?, niveau = min(niveau, ?) WHERE cle = ?');
  for (const a of alertes) if (masquees.has(a.cle)) vue.run(maintenant, a.niveau, a.cle);
  const muets = servicesMuets(base, maintenant);
  return {
    alertes: alertes.filter((a) => a.niveau > (masquees.get(a.cle) ?? 0)).sort((a, b) => b.niveau - a.niveau),
    muets,
    incertains: servicesIncertains(base, meteo?.contenu ?? [], crues && maintenant - credible(crues.le, maintenant) < REGLES_ALERTE.perime ? crues.contenu : [], maintenant, muets),
    verifieLe: lieux.length ? { meteo: meteo?.le ?? null, crues: crues?.le ?? null } : null,
  };
}

/** L'alerte masquée revient si elle s'aggrave, ou pour un nouvel épisode. */
export function masquer(base: Base, cle: unknown, maintenant = Date.now()): void {
  const alerte = lireAlertes(base, maintenant).alertes.find((a) => a.cle === cle);
  if (!alerte) return;
  base.prepare('INSERT OR REPLACE INTO alertes_masquees (cle, niveau, vue_le) VALUES (?, ?, ?)').run(alerte.cle, alerte.niveau, maintenant);
}
