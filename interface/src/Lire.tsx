import { useState } from 'react';
import { api, Passagere, type Lecture } from './api.ts';
import { Icone } from './icones.tsx';

/** Texte de l'article, chargé seulement à la demande. Un message de réseau social est déjà affiché en entier. */
export function Lire({ url, message = false }: { url: string; message?: boolean }) {
  const [lecture, setLecture] = useState<Lecture | null>(null);
  const [etat, setEtat] = useState<'ferme' | 'charge' | 'ouvert'>('ferme');
  const [erreur, setErreur] = useState<Error | null>(null);

  const basculer = async () => {
    if (etat === 'ouvert') return setEtat('ferme');
    if (lecture) return setEtat('ouvert');
    setEtat('charge');
    setErreur(null);
    try {
      setLecture(await api<Lecture>('POST', 'lecture', { url }));
      setEtat('ouvert');
    } catch (x) {
      setErreur(x as Error);
      setEtat('ferme');
    }
  };

  return <>
    {erreur && <p className="discret" role="status">{erreur.message}</p>}
    {etat === 'ouvert' && lecture && <div className="lecture">
      <p className="discret">{lecture.minutes} min de lecture</p>
      {lecture.blocs.map((b, i) => b.type === 'titre' ? <h3 key={i}>{b.texte}</h3>
        : b.type === 'citation' ? <blockquote key={i}>{b.texte}</blockquote>
          : <p key={i} className={b.type === 'liste' ? 'puce-texte' : undefined}>{b.texte}</p>)}
      {lecture.partiel && <p className="discret">Le site ne donne que le début de cet article.</p>}
    </div>}
    <p className="liens">
      {(!erreur || erreur instanceof Passagere) && !message && <button className="secondaire" disabled={etat === 'charge'} aria-expanded={etat === 'ouvert'} onClick={() => void basculer()}>
        {etat === 'charge' ? 'Chargement…' : etat === 'ouvert' ? 'Replier' : erreur ? 'Réessayer' : 'Lire ici'}</button>}
      <a href={url} target="_blank" rel="noreferrer">Ouvrir sur le site<Icone nom="externe" /></a>
    </p>
  </>;
}
