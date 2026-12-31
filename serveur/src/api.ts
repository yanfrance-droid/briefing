import { createReadStream, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pipeline } from 'node:stream/promises';
import { creerTest, lireAlertes, masquer } from './alertes.ts';
import type { Base } from './base.ts';
import { lireBriefing } from './briefing.ts';
import { local } from './calendrier.ts';
import { config, HEURE, JOUR } from './config.ts';
import { apercu, exporter, importer, lireFichier } from './echange.ts';
import { ajouterFavori, chercher, compterFavoris, detail, donnerAvis, lister, listerFavoris, marquerLus, rechercher, retirerFavori, type Filtres } from './evenements.ts';
import { disquePlein, journalTexte, lireJournal, noter, raison, signaler } from './journal.ts';
import { lireArticle } from './lecture.ts';
import { chercherCommunes } from './lieux.ts';
import { changerListe, Injoignable, Invalide, lireReglages, modifierReglages } from './reglages.ts';
import { chemin, copier, etatDonnees, restaurer, sauvegarder, supprimer, verifier } from './sauvegarde.ts';
import { ajouterLocale, creerSource, essayerFlux, listerLocales, listerSources, modifierSource, supprimerSource } from './sources.ts';
import { lireProblemes } from './surveillance.ts';
import { THEMES } from './themes.ts';
import type { Nombres } from './types.ts';

type Corps = Record<string, unknown>;
/** Au-delà, la liste demanderait trop longtemps et bloquerait le reste. Une heure de plus pour l'heure d'hiver. */
const PLAGE_MAX = 31 * JOUR + HEURE;
interface Appel { base: Base; id: number; nom: string; corps: Corps; params: URLSearchParams; reponse: ServerResponse }

function lireFiltres(p: URLSearchParams): Filtres {
  const tri = p.get('tri') ?? 'importance';
  const theme = p.get('theme');
  const debut = Number(p.get('debut') ?? 0);
  const fin = Number(p.get('fin') ?? Number.MAX_SAFE_INTEGER);
  if (tri !== 'importance' && tri !== 'date' && tri !== 'interets') throw new Invalide('Tri inconnu');
  if (theme && !THEMES.includes(theme)) throw new Invalide('Thème inconnu');
  if (!Number.isSafeInteger(debut) || !Number.isSafeInteger(fin)) throw new Invalide('Dates incorrectes');
  if (p.has('debut') && Math.min(fin, Date.now()) - debut > PLAGE_MAX) throw new Invalide('Période trop longue : 31 jours au plus');
  const niveau = p.get('niveau') ?? 'tout';
  if (niveau !== 'essentiel' && niveau !== 'tout' && niveau !== 'pubs') throw new Invalide('Liste inconnue');
  const vue = p.get('vue') ?? 'fil';
  if (vue !== 'fil' && vue !== 'lus') throw new Invalide('Liste inconnue');
  return { vue, tri, theme, debut, fin, niveau, vu: lireHeure(p, 'vu'), texte: lireTexte(p) };
}

function lireHeure(p: URLSearchParams, nom: string): number | undefined {
  if (!p.has(nom)) return undefined;
  const heure = Number(p.get(nom));
  if (!Number.isSafeInteger(heure)) throw new Invalide('Dates incorrectes');
  return heure;
}

function lireTexte(p: URLSearchParams): string | undefined {
  const texte = p.get('texte')?.trim() || undefined;
  if (texte && (texte.length > 100 || (texte.match(/[\p{L}\p{N}]+/gu) ?? []).length > 12)) throw new Invalide('Recherche trop longue');
  return texte;
}

function lireIds(v: unknown): number[] {
  if (!Array.isArray(v) || !v.every((i) => Number.isSafeInteger(i))) throw new Invalide('Liste incorrecte');
  return v as number[];
}

const fait = { ok: true };

const ROUTES: [string, RegExp, (a: Appel) => unknown][] = [
  ['GET', /^\/api\/version$/, () => ({ version: config.version })],
  ['GET', /^\/api\/alertes$/, ({ base }) => lireAlertes(base)],
  ['POST', /^\/api\/alertes\/masquer$/, ({ base, corps }) => {
    masquer(base, corps.cle);
    return lireAlertes(base);
  }],
  ['POST', /^\/api\/alertes\/test$/, ({ base }) => {
    creerTest(base);
    return lireAlertes(base);
  }],
  ['GET', /^\/api\/briefing$/, ({ base, params }) => {
    const jour = params.get('jour');
    if (jour && !/^\d{4}-\d\d-\d\d$/.test(jour)) throw new Invalide('Date incorrecte');
    return { briefing: lireBriefing(base, jour) };
  }],
  ['POST', /^\/api\/lecture$/, ({ base, corps }) => lireArticle(base, corps.url)],
  ['GET', /^\/api\/evenements$/, ({ base, params }) => {
    const depuis = Number(params.get('depuis') ?? 0);
    if (!Number.isSafeInteger(depuis) || depuis < 0) throw new Invalide('Page incorrecte');
    if (params.get('vue') !== 'recherche') return lister(base, lireFiltres(params), depuis, 30, lireHeure(params, 'nouveauxDepuis'));
    const texte = lireTexte(params);
    if (!texte) throw new Invalide('Indiquer un mot à chercher');
    return rechercher(base, texte, depuis, 30);
  }],
  ['GET', /^\/api\/nombres$/, ({ base, params }): Nombres => ({
    briefing: lireBriefing(base, null)?.sujets.filter((e) => !e.lu && e.id !== null).length ?? 0,
    ...(params.size && { fil: chercher(base, lireFiltres(params)).length }),
    favoris: compterFavoris(base),
  })],
  ['GET', /^\/api\/evenements\/(\d+)$/, ({ base, id }) => detail(base, id)],
  ['PUT', /^\/api\/evenements\/(\d+)\/favori$/, ({ base, id }) => ({ favori: ajouterFavori(base, id) })],
  ['PUT', /^\/api\/evenements\/(\d+)\/avis$/, ({ base, id, corps }) => {
    if (corps.valeur !== -1 && corps.valeur !== 0 && corps.valeur !== 1) throw new Invalide('Avis incorrect');
    donnerAvis(base, id, corps.valeur);
    return fait;
  }],
  ['POST', /^\/api\/lus$/, ({ base, corps }) => {
    marquerLus(base, lireIds(corps.ids), corps.lu === true);
    return fait;
  }],
  // Marque tout ce qui correspond aux filtres, même au-delà des sujets affichés.
  ['POST', /^\/api\/lus\/tout$/, ({ base, params }) => {
    const filtres = lireFiltres(params);
    const ids = chercher(base, { ...filtres, vue: 'fil' }).map((e) => e.id!);
    // Lus à l'heure de l'affichage : un média arrivé ensuite compte comme nouveau.
    marquerLus(base, ids, true, Math.min(filtres.vu ?? Infinity, Date.now()));
    return { ids };
  }],
  ['GET', /^\/api\/favoris$/, ({ base }) => listerFavoris(base)],
  ['PATCH', /^\/api\/favoris\/(\d+)$/, ({ base, id, corps }) => {
    retirerFavori(base, id, corps.retire === true);
    return fait;
  }],
  ['GET', /^\/api\/reglages$/, ({ base }) => lireReglages(base)],
  ['PATCH', /^\/api\/reglages$/, ({ base, corps }) => modifierReglages(base, corps)],
  ['POST', /^\/api\/reglages\/liste$/, ({ base, corps }) => changerListe(base, corps)],
  ['GET', /^\/api\/communes$/, ({ params }) => {
    const q = (params.get('q') ?? '').trim();
    return q.length < 2 || q.length > 60 ? [] : chercherCommunes(q);
  }],
  ['GET', /^\/api\/sources$/, ({ base }) => listerSources(base)],
  ['POST', /^\/api\/sources$/, async ({ base, corps }) => {
    await creerSource(base, corps);
    return listerSources(base);
  }],
  ['POST', /^\/api\/sources\/essai$/, ({ corps }) => essayerFlux(corps.url)],
  ['PATCH', /^\/api\/sources\/(\d+)$/, ({ base, id, corps }) => {
    modifierSource(base, id, corps);
    return listerSources(base);
  }],
  ['DELETE', /^\/api\/sources\/(\d+)$/, ({ base, id }) => {
    supprimerSource(base, id);
    return listerSources(base);
  }],
  ['GET', /^\/api\/sources-locales$/, ({ base }) => listerLocales(base)],
  ['POST', /^\/api\/sources-locales$/, async ({ base, corps }) => {
    await ajouterLocale(base, corps.cle);
    return listerLocales(base);
  }],
  ['GET', /^\/api\/donnees$/, ({ base }) => etatDonnees(base)],
  ['POST', /^\/api\/sauvegarde$/, ({ base }) => {
    const detail = sauvegarder(base);
    return { detail, etat: etatDonnees(base) };
  }],
  ['GET', /^\/api\/sauvegardes\/([\w-]+\.db)$/, async ({ nom, reponse }) => {
    const fichier = chemin(nom);
    reponse.writeHead(200, {
      'Content-Type': 'application/octet-stream', 'Content-Length': statSync(fichier).size,
      'Content-Disposition': `attachment; filename="${nom}"`, 'Cache-Control': 'no-store',
    });
    // Un téléchargement interrompu par l'utilisateur n'est pas une panne.
    await pipeline(createReadStream(fichier), reponse).catch(() => reponse.destroy());
  }],
  ['DELETE', /^\/api\/sauvegardes\/([\w-]+\.db)$/, ({ base, nom }) => {
    supprimer(nom);
    return etatDonnees(base);
  }],
  ['POST', /^\/api\/sauvegardes\/([\w-]+\.db)\/restaurer$/, ({ base, nom }) => {
    const detail = restaurer(base, nom);
    return { detail, etat: etatDonnees(base), reglages: lireReglages(base) };
  }],
  ['POST', /^\/api\/sauvegardes\/([\w-]+\.db)\/verifier$/, ({ base, nom }) => {
    const controle = verifier(nom);
    return { controle, etat: etatDonnees(base) };
  }],
  ['GET', /^\/api\/problemes$/, ({ base }) => lireProblemes(base)],
  ['GET', /^\/api\/journal\/lignes$/, () => lireJournal()],
  ['GET', /^\/api\/journal$/, ({ reponse }) => {
    reponse.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="briefing-journal-${local(Date.now()).jour}.txt"`,
    }).end(`\uFEFF${journalTexte()}`);
  }],
  ['GET', /^\/api\/export$/, ({ base, reponse }) => {
    reponse.setHeader('Content-Disposition', `attachment; filename="briefing-export-${local(Date.now()).jour}.json"`);
    const fichier = exporter(base);
    try {
      lireFichier(fichier);
    } catch (e) {
      // Le fichier est donné quand même : il contient tout, mais il faut le savoir avant d'en avoir besoin.
      noter('export', false, `Ce fichier serait refusé à l’import : ${raison(e)}`);
    }
    return fichier;
  }],
  ['POST', /^\/api\/import\/essai$/, ({ base, corps }) => apercu(base, corps)],
  ['POST', /^\/api\/import$/, async ({ base, corps }) => {
    try {
      const a = apercu(base, corps);
      copier(base, 'avant-import.db');
      const { ecartees } = await importer(base, corps);
      const detail = `Réglages remplacés ; ajouts : ${a.sources - ecartees.length} source(s), ${a.favoris} favori(s), ${a.avis} avis${
        ecartees.length ? ` ; sources écartées, site sans réponse : ${ecartees.join(', ')}` : ''}`;
      noter('import', true, detail);
      return { detail, reglages: lireReglages(base), etat: etatDonnees(base) };
    } catch (e) {
      noter('import', false, raison(e));
      throw e instanceof Invalide ? e : new Invalide(`${raison(e).replace(/^./, (c) => c.toUpperCase())}.`);
    }
  }],
];

async function lireCorps(requete: IncomingMessage, max: number): Promise<Corps> {
  // Un site malveillant ne peut pas envoyer ce type de contenu sans l'accord du serveur, qui ne le donne jamais.
  if (!/^application\/json\b/.test(requete.headers['content-type'] ?? '')) throw new Invalide('Format non accepté');
  let texte = '';
  try {
    for await (const m of requete.setEncoding('utf8')) {
      texte += m;
      if (texte.length > max) throw new Invalide('Demande trop volumineuse');
    }
  } catch (e) {
    // Réseau coupé pendant l'envoi : ce n'est pas une erreur du serveur.
    throw e instanceof Invalide ? e : new Invalide('Demande interrompue');
  }
  try {
    const corps = JSON.parse(texte || '{}');
    if (corps && typeof corps === 'object' && !Array.isArray(corps)) return corps;
  } catch { /* signalé ci-dessous */ }
  throw new Invalide('Format non accepté');
}

/** Sans les identifiants, pour que la même erreur soit reconnue. */
const methodeEtChemin = (r: IncomingMessage, url: URL) => `${r.method} ${url.pathname.replace(/\/\d+/g, '/…')}`;

export async function repondreApi(base: Base, requete: IncomingMessage, reponse: ServerResponse, url: URL): Promise<void> {
  const envoyer = (code: number, contenu: unknown) => {
    reponse.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      .end(JSON.stringify(contenu));
  };
  // Un import contient tous les favoris ; annuler « Tout lu » renvoie le numéro de chaque sujet.
  const max = url.pathname.startsWith('/api/import') ? 50_000_000 : url.pathname === '/api/lus' ? 5_000_000 : 200_000;
  try {
    for (const [methode, motif, action] of ROUTES) {
      const trouve = motif.exec(url.pathname);
      if (!trouve || methode !== requete.method) continue;
      const corps = methode === 'GET' ? {} : await lireCorps(requete, max);
      const resultat = await action({ base, id: Number(trouve[1]), nom: trouve[1] ?? '', corps, params: url.searchParams, reponse });
      if (reponse.headersSent) return;
      return resultat === null ? envoyer(404, { erreur: 'Ce sujet n’existe plus' }) : envoyer(200, resultat);
    }
    envoyer(404, { erreur: 'Adresse inconnue' });
  } catch (e) {
    if (e instanceof Injoignable) return envoyer(503, { erreur: e.message });
    if (e instanceof Invalide) return envoyer(400, { erreur: e.message });
    signaler(`Demande ${methodeEtChemin(requete, url)}`, e);
    envoyer(500, { erreur: disquePlein(e) ? 'Le disque de la machine est plein : rien n’a été enregistré.' : 'Le serveur a rencontré un problème' });
  }
}
