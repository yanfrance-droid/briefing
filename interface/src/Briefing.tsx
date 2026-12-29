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
  aller: (jour: string) => void; voirTout: () => void; marquerLus: (ids: number[]) => void;
}) {
  const reste = sujets.flatMap((s) => (s.lu || s.id === null ? [] : [s.id]));
  return <>
    <ul className="liste">{sujets.map((s) => (
      <Carte key={s.articles[0]!.url} e={s} actions={actions} choisie={choisi !== null && choisi === String(s.id)} nouveau={s.nouveau} gout={s.gout} />))}</ul>
    <div className="etat fin"><h2>Tu es à jour</h2>
      <p>C’est tout pour ce briefing.</p>
      {reste.length > 0 && <button className="secondaire" onClick={() => marquerLus(reste)}><Icone nom="lu" />Tout marquer comme lu</button>}</div>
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
