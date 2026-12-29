import { useState } from 'react';
import { quand, type Alerte } from './api.ts';
import { Icone } from './icones.tsx';
import { periode } from './periode.ts';

const COULEURS = { 1: 'jaune', 2: 'orange', 3: 'rouge' } as const;

const precision = (a: Alerte) => [a.lieu, a.detail, a.type === 'actu' ? quand(a.debut!) : a.type === 'test' ? '' : periode(a.debut, a.fin)]
  .filter(Boolean).join(' · ');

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
        <p className="alerte-genre">{a.type === 'actu' ? 'Info urgente' : a.type === 'test' ? 'Test' : `Vigilance ${COULEURS[a.niveau]}`}</p>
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
