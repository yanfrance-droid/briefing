import { useEffect, useRef } from 'react';
import { Icone } from './icones.tsx';

/** Distance du doigt à partir de laquelle relâcher actualise. */
const SEUIL = 110;
/** Le geste ne part pas d'une fenêtre, du sujet ouvert, des menus ni d'un champ. */
const EXCLUS = 'dialog, .detail, .bas, .message, input, select, textarea';

/** Tirer la liste vers le bas pour l'actualiser : une flèche suit le doigt, puis tourne pendant le chargement. */
export function Tirage({ actif, enCours, lancer }: { actif: boolean; enCours: boolean; lancer: () => void }) {
  const fleche = useRef<HTMLDivElement>(null);
  const derniers = useRef({ actif, enCours, lancer });
  derniers.current = { actif, enCours, lancer };

  useEffect(() => {
    let depart: { x: number; y: number; tire: boolean } | null = null;
    let distance = 0;
    const placer = (d: number) => {
      distance = d;
      const f = fleche.current!;
      f.dataset.tire = String(d > 0);
      f.dataset.pret = String(d >= SEUIL);
      // La flèche avance moins vite que le doigt, et s'arrête.
      f.style.setProperty('--tire', `${Math.min(d, SEUIL * 1.3) / 2}px`);
      f.style.setProperty('--tour', `${Math.min(d, SEUIL) * 2.5}deg`);
    };
    const poser = (e: TouchEvent) => {
      const { actif: permis, enCours: occupe } = derniers.current;
      const libre = permis && !occupe && e.touches.length === 1 && scrollY <= 0 && !(e.target as Element).closest?.(EXCLUS);
      depart = libre ? { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY, tire: false } : null;
      if (distance) placer(0);
    };
    const bouger = (e: TouchEvent) => {
      if (!depart) return;
      const dx = e.touches[0]!.clientX - depart.x;
      const dy = e.touches[0]!.clientY - depart.y;
      if (!depart.tire) {
        if (!dx && !dy) return;
        // Vers le haut, on fait défiler ; sur le côté, on glisse une carte.
        if (e.touches.length > 1 || scrollY > 0 || dy <= Math.abs(dx)) return void (depart = null);
        depart.tire = true;
      }
      if (e.cancelable) e.preventDefault();
      placer(Math.max(0, dy));
    };
    const lacher = () => {
      const pret = depart?.tire && distance >= SEUIL;
      depart = null;
      if (distance) placer(0);
      if (pret) derniers.current.lancer();
    };
    const abandonner = () => {
      depart = null;
      if (distance) placer(0);
    };
    document.addEventListener('touchstart', poser, { passive: true });
    // Non passif : sans cela, le navigateur rechargerait toute la page.
    document.addEventListener('touchmove', bouger, { passive: false });
    document.addEventListener('touchend', lacher);
    document.addEventListener('touchcancel', abandonner);
    return () => {
      document.removeEventListener('touchstart', poser);
      document.removeEventListener('touchmove', bouger);
      document.removeEventListener('touchend', lacher);
      document.removeEventListener('touchcancel', abandonner);
    };
  }, []);

  return <div ref={fleche} className="tirage" aria-hidden="true" data-en-cours={enCours}><Icone nom="actualiser" /></div>;
}
