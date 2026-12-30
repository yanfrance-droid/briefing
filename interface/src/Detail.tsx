import { useEffect, useRef, useState } from 'react';
import { lire, quand, type Alerte, type Evenement, type EvenementDetail } from './api.ts';
import { Rappel } from './Bandeau.tsx';
import { BoutonsAction, Entete, pourquoi, type Actions } from './Carte.tsx';
import { Icone } from './icones.tsx';
import { Lire } from './Lire.tsx';

export function Detail({ e, actions, fermer, alertes, voirAlertes }: {
  e: Evenement; actions: Actions; fermer: () => void; alertes: Alerte[]; voirAlertes: () => void;
}) {
  // Un favori porte sa propre copie : rien à demander au serveur.
  const copie = 'articles' in e ? (e as EvenementDetail).articles : null;
  const [articles, setArticles] = useState(copie);
  const [erreur, setErreur] = useState('');
  const panneau = useRef<HTMLElement>(null);

  useEffect(() => {
    panneau.current?.focus({ preventScroll: true });
    if (copie) return;
    let actuel = true;
    lire<EvenementDetail>(`evenements/${e.id}`).then(
      (d) => actuel && setArticles(d.articles), (x: Error) => actuel && setErreur(x.message));
    return () => { actuel = false; };
  }, []);

  return (
    <section className="detail" ref={panneau} tabIndex={-1} aria-label="Détail du sujet">
      <Rappel alertes={alertes} voir={voirAlertes} />
      <div className="detail-texte">
        <Entete e={e} />
        <h1>{e.titre}</h1>
        <p className="medias raison">Pourquoi je vois ça : {pourquoi(e, 'gout' in e && e.gout === true)}</p>
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        {!articles && !erreur && <p className="discret">Chargement…</p>}
        <ol className="articles">
          {articles?.map((a) => (
            <li key={a.url}>
              <p className="entete"><b>{a.source}</b>{a.reseau && <span>{a.reseau}</span>}<span>{quand(a.publieLe)}</span></p>
              {a.titre !== e.titre && <h2>{a.titre}</h2>}
              {a.chapo ? <p>{a.chapo}</p> : <p className="discret">{a.reseau ? 'Message sans autre texte.' : 'Ce média ne fournit pas de résumé.'}</p>}
              <Lire url={a.url} message={!!a.reseau && /\/post\/|\/@[^/]+\/\d+$/.test(a.url)} />
            </li>
          ))}
        </ol>
      </div>
      <div className="detail-barre">
        <button className="bouton-retour" onClick={fermer}><Icone nom="retour" />Retour</button>
        <BoutonsAction e={e} actions={actions} />
      </div>
    </section>
  );
}
