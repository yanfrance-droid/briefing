// Contrôle de fin d'étape 1 : répétitions, durée réelle de collecte et état des sources.
import { lireSources, ouvrirBase } from './base.ts';
import { config, HEURE } from './config.ts';
import { etatSource } from './etat.ts';

const base = ouvrirBase(config.base);
const nombre = (sql: string) => Number(Object.values(base.prepare(sql).get()!)[0]);

const repetes = base.prepare(`SELECT s.media, a.titre, count(*) AS n, count(DISTINCT a.evenement_id) AS evenements
  FROM articles a JOIN sources s ON s.id = a.source_id
  GROUP BY s.media, a.titre HAVING n > 1 AND max(a.publie_le) - min(a.publie_le) < ${48 * HEURE}`).all();
const visibles = repetes.filter((r) => Number(r.evenements) > 1);
const debuts = (base.prepare('SELECT debut FROM collectes ORDER BY debut').all() as { debut: number }[]).map((c) => c.debut);
let trou = 0;
for (let i = 1; i < debuts.length; i++) trou = Math.max(trou, debuts[i]! - debuts[i - 1]!);

console.log(`Articles : ${nombre('SELECT count(*) FROM articles')}, événements : ${nombre('SELECT count(*) FROM evenements')}`);
console.log(`Période de collecte : ${(((debuts.at(-1) ?? 0) - (debuts[0] ?? 0)) / HEURE).toFixed(1)} h, plus longue interruption : ${(trou / 60_000).toFixed(0)} min`);
console.log(`Collectes : ${nombre('SELECT count(*) FROM collectes')}, dont en erreur : ${nombre("SELECT count(*) FROM collectes WHERE statut = 'erreur'")}`);
console.log(`Même titre et même média à moins de 48 h : ${repetes.length}, dont affichés plusieurs fois : ${visibles.length}`);
for (const r of visibles) console.log(`  - ${r.media} : ${r.titre}`);
for (const s of lireSources(base)) {
  const etat = etatSource(s);
  if (etat !== 'ordre') console.log(`  Source ${etat} : ${s.nom} ${s.derniere_erreur ?? ''}`);
}
base.close();
process.exitCode = visibles.length ? 1 : 0;
