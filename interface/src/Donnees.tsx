import { useEffect, useState } from 'react';
import { api, lire, quand, type ApercuImport, type EtatDonnees, type Reglages } from './api.ts';

const compte = (n: number, nom: string) => `${n} ${nom}${n > 1 ? 's' : ''}`;

function Sauvegardes({ signaler }: { signaler: (x: unknown) => void }) {
  const [etat, setEtat] = useState<EtatDonnees | null>(null);
  const [enCours, setEnCours] = useState(false);
  const charger = () => lire<EtatDonnees>('donnees').then(setEtat, signaler);
  useEffect(() => void charger(), []);
  const lancer = async () => {
    setEnCours(true);
    try {
      setEtat(await api<EtatDonnees>('POST', 'sauvegarde'));
    } catch (x) {
      signaler(x);
      await charger();
    }
    setEnCours(false);
  };
  return <><h3>Chaque nuit, sur la machine</h3>
    {etat && <p role="status">{etat.derniere
      ? <>Dernière sauvegarde : <b>{quand(etat.derniere)}</b>. {etat.nombre > 1 ? `${etat.nombre} gardées` : '1 gardée'} sur la machine.</>
      : 'Aucune sauvegarde pour l’instant.'}</p>}
    {etat?.probleme && <p className="erreur">{etat.probleme === 'echec'
      ? 'La dernière tentative a échoué. Vérifiez l’espace disque de la machine.' : 'Aucune sauvegarde depuis plus d’un jour.'}</p>}
    <button className="secondaire" disabled={enCours || !etat} onClick={() => void lancer()}>{enCours ? 'Sauvegarde…' : 'Sauvegarder maintenant'}</button>
    <p className="discret">Une copie complète est faite chaque nuit. Les 7 dernières sont gardées.</p></>;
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
    {a ? <div className="nouvelle">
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

export function Donnees(p: { signaler: (x: unknown) => void; importe: (r: Reglages) => void }) {
  return <><Sauvegardes signaler={p.signaler} />
    <h3>Exporter vers cet appareil</h3>
    <p className="discret">Réglages, sources, favoris et 👍 / 👎 dans un petit fichier, à garder hors de la machine. Il contient votre ville et vos goûts.</p>
    <a className="secondaire" href="/api/export" download>Exporter</a>
    <h3>Importer</h3>
    <Import {...p} /></>;
}
