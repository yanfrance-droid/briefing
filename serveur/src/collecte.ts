import { generation, lireSources, nouveauNumero, transaction, type Base, type Source } from './base.ts';
import { config, credible } from './config.ts';
import { Regroupeur } from './doublons.ts';
import { disquePlein, signaler } from './journal.ts';
import { lireContenu, type ArticleRecu } from './flux.ts';
import { adresseCollecte } from './reseaux.ts';
import { ErreurCollecte, telecharger } from './telechargement.ts';

export interface Bilan {
  recus: number;
  nouveaux: number;
  modifies: number;
  ignores: number;
}

/** Enregistre les articles d'un flux. À appeler dans une transaction. */
export function enregistrer(base: Base, sourceId: number, recus: ArticleRecu[], maintenant: number): Bilan {
  const bilan: Bilan = { recus: recus.length, nouveaux: 0, modifies: 0, ignores: 0 };
  const chercher = base.prepare(
    'SELECT id, source_id, titre, chapo, pub FROM articles WHERE url = ? OR (source_id = ? AND guid = ?) LIMIT 1');
  const modifier = base.prepare('UPDATE articles SET titre = ?, chapo = ?, modifie_le = ? WHERE id = ?');
  const ajouter = base.prepare(`INSERT INTO articles
    (source_id, evenement_id, guid, url, titre, chapo, publie_le, collecte_le, theme, pub) VALUES (?,?,?,?,?,?,?,?,?,?)`);
  const { media } = base.prepare('SELECT media FROM sources WHERE id = ?').get(sourceId) as { media: string };
  let regroupeur: Regroupeur | undefined;

  // Du plus ancien au plus récent : l'événement naît avec le premier article paru.
  for (const a of recus.toSorted((x, y) => x.publieLe - y.publieLe)) {
    const connu = chercher.get(a.url, sourceId, a.guid) as
      { id: number; source_id: number; titre: string; chapo: string; pub: number | null } | undefined;
    if (connu) {
      if (a.pub && !connu.pub) base.prepare('UPDATE articles SET pub = 1 WHERE id = ?').run(connu.id);
      // Seul le flux d'origine peut modifier l'article, sinon deux flux se corrigeraient sans fin.
      if (connu.source_id === sourceId && (connu.titre !== a.titre || connu.chapo !== a.chapo)) {
        modifier.run(a.titre, a.chapo, maintenant, connu.id);
        bilan.modifies++;
      }
      continue;
    }
    if (a.publieLe < maintenant - config.ageMaxArrivee) {
      bilan.ignores++;
      continue;
    }
    regroupeur ??= new Regroupeur(base, recus);
    let evenement = regroupeur.trouver(a, media);
    if (evenement === undefined) {
      evenement = nouveauNumero(base, 'evenements');
      base.prepare('INSERT INTO evenements (id, cree_le) VALUES (?, ?)').run(evenement, maintenant);
    }
    ajouter.run(sourceId, evenement, a.guid, a.url, a.titre, a.chapo, a.publieLe, maintenant, a.theme ?? null, a.pub ? 1 : null);
    regroupeur.ajouter(a, media, evenement);
    bilan.nouveaux++;
  }
  return bilan;
}

type Telecharger = typeof telecharger;

export async function collecterSource(base: Base, source: Source, charger: Telecharger = telecharger): Promise<void> {
  const debut = Date.now();
  const journal = base.prepare(`INSERT INTO collectes
    (source_id, debut, duree, statut, essais, recus, nouveaux, modifies, ignores, erreur) VALUES (?,?,?,?,?,?,?,?,?,?)`);
  const { numero } = generation;
  // Supprimée ou remplacée pendant le téléchargement : sa réponse n'a plus de place.
  const presente = () => base.prepare('SELECT 1 FROM sources WHERE id = ? AND cle = ?').get(source.id, source.cle) !== undefined;
  let essais = 1;
  try {
    const r = await charger(adresseCollecte(source.url), { etag: source.etag, modifieHttp: source.modifie_http });
    if (numero !== generation.numero) return;
    essais = r.essais;
    const maintenant = Date.now();
    const recus = r.inchange ? [] : lireContenu(source.url, r.xml, maintenant);
    transaction(base, () => {
      if (!presente()) return;
      const b = enregistrer(base, source.id, recus, maintenant);
      const dernier = recus.reduce((max, a) => Math.max(max, a.publieLe), credible(source.dernier_article, maintenant)) || null;
      base.prepare(`UPDATE sources SET etag = ?, modifie_http = ?, derniere_tentative = ?, dernier_succes = ?,
        dernier_article = ?, echecs = 0, derniere_erreur = NULL WHERE id = ?`)
        .run(r.etag, r.modifieHttp, debut, maintenant, dernier, source.id);
      journal.run(source.id, debut, maintenant - debut, r.inchange ? 'inchange' : 'ok', essais,
        b.recus, b.nouveaux, b.modifies, b.ignores, null);
    });
  } catch (e) {
    if (numero !== generation.numero) return;
    // La source n'y est pour rien : elle ne doit pas passer « en panne ».
    if (disquePlein(e)) throw e;
    if (e instanceof ErreurCollecte) essais = e.essais;
    const message = e instanceof Error ? e.message : String(e);
    transaction(base, () => {
      if (!presente()) return;
      base.prepare('UPDATE sources SET derniere_tentative = ?, echecs = echecs + 1, derniere_erreur = ? WHERE id = ?')
        .run(debut, message, source.id);
      journal.run(source.id, debut, Date.now() - debut, 'erreur', essais, 0, 0, 0, 0, message);
    });
  }
}

const enCours = new Set<number>();
/** Dernier essai de chaque source, gardé en mémoire : disque plein, la base ne peut pas le retenir. */
const essaisLe = new Map<number, number>();

/** Collecte les sources arrivées à échéance (toutes si `forcer`). Un échec n'arrête pas les autres. */
export async function collecterEcheances(base: Base, forcer = false, charger: Telecharger = telecharger): Promise<number> {
  const maintenant = Date.now();
  const file = lireSources(base).filter((s) => s.active && !enCours.has(s.id)
    && (forcer || Math.max(credible(s.derniere_tentative, maintenant), credible(essaisLe.get(s.id), maintenant)) + config.frequence[s.priorite] <= maintenant));
  for (const s of file) enCours.add(s.id);
  const total = file.length;
  const ouvrier = async () => {
    for (let s = file.shift(); s; s = file.shift()) {
      try {
        await collecterSource(base, s, charger);
      } catch (e) {
        // Une seule ligne au journal pour toutes les sources.
        if (disquePlein(e)) essaisLe.set(s.id, maintenant);
        signaler(disquePlein(e) ? 'Collecte' : `Collecte de ${s.nom}`, e);
      } finally {
        enCours.delete(s.id);
      }
    }
  };
  await Promise.all(Array.from({ length: config.collectesSimultanees }, ouvrier));
  return total;
}
