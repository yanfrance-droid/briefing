// Chargé avant chaque fichier de tests par « npm test » : rien ne doit être écrit dans le dossier `donnees/` de l'utilisateur.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isMainThread } from 'node:worker_threads';

// Un fil de lecture recharge ce fichier, mais reçoit déjà les bons chemins ; arrêté net, il ne pourrait rien effacer.
if (isMainThread) {
  const dossier = mkdtempSync(join(tmpdir(), 'briefing-tests-'));
  process.env.BRIEFING_BASE = join(dossier, 'briefing.db');
  process.env.BRIEFING_SAUVEGARDES = join(dossier, 'sauvegardes');
  process.on('exit', () => rmSync(dossier, { recursive: true, force: true }));
}
