// Collecte immédiate de toutes les sources actives, puis arrêt.
import { lireSources, ouvrirBase } from './base.ts';
import { collecterEcheances } from './collecte.ts';
import { config } from './config.ts';
import { etatSource } from './etat.ts';

const base = ouvrirBase(config.base);
await collecterEcheances(base, true);
for (const s of lireSources(base)) {
  const c = base.prepare('SELECT * FROM collectes WHERE source_id = ? ORDER BY id DESC LIMIT 1').get(s.id);
  console.log(s.nom.padEnd(28), etatSource(s).padEnd(8), c
    ? `${c.statut} essais=${c.essais} reçus=${c.recus} nouveaux=${c.nouveaux} modifiés=${c.modifies} ignorés=${c.ignores} ${c.duree} ms ${c.erreur ?? ''}` : '');
}
base.close();
