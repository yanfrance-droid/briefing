import { useEffect, useState } from 'react';
import { lire, quand, type GenreJournal, type LigneJournal, type Probleme } from './api.ts';
import { Bloc } from './Champs.tsx';
import { Icone } from './icones.tsx';

type Filtre = 'tout' | 'erreurs' | GenreJournal;
const FILTRES: [Filtre, string, string][] = [
  ['tout', 'Tout', 'Rien pour l’instant.'], ['erreurs', 'Erreurs', 'Aucune erreur.'], ['sources', 'Sources', 'Aucune panne de source.'],
  ['systeme', 'Système', 'Rien pour l’instant.'], ['sauvegardes', 'Sauvegardes', 'Rien pour l’instant.'],
];
const PAR_PAGE = 20;
const dateHeure = (ms: number) => new Date(ms).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

/** État général, puis historique filtrable. */
export function Journal({ problemes, signaler }: { problemes: Probleme[] | null; signaler: (x: unknown) => void }) {
  const [lignes, setLignes] = useState<LigneJournal[] | null>(null);
  const [filtre, setFiltre] = useState<Filtre>('tout');
  const [montrees, setMontrees] = useState(PAR_PAGE);
  // `problemes` est relu chaque minute : le journal suit au même rythme.
  useEffect(() => { lire<LigneJournal[]>('journal/lignes').then(setLignes, signaler); }, [problemes]);
  const choisies = (lignes ?? []).filter((l) => filtre === 'tout' || (filtre === 'erreurs' ? !l.ok : l.genre === filtre));
  const n = problemes?.length ?? 0;
  return <>
    <Bloc>
      <div className="etat-general" role="status">
        <span className={`temoin ${!problemes ? '' : n ? 'panne' : 'ordre'}`}><Icone nom={!problemes ? 'actualiser' : n ? 'alerte' : 'lu'} /></span>
        <p><b>{!problemes ? 'Vérification…' : n ? `${n} problème${n > 1 ? 's' : ''} en cours` : 'Tout fonctionne'}</b>
          {problemes && !n && <small>Sources, vigilances, sauvegardes et disque</small>}</p></div>
      {n > 0 && <ul className="problemes">{problemes!.map((p) => <li key={p.titre}><b>{p.titre}</b>{p.detail && <small>{p.detail}</small>}</li>)}</ul>}
    </Bloc>
    <Bloc titre="Historique">
      <div className="filtres-journal" role="group" aria-label="Filtrer le journal">{FILTRES.map(([id, nom]) =>
        <button key={id} className="puce" aria-pressed={filtre === id} onClick={() => { setFiltre(id); setMontrees(PAR_PAGE); }}>{nom}</button>)}</div>
      {!lignes ? <p className="discret">Chargement…</p> : choisies.length ? <ul className="journal">{choisies.slice(0, montrees).map((l) => <li key={`${l.le}-${l.code}-${l.detail}`}>
        <span className={`temoin ${l.ok ? 'ordre' : 'panne'}`}><Icone nom={l.ok ? 'lu' : 'fermer'} /></span>
        <p><b>{l.titre}</b><small>{dateHeure(l.le)}{l.fois > 1 && ` · ${l.fois} fois, la première ${quand(l.depuis)}`}</small>{l.detail && <small>{l.detail}</small>}</p></li>)}</ul>
        : <p className="discret">{FILTRES.find(([id]) => id === filtre)![2]}</p>}
      {choisies.length > montrees && <button className="lien" onClick={() => setMontrees(montrees + PAR_PAGE)}>Voir plus</button>}
      {!!lignes?.length && <a className="secondaire" href="/api/journal" download>Télécharger le journal</a>}
      <p className="discret">Un raté isolé n’est pas noté : une source est en panne après 3 échecs de suite. Les 1 000 dernières lignes sont gardées.</p>
    </Bloc></>;
}
