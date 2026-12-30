import { useState } from 'react';
import { type Briefing, type FaitPasse, type SujetBriefing } from './api.ts';
import { Carte, type Actions } from './Carte.tsx';
import { Icone } from './icones.tsx';
import { Lire } from './Lire.tsx';

export const jourLong = (jour: string, annee = false) => new Date(`${jour}T12:00`).toLocaleDateString('fr-FR',
  { weekday: annee ? undefined : 'long', day: 'numeric', month: 'long', year: annee ? 'numeric' : undefined });

function Fait({ f }: { f: FaitPasse }) {
  return <li><p className="entete"><span className={`theme theme-${f.zone}`}>{f.zone === 'monde' ? 'Monde' : 'France'}</span></p>
    <p className="fait">{f.titre}</p><Lire url={f.url} /></li>;
}

export function PageBriefing({ briefing, sujets, actions, choisi, aller, voirTout, marquerLus }: {
  briefing: Briefing; sujets: SujetBriefing[]; actions: Actions; choisi: string | null;
  aller: (jour: string) => void; voirTout: () => void; marquerLus: () => void;
}) {
  const [lusVisibles, setLusVisibles] = useState(false);
  const lus = sujets.filter((s) => s.lu);
  const liste = (choix: SujetBriefing[]) => <ul className="liste">{choix.map((s) => (
    <Carte key={s.articles[0]!.url} e={s} actions={actions} choisie={choisi !== null && choisi === String(s.id)} nouveau={s.nouveau} gout={s.gout} griser />))}</ul>;
  return <>
    {liste(sujets.filter((s) => !s.lu))}
    <div className="etat fin"><h2>Vous êtes à jour</h2>
      <p>C’est tout pour ce briefing.</p>
      {sujets.some((s) => !s.lu && s.id !== null) && <button className="secondaire" onClick={marquerLus}><Icone nom="lu" />Tout marquer comme lu</button>}
      {lus.length > 0 && <p><button className="lien" aria-expanded={lusVisibles} onClick={() => setLusVisibles(!lusVisibles)}>
        {lusVisibles ? 'Masquer les sujets lus' : lus.length > 1 ? `Voir les ${lus.length} sujets lus` : 'Voir le sujet lu'}</button></p>}</div>
    {lusVisibles && liste(lus)}
    {briefing.unAn && briefing.unAn.faits.length > 0 && <section className="un-an">
      <h2>Il y a un an</h2>
      <p className="discret">{jourLong(briefing.unAn.jour, true)} · d’après {briefing.unAn.source}</p>
      <ul>{briefing.unAn.faits.map((f) => <Fait key={f.url} f={f} />)}</ul></section>}
    <button className="secondaire large" onClick={voirTout}>Voir toutes les actualités</button>
    <div className="jours">
      {briefing.precedent && <button className="secondaire" onClick={() => aller(briefing.precedent!)}><Icone nom="retour" />{jourLong(briefing.precedent)}</button>}
      {briefing.suivant && <button className="secondaire suivant" onClick={() => aller(briefing.suivant!)}>{jourLong(briefing.suivant)}<Icone nom="retour" /></button>}
    </div>
  </>;
}
