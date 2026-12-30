import { useRef, type PointerEvent } from 'react';
import { quand, THEMES, type Evenement } from './api.ts';
import { Icone } from './icones.tsx';

export interface Actions {
  ouvrir(e: Evenement): void;
  lu(e: Evenement): void;
  favori(e: Evenement): void;
  avis(e: Evenement, valeur: -1 | 1): void;
}

const SEUIL = 90;

/** Raison de la présence d'un sujet, en une ligne. */
export function pourquoi(e: Evenement, gout = false): string {
  const n = e.medias.length;
  return [n > 1 ? `${n} médias` : `une seule source (${e.medias[0]})`, e.officiel && 'source officielle', `thème ${THEMES[e.theme]}`, e.motFavori && `mot-clé « ${e.motFavori} »`, gout && 'selon vos goûts']
    .filter(Boolean).join(', ');
}

/** Glissement horizontal au doigt ; le défilement vertical reste celui du navigateur. */
function useGlissement(droite: (() => void) | null, gauche: () => void) {
  const depart = useRef<{ x: number; y: number; actif: boolean } | null>(null);
  const placer = (cible: HTMLElement, dx: number) => {
    cible.style.setProperty('--dx', `${dx}px`);
    cible.dataset.sens = dx > 8 ? 'droite' : dx < -8 ? 'gauche' : '';
    cible.dataset.pret = String(Math.abs(dx) >= SEUIL);
  };
  const finir = (e: PointerEvent<HTMLElement>, valider: boolean) => {
    const d = depart.current;
    depart.current = null;
    if (!d?.actif) return;
    const dx = e.clientX - d.x;
    placer(e.currentTarget, 0);
    if (!valider) return;
    if (dx >= SEUIL) droite?.();
    else if (dx <= -SEUIL) gauche();
  };
  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      // Les bords sont laissés au geste « retour » du téléphone.
      if (e.pointerType === 'mouse' || e.clientX < 24 || e.clientX > innerWidth - 24) return;
      depart.current = { x: e.clientX, y: e.clientY, actif: false };
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const d = depart.current;
      if (!d) return;
      const dx = e.clientX - d.x;
      if (!d.actif) {
        if (Math.abs(e.clientY - d.y) > 12) depart.current = null;
        else if (Math.abs(dx) > 12) {
          d.actif = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        return;
      }
      placer(e.currentTarget, droite ? dx : Math.min(0, dx));
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => finir(e, true),
    onPointerCancel: (e: PointerEvent<HTMLElement>) => finir(e, false),
  };
}

export function BoutonsAction({ e, actions }: { e: Evenement; actions: Actions }) {
  const vivant = e.id !== null;
  return (
    <div className="actions">
      {vivant && <>
        <button className="rond" aria-label="Moins de sujets comme celui-ci" title="Moins de sujets comme celui-ci"
          aria-pressed={e.avis === -1} onClick={() => actions.avis(e, -1)}><Icone nom="moins" plein={e.avis === -1} /></button>
        <button className="rond" aria-label="Plus de sujets comme celui-ci" title="Plus de sujets comme celui-ci"
          aria-pressed={e.avis === 1} onClick={() => actions.avis(e, 1)}><Icone nom="plus" plein={e.avis === 1} /></button>
      </>}
      <button className="rond" aria-label="Favori" title="Favori (F)" aria-pressed={e.favori !== null}
        onClick={() => actions.favori(e)}><Icone nom="favori" plein={e.favori !== null} /></button>
      {vivant && <button className="bouton-lu" title="Lu ou non lu (L)" onClick={() => actions.lu(e)}>
        <Icone nom="lu" />{e.lu ? 'Non lu' : 'Lu'}</button>}
    </div>
  );
}

/** Ce sur quoi repose un sujet : organisme officiel, plusieurs médias, ou un seul. */
export function Confiance({ e }: { e: Evenement }) {
  const n = e.medias.length;
  const plusieurs = n > 1 && `${n} médias`;
  return <b className={`confiance ${e.officiel ? 'officiel' : n > 1 ? 'recoupe' : 'seul'}`}>
    {e.officiel ? ['Officiel', plusieurs].filter(Boolean).join(', ') : plusieurs || 'Une seule source'}</b>;
}

export function Medias({ e }: { e: Evenement }) {
  const [premiers, reste] = [e.medias.slice(0, 3), e.medias.length - 3];
  return <p className="medias"><Confiance e={e} />{' · '}
    {premiers.join(', ')}{reste > 0 && ` et ${reste} autre${reste > 1 ? 's' : ''}`}</p>;
}

export function Entete({ e, nouveau }: { e: Evenement; nouveau?: boolean }) {
  return <p className="entete"><span className={`theme theme-${e.theme}`}>{THEMES[e.theme]}</span>
    <span>{quand(e.date)}</span>
    {nouveau && <span className="badge">Nouveau</span>}
    {e.misAJour && <span className="badge">Mis à jour</span>}
    {e.pub && <span className="badge doux">{e.pub}</span>}
    {e.motFavori && <span className="badge doux">{e.motFavori}</span>}</p>;
}

export function Carte({ e, actions, choisie, nouveau, gout, griser }: {
  e: Evenement; actions: Actions; choisie: boolean; griser?: boolean; nouveau?: boolean; gout?: boolean;
}) {
  const briefing = nouveau !== undefined;
  const gestes = useGlissement(e.id === null ? null : () => actions.lu(e), () => actions.favori(e));
  return (
    <li className="glissiere">
      <span className="geste geste-lu"><Icone nom="lu" />{e.lu ? 'Non lu' : 'Lu'}</span>
      <span className="geste geste-favori">{e.favori !== null ? 'Retirer' : 'Favori'}<Icone nom="favori" /></span>
      <article className="carte" data-carte={e.id ?? `f${e.favori}`} data-choisie={choisie}
        data-lu={!!griser && e.lu} {...gestes}>
        <Entete e={e} nouveau={nouveau} />
        <h2><button className="titre" onClick={() => actions.ouvrir(e)}>{e.titre}</button></h2>
        {e.chapo && <p className="chapo">{e.chapo}</p>}
        {briefing ? <p className="medias">Pourquoi : {pourquoi(e, gout)}</p> : <Medias e={e} />}
        <BoutonsAction e={e} actions={actions} />
      </article>
    </li>
  );
}
