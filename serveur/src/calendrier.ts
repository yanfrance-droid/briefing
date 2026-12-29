import { config } from './config.ts';

const format = new Intl.DateTimeFormat('en-CA', {
  timeZone: config.fuseau, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** Date et heure dans le fuseau de l'application, quel que soit celui du serveur. */
export function local(ms: number): { jour: string; heure: string } {
  const p = Object.fromEntries(format.formatToParts(ms).map((x) => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, heure: `${p.hour}:${p.minute}` };
}

export const weekend = (jour: string) => [0, 6].includes(new Date(`${jour}T12:00Z`).getUTCDay());

/** Même jour un an plus tôt ; le 29 février renvoie au 28. */
export function unAnAvant(jour: string): string {
  const [annee, mois, j] = jour.split('-') as [string, string, string];
  return `${Number(annee) - 1}-${mois}-${mois === '02' && j === '29' ? '28' : j}`;
}
