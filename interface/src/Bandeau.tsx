import { useState } from 'react';
import { quand, type Alerte, type Alertes } from './api.ts';
import { Icone } from './icones.tsx';
import { periode } from './periode.ts';

const COULEURS = { 1: 'jaune', 2: 'orange', 3: 'rouge' } as const;

const precision = (a: Alerte) => [a.lieu, a.detail, a.type === 'actu' ? quand(a.debut!) : a.type === 'test' ? '' : periode(a.debut, a.fin)]
  .filter(Boolean).join(' · ');

const genre = (a: Alerte) => (a.type === 'actu' ? (a.niveau === 3 ? 'Info urgente' : 'Actualité importante')
  : a.type === 'test' ? 'Test' : `Vigilance ${COULEURS[a.niveau]}`);

/** Rappel sur une ligne pendant la lecture d'un article, qui recouvre les bandeaux sur téléphone et tablette. */
export function Rappel({ alertes, voir }: { alertes: Alerte[]; voir: () => void }) {
  const [premiere, ...autres] = alertes.filter((a) => a.niveau > 1);
  return <div className="rappel" role="status">{premiere && <button className={`alerte-${COULEURS[premiere.niveau]}`} onClick={voir}>
    <Icone nom="alerte" /><span><b>{genre(premiere)}</b> {premiere.titre}</span>{autres.length > 0 && <small>+ {autres.length}</small>}</button>}</div>;
}

/** Sans réponse complète des services officiels, l'absence de bandeau ne veut rien dire : l'écran doit le dire. */
export function NonVerifiees({ muets, incertains, serveurDepuis }: { muets: Alertes['muets']; incertains: Alertes['incertains']; serveurDepuis: number | null }) {
  if (serveurDepuis !== null) return <p className="non-verifiees" role="status"><b>Alertes non vérifiées</b> Serveur injoignable, {serveurDepuis ? `dernière vérification ${quand(serveurDepuis)}` : 'aucune vérification depuis l’ouverture'}.</p>;
  const lignes = [...muets.map(({ service, depuis }) => ({ service, raison: depuis ? `Dernière réponse ${quand(depuis)}.` : 'Aucune réponse.' })),
    ...incertains.map(({ service, cours }) => ({ service, raison: cours ? `${service === 'meteo' ? 'Zone inconnue' : 'Rivière non située ou niveau illisible'} : ${cours}.` : 'Une partie des bulletins est illisible.' }))];
  return lignes.map(({ service, raison }) => <p key={service} className="non-verifiees" role="status">
    <b>{service === 'meteo' ? 'Vigilance météo' : 'Vigilance crues'} non vérifiée</b> {raison}{' '}
    <a href={service === 'meteo' ? 'https://vigilance.meteofrance.fr/' : 'https://www.vigicrues.gouv.fr/'} target="_blank" rel="noreferrer">Voir le site officiel</a></p>);
}

/** Alertes orange et rouges, en haut de chaque écran. */
export function Bandeau({ alertes, masquer, lire }: { alertes: Alerte[]; masquer: (a: Alerte) => void; lire: (a: Alerte) => void }) {
  const [toutes, setToutes] = useState(false);
  const graves = alertes.filter((a) => a.niveau > 1);
  if (!graves.length) return null;
  const montrees = toutes ? graves : graves.slice(0, 2);
  return <section className="alertes" aria-label="Alertes" aria-live="polite">
    {montrees.map((a) => <article key={a.cle} className={`alerte alerte-${COULEURS[a.niveau]}`}>
      <Icone nom="alerte" />
      <div>
        <p className="alerte-genre">{genre(a)}</p>
        <h2>{a.titre}</h2>
        <p>{precision(a)}</p>
        <div className="alerte-pied">
        {a.conseil && <details><summary>Consignes</summary><p>{a.conseil}</p></details>}
        {a.url && <a href={a.url} target="_blank" rel="noreferrer">Site officiel<Icone nom="externe" /></a>}
        {a.evenement !== null && <button className="alerte-lien" onClick={() => lire(a)}>Voir les articles</button>}
        </div>
      </div>
      <button className="rond" aria-label={`Masquer l’alerte ${a.titre}`} onClick={() => masquer(a)}><Icone nom="fermer" /></button>
    </article>)}
    {graves.length > montrees.length && <button className="secondaire large" onClick={() => setToutes(true)}>
      Voir {graves.length - montrees.length} autre{graves.length > 3 ? 's' : ''} alerte{graves.length > 3 ? 's' : ''}</button>}
  </section>;
}

/** Vigilance jaune : une ligne discrète, dans le briefing seulement. */
export function Jaunes({ alertes }: { alertes: Alerte[] }) {
  const jaunes = alertes.filter((a) => a.niveau === 1);
  if (!jaunes.length) return null;
  return <ul className="jaunes">{jaunes.map((a) => <li key={a.cle}>
    <a href={a.url!} target="_blank" rel="noreferrer"><b>Vigilance jaune</b> {a.titre} · {precision(a)}</a></li>)}</ul>;
}
