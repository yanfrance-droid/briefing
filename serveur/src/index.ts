import { join } from 'node:path';
import { ouvrirBase, purger } from './base.ts';
import { preparer } from './briefing.ts';
import { collecterEcheances } from './collecte.ts';
import { config, HEURE, JOUR, MINUTE } from './config.ts';
import { preparerPasse } from './passe.ts';
import { lireReglages } from './reglages.ts';
import { creerServeur } from './serveur.ts';

const base = ouvrirBase(config.base);

function nettoyer() {
  try {
    purger(base, Date.now(), lireReglages(base).conservation * JOUR);
  } catch (e) {
    console.error('Purge :', e);
  }
}

async function collecter() {
  try {
    // Le briefing ne se prépare qu'après une collecte terminée, avec des sujets à jour.
    if (await collecterEcheances(base)) preparer(base);
  } catch (e) {
    console.error('Collecte :', e);
  }
}

const passe = () => void preparerPasse(base).catch((e) => console.error('Il y a un an :', e.message));
const serveur = creerServeur(base, join(import.meta.dirname, '../../dist'));

// La collecte ne démarre que si le port est libre : jamais deux serveurs sur la même base.
serveur.on('error', (e) => {
  console.error(`Démarrage impossible sur le port ${config.port} : ${e.message}`);
  process.exit(1);
});
serveur.listen(config.port, config.hote, () => {
  console.log(`Briefing : http://${config.hote}:${config.port}`);
  nettoyer();
  void collecter();
  passe();
  setInterval(passe, 5 * MINUTE);
  setInterval(collecter, 30_000);
  setInterval(nettoyer, 6 * HEURE);
});
