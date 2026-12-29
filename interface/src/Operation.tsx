import { useEffect, useRef, useState } from 'react';
import { Icone } from './icones.tsx';

export interface Demande {
  titre: string;
  /** Question posée avant d'agir ; absente, l'action part aussitôt. */
  question?: string;
  bouton?: string;
  enCours: string;
  reussite: string;
  echec: string;
  /** Renvoie le détail affiché, et éventuellement une suite proposée. */
  action: () => Promise<{ detail: string; suite?: { texte: string; demande: Demande } }>;
}

type Etape = { nom: 'question' | 'enCours' } | { nom: 'reussite' | 'echec'; detail: string; suite?: { texte: string; demande: Demande } };

/** Fenêtre au centre : question, attente, puis réussite ou échec, jusqu'à ce qu'elle soit fermée. */
export function Operation({ demande, fermer, enchainer }: { demande: Demande; fermer: () => void; enchainer: (d: Demande) => void }) {
  const fenetre = useRef<HTMLDialogElement>(null);
  const [etape, setEtape] = useState<Etape>({ nom: demande.question ? 'question' : 'enCours' });
  const lancee = useRef(false);
  const lancer = async () => {
    if (lancee.current) return;
    lancee.current = true;
    setEtape({ nom: 'enCours' });
    try {
      setEtape({ nom: 'reussite', ...await demande.action() });
    } catch (x) {
      setEtape({ nom: 'echec', detail: (x as Error).message });
    }
  };
  useEffect(() => {
    fenetre.current?.showModal();
    if (!demande.question) void lancer();
  }, []);
  const fini = etape.nom === 'reussite' || etape.nom === 'echec';

  return <dialog ref={fenetre} className="operation" aria-labelledby="operation-titre" onClose={fermer}
    onCancel={(e) => { if (etape.nom === 'enCours') e.preventDefault(); }}>
    <div className={`sceau ${etape.nom}`}><Icone nom={etape.nom === 'reussite' ? 'lu' : etape.nom === 'echec' ? 'fermer' : etape.nom === 'enCours' ? 'actualiser' : 'sauvegarde'} /></div>
    <h2 id="operation-titre">{etape.nom === 'question' ? demande.titre : demande[etape.nom]}</h2>
    <div role="status">{etape.nom === 'question' ? <p>{demande.question}</p> : fini ? <p>{etape.detail}</p> : <p className="discret">Ne fermez pas l’application.</p>}</div>
    {etape.nom === 'question' && <div className="boutons">
      <button className="secondaire" onClick={() => fenetre.current?.close()}>Annuler</button>
      <button className="primaire" onClick={() => void lancer()}>{demande.bouton}</button></div>}
    {fini && <div className="boutons">
      {etape.suite && <button className="secondaire" onClick={() => enchainer(etape.suite!.demande)}>{etape.suite.texte}</button>}
      <button className="primaire" autoFocus onClick={() => fenetre.current?.close()}>Fermer</button></div>}
  </dialog>;
}
