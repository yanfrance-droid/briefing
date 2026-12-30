import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { isIP } from 'node:net';
import { extname, join, normalize, sep } from 'node:path';
import { repondreApi } from './api.ts';
import type { Base } from './base.ts';
import { pageControle } from './page.ts';
import { signaler } from './journal.ts';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
};

/** N'accepte que l'adresse IP ou un nom local : bloque les sites qui se feraient passer pour l'application. */
export function hoteAccepte(hote: string | undefined): boolean {
  if (!hote) return false;
  const nom = hote.replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase();
  return isIP(nom) !== 0 || !nom.includes('.') || /\.(local|lan|home|localhost|internal|home\.arpa|ts\.net)$/.test(nom);
}

/** Adresse demandée ; null si elle est mal écrite. */
function lireAdresse(brute: string): URL | null {
  try {
    const url = new URL(brute, 'http://briefing');
    decodeURIComponent(url.pathname);
    return url;
  } catch {
    return null;
  }
}

export function creerServeur(base: Base, dossier: string): Server {
  return createServer(async (requete, reponse) => {
    const texte = (code: number, message: string) => {
      reponse.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }).end(message);
    };
    try {
      reponse.setHeader('X-Content-Type-Options', 'nosniff');
      reponse.setHeader('Referrer-Policy', 'no-referrer');
      reponse.setHeader('Content-Security-Policy',
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'");
      if (!hoteAccepte(requete.headers.host)) return texte(403, 'Adresse refusée');
      const url = lireAdresse(requete.url ?? '/');
      if (!url) return texte(400, 'Adresse incorrecte');
      if (url.pathname === '/sante') return texte(200, 'ok');
      if (url.pathname.startsWith('/api/')) return await repondreApi(base, requete, reponse, url);
      if (requete.method !== 'GET' && requete.method !== 'HEAD') return texte(405, 'Méthode refusée');
      if (url.pathname === '/controle') {
        reponse.writeHead(200, { 'Content-Type': TYPES['.html'] }).end(pageControle(base));
        return;
      }
      const demande = url.pathname === '/' ? 'index.html' : normalize(decodeURIComponent(url.pathname)).replace(/^[/\\]+/, '');
      const type = TYPES[extname(demande)];
      if (!type || demande.startsWith('..') || demande.includes('\0')) return texte(404, 'Page introuvable');
      const contenu = await readFile(join(dossier, demande)).catch(() => null);
      if (!contenu) return texte(404, demande === 'index.html' ? 'Interface absente : lancer « npm run build ».' : 'Page introuvable');
      reponse.writeHead(200, {
        'Content-Type': type,
        'Cache-Control': demande.startsWith(`assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
      }).end(contenu);
    } catch (e) {
      signaler('Affichage d’une page', e);
      if (reponse.headersSent) reponse.end();
      else texte(500, 'Erreur du serveur');
    }
  });
}
