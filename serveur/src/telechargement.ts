export interface Reponse {
  inchange: boolean;
  xml: string;
  etag: string | null;
  modifieHttp: string | null;
  essais: number;
}

export class ErreurCollecte extends Error {
  essais: number;
  constructor(message: string, essais: number) {
    super(message);
    this.essais = essais;
  }
}

/** Refus net du serveur : réessayer tout de suite ne sert à rien. */
class Refus extends Error {}

const TAILLE_MAX = 10 * 1024 * 1024;

async function lireCorps(reponse: Response): Promise<Uint8Array> {
  const morceaux: Uint8Array[] = [];
  let taille = 0;
  for await (const m of reponse.body ?? []) {
    taille += m.length;
    if (taille > TAILLE_MAX) throw new Refus('Flux trop volumineux (plus de 10 Mo)');
    morceaux.push(m);
  }
  return Buffer.concat(morceaux);
}

function decoder(corps: Uint8Array, typeContenu: string): string {
  const entete = new TextDecoder('latin1').decode(corps.subarray(0, 200));
  const jeu = /charset="?([\w-]+)/i.exec(typeContenu)?.[1]
    ?? /<\?xml[^>]*encoding=["']([\w-]+)/i.exec(entete)?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(jeu).decode(corps);
  } catch {
    return new TextDecoder().decode(corps);
  }
}

export async function telecharger(
  url: string,
  cache: { etag: string | null; modifieHttp: string | null },
  options: { pauses?: number[]; delai?: number } = {},
): Promise<Reponse> {
  const { pauses = [2000, 5000, 10000], delai = 20_000 } = options;
  const headers: Record<string, string> = {
    'User-Agent': 'Mozilla/5.0 (compatible; Briefing/0.1; lecteur RSS personnel)',
    Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5',
  };
  if (cache.etag) headers['If-None-Match'] = cache.etag;
  if (cache.modifieHttp) headers['If-Modified-Since'] = cache.modifieHttp;

  for (let essai = 1; ; essai++) {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(delai) });
      if (r.status === 304) {
        return { inchange: true, xml: '', etag: cache.etag, modifieHttp: cache.modifieHttp, essais: essai };
      }
      if (!r.ok) {
        await r.body?.cancel();
        const message = `Réponse HTTP ${r.status}`;
        throw r.status >= 500 ? new Error(message) : new Refus(message);
      }
      return {
        inchange: false,
        xml: decoder(await lireCorps(r), r.headers.get('content-type') ?? ''),
        etag: r.headers.get('etag'),
        modifieHttp: r.headers.get('last-modified'),
        essais: essai,
      };
    } catch (e) {
      const erreur = e as Error & { cause?: { code?: string; message?: string } };
      const pause = pauses[essai - 1];
      if (e instanceof Refus || pause === undefined) {
        const cause = erreur.cause?.code ?? erreur.cause?.message;
        const message = erreur.name === 'TimeoutError' ? `Pas de réponse en ${delai / 1000} s` : erreur.message;
        throw new ErreurCollecte(cause ? `${message} (${cause})` : message, essai);
      }
      await new Promise((ok) => setTimeout(ok, pause));
    }
  }
}
