import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { Injoignable, Invalide } from './reglages.ts';

const prives = new BlockList();
for (const [reseau, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.168.0.0', 16], ['224.0.0.0', 3]] as const) prives.addSubnet(reseau, bits, 'ipv4');
for (const [reseau, bits] of [['::', 127], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) prives.addSubnet(reseau, bits, 'ipv6');

/** Adresse IPv4 cachée dans une adresse IPv6 de passage (NAT64 64:ff9b::/96 et 6to4 2002::/16), ou null. */
function ipv4Cachee(ip: string): string | null {
  const [debut = '', fin = ''] = new URL(`http://[${ip}]/`).hostname.slice(1, -1).split('::');
  const [a, b] = [debut, fin].map((p) => p.split(':').filter(Boolean));
  const groupes = [...a!, ...Array<string>(8 - a!.length - b!.length).fill('0'), ...b!].map((g) => parseInt(g, 16));
  const i = groupes[0] === 0x2002 ? 1 : groupes[0] === 0x64 && groupes[1] === 0xff9b ? 6 : null;
  return i === null ? null : [groupes[i]! >> 8, groupes[i]! & 255, groupes[i + 1]! >> 8, groupes[i + 1]! & 255].join('.');
}

const estPrivee = (ip: string): boolean => {
  if (isIP(ip) !== 6) return prives.check(ip, 'ipv4');
  const sansZone = ip.split('%')[0]!;
  const cachee = ipv4Cachee(sansZone);
  return prives.check(sansZone, 'ipv6') || (cachee !== null && prives.check(cachee, 'ipv4'));
};

async function resoudre(url: URL): Promise<string[]> {
  const hote = url.hostname.replace(/^\[|\]$/g, '');
  return isIP(hote) ? [hote] : (await lookup(hote, { all: true }).catch(() => [])).map((a) => a.address);
}

/** Vrai si l'adresse mène au réseau local. Un site introuvable est laissé au téléchargement, qui donnera la vraie raison. */
export const adresseLocale = async (url: URL): Promise<boolean> => (await resoudre(url)).some(estPrivee);

/** Refuse les adresses du réseau local : un flux est toujours sur Internet. */
export async function adressePublique(brute: unknown): Promise<string> {
  let url: URL;
  try {
    url = new URL(String(brute).trim());
  } catch {
    throw new Invalide('Adresse incorrecte. Elle doit commencer par https://');
  }
  if (!/^https?:$/.test(url.protocol) || url.username) throw new Invalide('Adresse incorrecte. Elle doit commencer par https://');
  const adresses = await resoudre(url);
  if (!adresses.length) throw new Injoignable('Site introuvable. Vérifier l’adresse.');
  if (adresses.some(estPrivee)) throw new Invalide('Cette adresse appartient à un réseau local.');
  return url.href;
}
