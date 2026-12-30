import { join } from 'node:path';
import { actualiserOfficielles, chercherUrgences } from './alertes.ts';
import { generation, ouvrirBase, purger } from './base.ts';
import { preparer } from './briefing.ts';
import { collecterEcheances } from './collecte.ts';
import { config, HEURE, JOUR, MINUTE } from './config.ts';
import { preparerPasse } from './passe.ts';
import { Invalide, lireReglages } from './reglages.ts';
import { noter, raison, signaler } from './journal.ts';
import { noterDemarrage, surveiller } from './surveillance.ts';
import { sauvegarderSiBesoin, verifierSuivante } from './sauvegarde.ts';
import { creerServeur } from './serveur.ts';

const base = ouvrirBase(config.base);

function nettoyer() {
  try {
    purger(base, Date.now(), lireReglages(base).conservation * JOUR);
  } catch (e) {
    signaler('Nettoyage des anciens articles', e);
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
    signaler('Collecte', e);
  }
}

let derniereAlerte = { lieux: '', le: 0 };
/** Toutes les 10 minutes, ou aussitôt après un changement de lieu ou de réglage, ou une restauration. */
function officielles() {
  const r = lireReglages(base);
  const lieux = JSON.stringify([r.lieux, r.alerteMeteo, r.alerteCrues, generation.numero]);
  if (lieux === derniereAlerte.lieux && Date.now() - derniereAlerte.le < 10 * MINUTE) return;
  derniereAlerte = { lieux, le: Date.now() };
  actualiserOfficielles(base).catch((e) => signaler('Vigilances', e));
}
function sauvegarde() {
  try {
    sauvegarderSiBesoin(base);
    verifierSuivante();
  } catch (e) {
    // Un échec de sauvegarde est déjà au journal, avec sa raison.
    if (!(e instanceof Invalide)) signaler('Sauvegarde', e);
  }
}
function surveillance() {
  try {
    surveiller(base);
  } catch (e) {
    signaler('Surveillance', e);
  }
}
const passe = () => void preparerPasse(base).catch((e) => signaler('Il y a un an', e));
const serveur = creerServeur(base, join(import.meta.dirname, '../../dist'));

// La collecte ne démarre que si le port est libre : jamais deux serveurs sur la même base.
serveur.on('error', (e) => {
  console.error(`Démarrage impossible sur le port ${config.port} : ${e.message}`);
  process.exit(1);
});
serveur.listen(config.port, config.hote, () => {
  console.log(`Briefing : http://${config.hote}:${config.port}`);
  noterDemarrage();
  nettoyer();
  void collecter();
  passe();
  officielles();
  sauvegarde();
  surveillance();
  setInterval(surveillance, MINUTE);
  setInterval(sauvegarde, MINUTE);
  setInterval(officielles, 15_000);
  setInterval(passe, 5 * MINUTE);
  setInterval(collecter, 30_000);
  setInterval(nettoyer, 6 * HEURE);
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    noter('arret', true, 'Arrêt demandé');
    base.close();
    process.exit(0);
  });
}
// L'application s'arrête quand même : Docker la relance.
process.on('uncaughtExceptionMonitor', (e) => noter('erreur', false, `Plantage : ${raison(e)}`));
