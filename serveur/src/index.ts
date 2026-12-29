import { createServer } from 'node:http';
import { ouvrirBase, purger } from './base.ts';
import { collecterEcheances } from './collecte.ts';
import { config, HEURE } from './config.ts';
import { pageControle } from './page.ts';

const base = ouvrirBase(config.base);
purger(base);

const serveur = createServer((requete, reponse) => {
  reponse.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
  reponse.setHeader('X-Content-Type-Options', 'nosniff');
  if (requete.method === 'GET' && requete.url === '/sante') {
    reponse.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end('ok');
    return;
  }
  if (requete.method !== 'GET' || requete.url !== '/') {
    reponse.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Page introuvable');
    return;
  }
  try {
    const page = pageControle(base);
    reponse.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page);
  } catch (e) {
    console.error(e);
    reponse.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Erreur du serveur');
  }
});

const collecter = () => void collecterEcheances(base).catch((e) => console.error('Collecte :', e));

// La collecte ne démarre que si le port est libre : jamais deux serveurs sur la même base.
serveur.on('error', (e) => {
  console.error(`Démarrage impossible sur le port ${config.port} : ${e.message}`);
  process.exit(1);
});
serveur.listen(config.port, config.hote, () => {
  console.log(`Briefing : http://${config.hote}:${config.port}`);
  collecter();
  setInterval(collecter, 30_000);
  setInterval(() => {
    try {
      purger(base);
    } catch (e) {
      console.error('Purge :', e);
    }
  }, 6 * HEURE);
});
