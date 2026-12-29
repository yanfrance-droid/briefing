import { join } from 'node:path';
import { actualiserOfficielles, chercherUrgences } from './alertes.ts';
import { ouvrirBase, purger } from './base.ts';
import { preparer } from './briefing.ts';
import { collecterEcheances } from './collecte.ts';
import { config, HEURE, JOUR, MINUTE } from './config.ts';
import { preparerPasse } from './passe.ts';
import { lireReglages } from './reglages.ts';
import { sauvegarderSiBesoin, verifierSuivante } from './sauvegarde.ts';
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
    if (await collecterEcheances(base)) {
      preparer(base);
      chercherUrgences(base);
    }
  } catch (e) {
    console.error('Collecte :', e);
  }
}

let derniereAlerte = { lieux: '', le: 0 };
/** Toutes les 10 minutes, ou aussitôt après un changement de lieu. */
function officielles() {
  const lieux = JSON.stringify(lireReglages(base).lieux);
  if (lieux === derniereAlerte.lieux && Date.now() - derniereAlerte.le < 10 * MINUTE) return;
  derniereAlerte = { lieux, le: Date.now() };
  actualiserOfficielles(base).catch((e) => console.error('Alertes :', e.message));
}
function sauvegarde() {
  try {
    sauvegarderSiBesoin(base);
    verifierSuivante();
  } catch (e) {
    console.error('Sauvegarde :', (e as Error).message);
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
  officielles();
  sauvegarde();
  setInterval(sauvegarde, MINUTE);
  setInterval(officielles, 15_000);
  setInterval(passe, 5 * MINUTE);
  setInterval(collecter, 30_000);
  setInterval(nettoyer, 6 * HEURE);
});
