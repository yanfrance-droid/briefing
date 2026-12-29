import { useEffect, useState } from 'react';
import { api, lire, type ApercuImport, type EtatDonnees, type Origine, type Reglages, type SauvegardeVue } from './api.ts';
import { Bascule, Bloc, Segments } from './Champs.tsx';
import { Icone } from './icones.tsx';

const compte = (n: number, nom: string) => `${n} ${nom}${n > 1 ? 's' : ''}`;

type Signaler = (x: unknown) => void;
interface Props { reglages: Reglages; modifier: (m: Partial<Reglages>) => Promise<void>; signaler: Signaler; importe: (r: Reglages) => void }

const ORIGINES: Record<Origine, string> = {
  auto: 'Automatique', manuelle: 'Manuelle', 'mise-a-jour': 'Avant une mise à jour', import: 'Avant un import',
  restauration: 'Avant une restauration', autre: 'Autre',
};
const JOURS: [number, string][] = [[1, 'Lundi'], [2, 'Mardi'], [3, 'Mercredi'], [4, 'Jeudi'], [5, 'Vendredi'], [6, 'Samedi'], [0, 'Dimanche']];
const VISIBLES = 5;

const poids = (octets: number) => (octets < 1e6 ? `${Math.max(1, Math.round(octets / 1e3))} Ko`
  : `${(octets / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`);
const dateHeure = (ms: number) => new Date(ms).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

function Planification({ reglages, modifier }: Pick<Props, 'reglages' | 'modifier'>) {
  return <Bloc titre="Sauvegarde automatique">
    <Bascule nom="Activée" aide="Copie complète, sans arrêter l’application" valeur={reglages.sauvegardeAuto} changer={(sauvegardeAuto) => void modifier({ sauvegardeAuto })} />
    {reglages.sauvegardeAuto && <>
      <Segments nom="Fréquence" valeur={reglages.sauvegardeFrequence} changer={(sauvegardeFrequence) => void modifier({ sauvegardeFrequence })}
        options={[['jour', 'Chaque jour'], ['semaine', 'Chaque semaine']]} />
      <div className="cote-a-cote">
        {reglages.sauvegardeFrequence === 'semaine' && <label>Jour<select value={reglages.sauvegardeJour}
          onChange={(e) => void modifier({ sauvegardeJour: Number(e.target.value) })}>{JOURS.map(([n, nom]) => <option key={n} value={n}>{nom}</option>)}</select></label>}
        <label>Heure<input type="time" value={reglages.sauvegardeHeure} onChange={(e) => e.target.value && void modifier({ sauvegardeHeure: e.target.value })} /></label>
      </div>
      <Segments nom="Nombre à garder" valeur={reglages.sauvegardesGardees} changer={(sauvegardesGardees) => void modifier({ sauvegardesGardees })}
        options={[[3, '3'], [7, '7'], [14, '14'], [30, '30']]} />
      <p className="discret">Les plus anciennes sont effacées après chaque sauvegarde automatique. Si la machine est éteinte à l’heure prévue, la copie est faite au redémarrage.</p></>}
  </Bloc>;
}

function Sauvegardes({ reglages, modifier, signaler, importe }: Props) {
  const [etat, setEtat] = useState<EtatDonnees | null>(null);
  const [enCours, setEnCours] = useState('');
  const [toutes, setToutes] = useState(false);
  const [bilan, setBilan] = useState<{ texte: string; annuler?: string } | null>(null);
  const charger = () => lire<EtatDonnees>('donnees').then(setEtat, signaler);
  useEffect(() => {
    void charger();
    const minuterie = setInterval(() => document.visibilityState === 'visible' && lire<EtatDonnees>('donnees').then(setEtat, () => {}), 30_000);
    return () => clearInterval(minuterie);
  }, []);
  const executer = async (nom: string, action: () => Promise<void>) => {
    setEnCours(nom);
    setBilan(null);
    try {
      await action();
    } catch (x) {
      signaler(x);
      await charger();
    }
    setEnCours('');
  };
  const sauvegarder = () => executer('nouvelle', async () => {
    setEtat(await api<EtatDonnees>('POST', 'sauvegarde'));
    setBilan({ texte: 'Sauvegarde terminée.' });
  });
  const restaurer = (nom: string, annulation = false) => executer(nom, async () => {
    const r = await api<{ etat: EtatDonnees; reglages: Reglages }>('POST', `sauvegardes/${nom}/restaurer`);
    setEtat(r.etat);
    importe(r.reglages);
    setBilan(annulation ? { texte: 'Restauration annulée.' }
      : { texte: 'Restauration terminée.', annuler: r.etat.sauvegardes.find((s) => s.origine === 'restauration')?.nom });
  });
  const demander = (s: SauvegardeVue) => {
    if (confirm(`Revenir à l’état du ${dateHeure(s.le)} ?\n\nCe qui a changé depuis sera remplacé. L’état actuel est copié avant, pour pouvoir annuler.`)) void restaurer(s.nom);
  };
  const supprimer = (s: SauvegardeVue) => {
    if (confirm(`Supprimer définitivement la sauvegarde du ${dateHeure(s.le)} ?`)) {
      void executer(s.nom, async () => setEtat(await api<EtatDonnees>('DELETE', `sauvegardes/${s.nom}`)));
    }
  };
  const copies = etat?.sauvegardes ?? [];
  const derniere = copies.find((s) => s.origine === 'auto' || s.origine === 'manuelle');
  return <>
    <Bloc>
      <div className={`bilan-sauvegarde ${etat?.probleme ? 'erreur' : ''}`}><Icone nom={etat?.probleme ? 'alerte' : 'sauvegarde'} />
        <p>{!etat ? 'Chargement…' : derniere ? <><b>Dernière sauvegarde</b><br />{dateHeure(derniere.le)}</> : <b>Aucune sauvegarde pour l’instant</b>}
          {etat?.probleme && <><br />{etat.probleme === 'echec' ? 'La dernière tentative a échoué. Vérifiez l’espace disque de la machine.' : 'La sauvegarde automatique a pris du retard.'}</>}</p></div>
      <button className="primaire" disabled={enCours !== '' || !etat} onClick={() => void sauvegarder()}>{enCours === 'nouvelle' ? 'Sauvegarde…' : 'Sauvegarder maintenant'}</button>
      {bilan && <p role="status">{bilan.texte}{bilan.annuler && <> <button className="lien" onClick={() => void restaurer(bilan.annuler!, true)}>Annuler</button></>}</p>}
    </Bloc>
    <Planification reglages={reglages} modifier={modifier} />
    <Bloc titre="Mes sauvegardes" aide={copies.length ? `${copies.length} sur la machine, ${poids(copies.reduce((n, s) => n + s.taille, 0))}` : undefined}>
      {copies.length ? <div className="sources">{(toutes ? copies : copies.slice(0, VISIBLES)).map((s) => <details key={s.nom} name="sauvegardes">
        <summary><span>{dateHeure(s.le)}<small>{ORIGINES[s.origine]} · {poids(s.taille)}</small></span><Icone nom="bas" /></summary>
        <div className="boutons">
          <button className="secondaire" disabled={enCours !== ''} onClick={() => demander(s)}>{enCours === s.nom ? 'En cours…' : 'Restaurer'}</button>
          <a className="secondaire" href={`/api/sauvegardes/${s.nom}`} download>Télécharger</a>
          <button className="danger" disabled={enCours !== ''} onClick={() => supprimer(s)}>Supprimer</button></div></details>)}</div>
        : <p className="discret">Aucune pour l’instant.</p>}
      {copies.length > VISIBLES && <button className="lien" onClick={() => setToutes(!toutes)}>{toutes ? 'Afficher moins' : `Voir les ${copies.length} sauvegardes`}</button>}
      {etat && <p className="discret">Dossier : <code>{etat.dossier}</code>. Celles que vous faites vous-même sont gardées jusqu’à leur suppression.</p>}
    </Bloc></>;
}

function Import({ signaler, importe }: { signaler: (x: unknown) => void; importe: (r: Reglages) => void }) {
  const [fichier, setFichier] = useState<{ contenu: unknown; apercu: ApercuImport } | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [bilan, setBilan] = useState('');
  const executer = async (action: () => Promise<void>) => {
    setEnCours(true);
    await action().catch(signaler);
    setEnCours(false);
  };
  const choisir = (f: File) => executer(async () => {
    setBilan('');
    setFichier(null);
    let contenu: unknown;
    try {
      contenu = JSON.parse(await f.text());
    } catch {
      throw new Error('Ce fichier n’est pas un export de Briefing.');
    }
    setFichier({ contenu, apercu: await api<ApercuImport>('POST', 'import/essai', contenu) });
  });
  const importer = () => executer(async () => {
    const r = await api<{ ecartees: string[]; reglages: Reglages }>('POST', 'import', fichier!.contenu);
    setFichier(null);
    setBilan(r.ecartees.length ? `Import terminé, sauf ces sources, dont le site ne répond pas : ${r.ecartees.join(', ')}.` : 'Import terminé.');
    importe(r.reglages);
  });
  const a = fichier?.apercu;
  return <>
    {a ? <div className="import">
      <p>Export du <b>{new Date(a.exporteLe).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</b>. Cet import va :</p>
      <ul className="apercu"><li>remplacer vos réglages, votre ville et vos mots-clés ;</li>
        <li>ajouter {compte(a.sources, 'source')}, {compte(a.favoris, 'favori')} et {a.avis} avis.</li></ul>
      {a.conservationReduite && <p className="erreur">Les articles de plus de {a.conservationReduite} jours seront supprimés : la durée de conservation de ce fichier est plus courte.</p>}
      <p className="discret">Une sauvegarde est faite juste avant.</p>
      <button className="primaire" disabled={enCours} onClick={() => void importer()}>{enCours ? 'Import…' : 'Importer'}</button>
      <button className="secondaire" disabled={enCours} onClick={() => setFichier(null)}>Annuler</button></div>
      : <label>Choisir un fichier exporté<small>Rien n’est modifié avant votre confirmation</small>
        <input type="file" accept=".json,application/json" disabled={enCours} onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void choisir(f);
        }} /></label>}
    {bilan && <p role="status">{bilan}</p>}</>;
}

export function Donnees(p: Props) {
  return <><Sauvegardes {...p} />
    <Bloc titre="Changer de machine" aide="Réglages, sources, favoris et 👍 / 👎 dans un petit fichier">
      <a className="secondaire" href="/api/export" download>Exporter</a>
      <Import signaler={p.signaler} importe={p.importe} />
      <p className="discret">Ce fichier contient votre ville et vos goûts : gardez-le pour vous.</p>
    </Bloc></>;
}
