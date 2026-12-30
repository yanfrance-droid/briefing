function jourDe(ms: number, maintenant: number): string {
  const jours = Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date(maintenant).setHours(0, 0, 0, 0)) / 86_400_000);
  return jours === 0 ? 'aujourd’hui' : jours === 1 ? 'demain' : new Date(ms).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' });
}
const de = (jour: string) => (jour === 'aujourd’hui' ? 'd’aujourd’hui' : `de ${jour}`);
const estMinuit = (ms: number) => !new Date(ms).getHours() && !new Date(ms).getMinutes();
function heureDe(ms: number): string {
  const d = new Date(ms);
  return `${d.getHours()} h${d.getMinutes() ? ` ${String(d.getMinutes()).padStart(2, '0')}` : ''}`;
}

/** « demain, toute la journée », « jusqu’à ce soir minuit », « demain, de 6 h à 18 h »… */
export function periode(debut: number | null, fin: number | null, maintenant = Date.now()): string {
  if (debut === null || fin === null) return '';
  // Minuit appartient à la journée qui se termine.
  const jourFin = jourDe(fin - 60_000, maintenant);
  const finLongue = !estMinuit(fin) ? `${jourFin} ${heureDe(fin)}` : `${jourFin === 'aujourd’hui' ? 'ce' : jourFin} soir minuit`;
  if (debut <= maintenant) return `jusqu’à ${jourFin === 'aujourd’hui' && !estMinuit(fin) ? heureDe(fin) : finLongue}`;
  const jourDebut = jourDe(debut, maintenant);
  if (estMinuit(debut) && estMinuit(fin)) return jourDebut === jourFin ? `${jourDebut}, toute la journée` : `${de(jourDebut)} à ${jourFin} inclus`;
  return jourDebut === jourFin ? `${jourDebut}, de ${heureDe(debut)} à ${estMinuit(fin) ? 'minuit' : heureDe(fin)}`
    : `${de(jourDebut)} ${heureDe(debut)} à ${finLongue}`;
}
