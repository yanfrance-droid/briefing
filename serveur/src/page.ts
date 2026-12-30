import { lireSources, type Base } from './base.ts';
import { config, JOUR } from './config.ts';
import { etatSource } from './etat.ts';
import type { Etat } from './types.ts';

const html = (t: unknown) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const format = new Intl.DateTimeFormat('fr-FR', { timeZone: config.fuseau, dateStyle: 'short', timeStyle: 'short' });
const date = (ms: number | null) => (ms === null ? '—' : format.format(ms));

const LIBELLES: Record<Etat, string> = {
  attente: '⏳ En attente', pause: '⏸️ En pause', ordre: '✅ En ordre', panne: '❌ En panne', muette: '🔇 Muette',
};

interface Ligne {
  evenement: number; titre: string; chapo: string; url: string; publie_le: number; nom: string; media: string;
}

/** Événements récents, les plus couverts d'abord. */
export function evenementsRecents(base: Base, depuis: number) {
  const lignes = base.prepare(`SELECT a.evenement_id AS evenement, a.titre, a.chapo, a.url, a.publie_le, s.nom, s.media
    FROM articles a JOIN sources s ON s.id = a.source_id WHERE a.publie_le >= ? ORDER BY a.publie_le DESC`)
    .all(depuis) as unknown as Ligne[];
  const groupes = Map.groupBy(lignes, (l) => l.evenement);
  return [...groupes.values()]
    .map((articles) => ({ articles, medias: new Set(articles.map((a) => a.media)).size }))
    .sort((a, b) => b.medias - a.medias || b.articles[0]!.publie_le - a.articles[0]!.publie_le);
}

export function pageControle(base: Base, maintenant = Date.now()): string {
  const evenements = evenementsRecents(base, maintenant - 2 * JOUR);
  const article = (a: Ligne) => `<li><b>${html(a.nom)}</b> · ${date(a.publie_le)}<br>
    <a href="${html(a.url)}" rel="noreferrer" target="_blank">${html(a.titre)}</a><p>${html(a.chapo)}</p></li>`;
  const groupes = evenements.filter((e) => e.articles.length > 1);
  const seuls = evenements.filter((e) => e.articles.length === 1);
  const sources = lireSources(base).map((s) => `<tr><td>${html(s.nom)}</td><td>${LIBELLES[etatSource(s, maintenant)]}</td>
    <td>${date(s.dernier_succes)}</td><td>${date(s.dernier_article)}</td><td>${s.echecs}</td>
    <td>${html(s.derniere_erreur)}</td></tr>`).join('');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Briefing – contrôle</title><style>
:root { color-scheme: light dark } body { font: 16px/1.45 system-ui, sans-serif; max-width: 60rem; margin: auto; padding: 1rem }
p { margin: .2rem 0 .8rem; opacity: .75 } ul { padding-left: 1.2rem } summary { padding: .5rem 0; cursor: pointer }
.table { overflow-x: auto } table { border-collapse: collapse } td, th { padding: .4rem .7rem; text-align: left; border-bottom: 1px solid #8884 }
</style></head><body><h1>Contrôle de la collecte</h1>
<p>48 dernières heures, page produite le ${date(maintenant)}. Recharger pour actualiser.</p>
<h2>État des sources</h2><div class="table"><table><tr><th>Source</th><th>État</th><th>Dernier succès</th>
<th>Dernier article</th><th>Échecs de suite</th><th>Erreur</th></tr>${sources}</table></div>
<h2>Regroupements (${groupes.length})</h2>
${groupes.map((e) => `<details><summary><b>${html(e.articles.at(-1)!.titre)}</b> — ${e.articles.length} articles, ${e.medias} média(s)</summary>
<ul>${e.articles.map(article).join('')}</ul></details>`).join('')}
<h2>Articles seuls (${seuls.length})</h2><ul>${seuls.map((e) => article(e.articles[0]!)).join('')}</ul></body></html>`;
}
