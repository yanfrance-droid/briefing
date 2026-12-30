import { randomUUID } from 'node:crypto';
import { ajouterSource, lireSources, nouveauNumero, transaction, type Base } from './base.ts';
import { config, JOUR } from './config.ts';
import { sourcesLocales } from './lieux.ts';
import { DEFAUTS, Invalide, lireReglages, modifierReglages, validerReglages } from './reglages.ts';
import type { SourceDepart } from './sources-depart.ts';
import { adressePublique } from './adresses.ts';
import { THEMES } from './themes.ts';
import type { ApercuImport, EvenementDetail, Priorite, Reglages } from './types.ts';

const FORMAT = 1;
/** Au-delà, un texte est raccourci : la collecte n'a pas de limite, et un seul favori ferait refuser tout le fichier. */
const TITRE_MAX = 5000;
const CHAPO_MAX = 50_000;
const ARTICLES_MAX = 500;

interface SourceExport { cle: string; nom: string; media: string; url: string; theme: string; priorite: Priorite; active: boolean; delaiMuet: number }
interface FavoriExport { ajouteLe: number; sujet: EvenementDetail }
interface AvisExport { valeur: number; le: number; theme: string; titre: string; url: string | null }
interface Contenu { exporteLe: number; reglages: Partial<Reglages>; sources: SourceExport[]; favoris: FavoriExport[]; avis: AvisExport[] }

/** Tout ce que l'utilisateur a choisi ; ni les articles, ni les déjà lus. */
export function exporter(base: Base, maintenant = Date.now()) {
  return {
    application: 'briefing', format: FORMAT, version: config.version, exporteLe: maintenant,
    reglages: lireReglages(base),
    sources: lireSources(base).map((s): SourceExport => ({
      cle: s.cle, nom: s.nom, media: s.media, url: s.url, theme: s.theme, priorite: s.priorite, active: s.active === 1, delaiMuet: s.delai_muet,
    })),
    favoris: base.prepare('SELECT ajoute_le, copie FROM favoris WHERE retire_le IS NULL ORDER BY ajoute_le').all()
      .map((f): FavoriExport => ({ ajouteLe: Number(f.ajoute_le), sujet: JSON.parse(String(f.copie)) })),
    avis: base.prepare(`SELECT valeur, le, theme, titre,
      (SELECT url FROM articles a WHERE a.evenement_id = avis.evenement_id LIMIT 1) AS url FROM avis ORDER BY le`).all() as unknown as AvisExport[],
  };
}

// Le fichier vient de l'extérieur : chaque champ est vérifié, et seuls les champs connus sont repris.
const abime = () => new Invalide('Ce fichier est abîmé ou incomplet. Rien n’a été modifié.');
type Objet = Record<string, unknown>;
const objet = (v: unknown): Objet => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw abime();
  return v as Objet;
};
const liste = (v: unknown, max: number): Objet[] => {
  if (!Array.isArray(v) || v.length > max) throw abime();
  return v.map(objet);
};
const texte = (v: unknown, max = TITRE_MAX): string => {
  if (typeof v !== 'string') throw abime();
  return v.slice(0, max);
};
const nombre = (v: unknown): number => {
  if (!Number.isSafeInteger(v) || (v as number) < 0) throw abime();
  return v as number;
};
const adresse = (v: unknown): string => {
  // Jamais raccourcie : une adresse coupée ne mène nulle part.
  if (typeof v !== 'string' || !/^https?:\/\//i.test(v) || !URL.canParse(v)) throw abime();
  return v;
};
const theme = (v: unknown): string => {
  if (!THEMES.includes(v as string)) throw abime();
  return v as string;
};

function lireSujet(v: unknown): EvenementDetail {
  const s = objet(v);
  if (!Array.isArray(s.articles)) throw abime();
  // Du plus récent au plus ancien : les premiers suffisent.
  const articles = s.articles.slice(0, ARTICLES_MAX).map(objet).map((a) => ({
    source: texte(a.source), reseau: a.reseau === 'Bluesky' || a.reseau === 'Mastodon' ? a.reseau : null, media: texte(a.media),
    titre: texte(a.titre), chapo: texte(a.chapo, CHAPO_MAX), url: adresse(a.url), publieLe: nombre(a.publieLe),
  }));
  if (!articles.length || !Array.isArray(s.medias)) throw abime();
  return {
    id: null, titre: texte(s.titre), chapo: texte(s.chapo, CHAPO_MAX), theme: theme(s.theme), date: nombre(s.date),
    medias: s.medias.map((m) => texte(m)), nbArticles: nombre(s.nbArticles),
    lu: false, misAJour: false, favori: null, avis: 0, motFavori: null, officiel: s.officiel === true, essentiel: true, pub: null, articles,
  };
}

export function lireFichier(f: Objet): Contenu {
  if (f.application !== 'briefing') throw new Invalide('Ce fichier n’est pas un export de Briefing.');
  if (f.format !== FORMAT) throw new Invalide('Ce fichier vient d’une version plus récente. Mettez d’abord Briefing à jour.');
  // Un réglage disparu depuis l'export est ignoré.
  return {
    exporteLe: nombre(f.exporteLe),
    reglages: validerReglages(Object.fromEntries(Object.entries(objet(f.reglages)).filter(([cle]) => Object.hasOwn(DEFAUTS, cle)))),
    sources: liste(f.sources, 500).map((s) => ({
      cle: texte(s.cle, 100), nom: texte(s.nom, 60).trim() || texte(s.media, 60), media: texte(s.media, 200), url: adresse(s.url), theme: theme(s.theme),
      priorite: s.priorite === 'haute' ? 'haute' : 'normale', active: s.active !== false,
      delaiMuet: Math.min(Math.max(nombre(s.delaiMuet), JOUR), 90 * JOUR),
    })),
    favoris: liste(f.favoris, 20_000).map((x) => ({ ajouteLe: nombre(x.ajouteLe), sujet: lireSujet(x.sujet) })),
    avis: liste(f.avis, 50_000).map((a) => {
      if (a.valeur !== 1 && a.valeur !== -1) throw abime();
      return { valeur: a.valeur, le: nombre(a.le), theme: theme(a.theme), titre: texte(a.titre), url: a.url === null ? null : adresse(a.url) };
    }),
  };
}

/** Sépare ce qui est nouveau de ce qui est déjà présent. */
function comparer(base: Base, c: Contenu) {
  const sources = lireSources(base);
  const favoris = base.prepare('SELECT id, retire_le, copie FROM favoris').all().map((l) => ({
    id: Number(l.id), retire: l.retire_le !== null,
    urls: new Set((JSON.parse(String(l.copie)) as EvenementDetail).articles.map((a) => a.url)),
  }));
  // Titre raccourci comme dans le fichier, sinon l'avis serait ajouté à chaque import.
  const avis = new Set(base.prepare('SELECT le, titre FROM avis').all().map((a) => `${a.le} ${String(a.titre).slice(0, TITRE_MAX)}`));
  const existante = (s: SourceExport) => sources.find((x) => x.url === s.url || x.cle === s.cle);
  const connu = (f: FavoriExport) => favoris.find((x) => f.sujet.articles.some((a) => x.urls.has(a.url)));
  return {
    existante, connu,
    sources: c.sources.filter((s) => !existante(s)),
    favoris: c.favoris.filter((f) => connu(f)?.retire !== false),
    avis: c.avis.filter((a) => !avis.has(`${a.le} ${a.titre}`)),
  };
}

export function apercu(base: Base, f: Objet): ApercuImport {
  const c = lireFichier(f);
  const nouveau = comparer(base, c);
  const actuelle = lireReglages(base).conservation;
  return {
    exporteLe: c.exporteLe, sources: nouveau.sources.length, favoris: nouveau.favoris.length, avis: nouveau.avis.length,
    conservationReduite: (c.reglages.conservation ?? actuelle) < actuelle ? c.reglages.conservation! : null,
  };
}

/** Remplace les réglages, complète le reste sans doublon. Renvoie les sources refusées. */
export async function importer(base: Base, f: Objet, verifier: (url: string) => Promise<string> = adressePublique): Promise<{ ecartees: string[] }> {
  const c = lireFichier(f);
  const locales = (c.reglages.lieux ?? []).flatMap(sourcesLocales);
  // Même contrôle qu'à l'ajout à la main : jamais d'adresse du réseau local.
  const essais = await Promise.all(comparer(base, c).sources.map(async (s) => ({ s, url: await verifier(s.url).catch(() => null) })));
  transaction(base, () => {
    // Comparaison refaite ici : la base a pu changer pendant le contrôle des adresses.
    const { existante, connu, favoris, avis } = comparer(base, c);
    modifierReglages(base, { ...c.reglages });
    for (const { s, url } of essais) {
      if (!url || existante(s)) continue;
      const locale = locales.find((l) => l.cle === s.cle && l.url === s.url);
      // Jamais « fiable » sur la foi du fichier : la règle d'urgence en dépend.
      const nouvelle: SourceDepart = locale ?? {
        cle: /^perso-[\da-f-]{36}$/.test(s.cle) ? s.cle : `perso-${randomUUID()}`,
        nom: s.nom, media: s.media, url, theme: s.theme, priorite: s.priorite, fiable: false, delaiMuet: s.delaiMuet,
      };
      ajouterSource(base, nouvelle);
    }
    const regler = base.prepare('UPDATE sources SET nom = ?, theme = ?, priorite = ?, active = ? WHERE id = ?');
    for (const s of c.sources) {
      const id = lireSources(base).find((x) => x.url === s.url || x.cle === s.cle)?.id;
      if (id) regler.run(s.nom, s.theme, s.priorite, Number(s.active), id);
    }
    const sujet = base.prepare('SELECT evenement_id AS id FROM articles WHERE url = ?');
    const suivi = (table: 'favoris' | 'avis', urls: (string | null)[]): number | null => {
      const id = urls.map((u) => (u ? sujet.get(u)?.id : null)).find(Boolean) as number | undefined;
      return id && !base.prepare(`SELECT 1 FROM ${table} WHERE evenement_id = ?`).get(id) ? id : null;
    };
    for (const x of favoris) {
      const retire = connu(x);
      if (retire) base.prepare('UPDATE favoris SET retire_le = NULL WHERE id = ?').run(retire.id);
      else {
        base.prepare('INSERT INTO favoris (id, evenement_id, ajoute_le, copie) VALUES (?, ?, ?, ?)')
          .run(nouveauNumero(base, 'favoris'), suivi('favoris', x.sujet.articles.map((a) => a.url)), x.ajouteLe, JSON.stringify(x.sujet));
      }
    }
    for (const a of avis) {
      base.prepare('INSERT INTO avis (evenement_id, valeur, le, theme, titre) VALUES (?, ?, ?, ?, ?)')
        .run(suivi('avis', [a.url]), a.valeur, a.le, a.theme, a.titre);
    }
  });
  return { ecartees: essais.filter((e) => !e.url).map((e) => e.s.nom) };
}
