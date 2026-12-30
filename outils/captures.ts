// Refait les images de docs/images avec des données inventées. Usage : npm run build, puis npm run captures.
// Ni collecte, ni accès aux données réelles : base en mémoire, serveur et navigateur temporaires.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as attendre } from 'node:timers/promises';
import { INSTANT, remplir, vigilance } from './demo.ts';

const NAVIGATEUR = [process.env.NAVIGATEUR ?? '', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((c) => c && existsSync(c));
if (!NAVIGATEUR) throw new Error('Chrome ou Edge introuvable : indiquer son chemin dans NAVIGATEUR.');
const SORTIE = join(import.meta.dirname, '../docs/images');
mkdirSync(SORTIE, { recursive: true });
const temporaire = mkdtempSync(join(tmpdir(), 'briefing-captures-'));

// Réglé avant de charger le serveur : rien ne doit toucher aux vraies données.
process.env.BRIEFING_BASE = join(temporaire, 'demo.db');
process.env.BRIEFING_SAUVEGARDES = join(temporaire, 'sauvegardes');
process.env.BRIEFING_FUSEAU = 'Europe/Paris';

/** Horloge décalée, dans le serveur comme dans la page : les captures montrent toujours le même matin. */
const horloge = `{ const Vraie = Date, decalage = ${INSTANT} - Vraie.now();
  globalThis.Date = class extends Vraie { constructor(...a) { a.length ? super(...a) : super(Vraie.now() + decalage); } static now() { return Vraie.now() + decalage; } }; }`;
(0, eval)(horloge);

const [{ ouvrirBase }, { modifierReglages }, { preparer }, { ajouterFavori, marquerLus }, { local, unAnAvant }, { creerServeur }] = await Promise.all([
  import('../serveur/src/base.ts'), import('../serveur/src/reglages.ts'), import('../serveur/src/briefing.ts'),
  import('../serveur/src/evenements.ts'), import('../serveur/src/calendrier.ts'), import('../serveur/src/serveur.ts')]);
const base = ouvrirBase(':memory:', []);
remplir(base, { modifierReglages, preparer, ajouterFavori, marquerLus, jourPasse: unAnAvant(local(INSTANT).jour) });
const serveur = creerServeur(base, join(import.meta.dirname, '../dist'));
await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
const adresse = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}/`;

const profil = join(temporaire, 'navigateur');
const chrome = spawn(NAVIGATEUR, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profil}`, '--no-first-run', '--disable-extensions',
  '--disable-background-networking', '--lang=fr-FR', 'about:blank'], { stdio: 'ignore' });

try {
  const fichierPort = join(profil, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(fichierPort); i++) await attendre(100);
  const port = readFileSync(fichierPort, 'utf8').split('\n')[0];
  const cibles = await (await fetch(`http://127.0.0.1:${port}/json`)).json() as { type: string; webSocketDebuggerUrl: string }[];
  const lien = new WebSocket(cibles.find((c) => c.type === 'page')!.webSocketDebuggerUrl);
  await new Promise((ok) => lien.addEventListener('open', ok, { once: true }));
  let numero = 0;
  const attentes = new Map<number, { ok: (r: any) => void; non: (e: Error) => void }>();
  lien.addEventListener('message', (m) => {
    const r = JSON.parse(String(m.data));
    if (r.error) attentes.get(r.id)?.non(new Error(r.error.message));
    else attentes.get(r.id)?.ok(r.result);
  });
  const dire = (method: string, params: object = {}) => new Promise<any>((ok, non) => {
    attentes.set(++numero, { ok, non });
    lien.send(JSON.stringify({ id: numero, method, params }));
  });
  const executer = async (code: string) => {
    const r = await dire('Runtime.evaluate', { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'Erreur dans la page');
    return r.result.value;
  };
  await dire('Page.enable');
  await dire('Page.addScriptToEvaluateOnNewDocument', { source: horloge });
  await dire('Emulation.setScrollbarsHidden', { hidden: true });

  const ecran = async (l: number, h: number, sombre: boolean, tactile: boolean) => {
    await dire('Emulation.setDeviceMetricsOverride', { width: l, height: h, deviceScaleFactor: 2, mobile: tactile });
    await dire('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: sombre ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
  };
  const photographier = async (nom: string) => {
    const { data } = await dire('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(SORTIE, `${nom}.png`), Buffer.from(data, 'base64'));
    console.log(nom);
  };
  /** Touche dans l'ordre les boutons dont le texte commence ainsi. */
  const toucher = (textes: string[]) => executer(`for (const t of ${JSON.stringify(textes)}) {
    const b = [...document.querySelectorAll('button')].filter((x) => x.offsetParent).find((x) => x.textContent.trim().startsWith(t));
    if (!b) throw new Error('Bouton introuvable : ' + t);
    b.click(); await new Promise((r) => setTimeout(r, 500)); }
    document.activeElement?.blur(); await new Promise((r) => setTimeout(r, 300));`);
  const capturer = async (nom: string, taille: [number, number, boolean], sombre: boolean, gestes: string[], recherche = '') => {
    await ecran(taille[0], taille[1], sombre, taille[2]);
    await dire('Page.navigate', { url: adresse });
    await attendre(1200);
    await toucher(gestes);
    if (recherche) {
      await executer(`document.querySelector('[aria-label="Rechercher"]').click(); await new Promise((r) => setTimeout(r, 300));`);
      await dire('Input.insertText', { text: recherche });
      await attendre(900);
    }
    const deborde = await executer('return document.documentElement.scrollWidth > innerWidth');
    if (deborde) throw new Error(`${nom} : la page est plus large que l’écran`);
    await photographier(nom);
  };

  const TELEPHONE: [number, number, boolean] = [390, 844, true];
  const TABLETTE: [number, number, boolean] = [820, 1180, true];
  const PC: [number, number, boolean] = [1440, 900, false];
  await capturer('telephone-briefing', TELEPHONE, false, []);
  await capturer('telephone-actualites', TELEPHONE, false, ['Actualités']);
  await capturer('telephone-actualites-sombre', TELEPHONE, true, ['Actualités']);
  await capturer('telephone-sujet', TELEPHONE, false, ['Actualités', 'Un accord mondial']);
  await capturer('telephone-recherche', TELEPHONE, false, ['Actualités'], 'océans');
  await capturer('telephone-anti-pub', TELEPHONE, false, ['Actualités', 'Tout voir', '2 publicités']);
  await capturer('telephone-parametres', TELEPHONE, false, ['Paramètres']);
  await capturer('tablette-actualites', TABLETTE, false, ['Actualités', 'L’essentiel']);
  await capturer('pc-actualites', PC, false, ['Actualités', 'Un accord mondial']);
  await capturer('pc-actualites-sombre', PC, true, ['Actualités', 'Un accord mondial']);
  await capturer('pc-parametres', PC, false, ['Paramètres', 'Thèmes']);
  // Liste seule, pour l'image d'en-tête : le téléphone ne cache rien d'utile.
  await capturer('entete-clair', PC, false, ['Actualités']);
  await capturer('entete-sombre', PC, true, ['Actualités']);
  vigilance(base, true);
  await capturer('telephone-alerte', TELEPHONE, false, ['Briefing']);

  // Image d'en-tête du README : le PC et le téléphone réunis, une version par apparence.
  const image = (nom: string) => `data:image/png;base64,${readFileSync(join(SORTIE, `${nom}.png`)).toString('base64')}`;
  for (const [nom, pc, tel, fond] of [
    ['presentation', 'entete-clair', 'telephone-actualites-sombre', '#d9ebee, #f3f6f7'],
    ['presentation-sombre', 'entete-sombre', 'telephone-actualites', '#12323a, #0d1117']] as const) {
    await dire('Emulation.setDeviceMetricsOverride', { width: 1280, height: 760, deviceScaleFactor: 1.5, mobile: false });
    await dire('Page.navigate', { url: 'about:blank' });
    await attendre(300);
    const html = `<style>body{margin:0;height:760px;background:linear-gradient(160deg,${fond});position:relative;overflow:hidden}
      div{position:absolute;overflow:hidden;box-shadow:0 30px 70px #0006,0 4px 14px #0003} img{display:block;width:100%}
      .pc{left:60px;top:64px;width:1010px;border-radius:14px;border:1px solid #8885} .barre{position:static;box-shadow:none;height:30px;background:#2a3439;display:flex;gap:8px;align-items:center;padding-left:14px}
      .barre i{width:11px;height:11px;border-radius:50%;background:#6b7a81} .tel{right:56px;bottom:40px;width:270px;border-radius:34px;border:9px solid #10181b}</style>
      <div class=pc><div class=barre><i></i><i></i><i></i></div><img src="${image(pc)}"></div><div class=tel><img src="${image(tel)}"></div>`;
    await executer(`document.documentElement.innerHTML = ${JSON.stringify(html)}; await Promise.all([...document.images].map((i) => i.decode()));`);
    await photographier(nom);
  }
  for (const n of ['entete-clair', 'entete-sombre']) rmSync(join(SORTIE, `${n}.png`));
  await dire('Browser.close').catch(() => {});
  lien.close();
} finally {
  chrome.kill();
  serveur.close();
  serveur.closeAllConnections();
  base.close();
  await attendre(800);
  rmSync(temporaire, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
