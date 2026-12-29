import { useEffect, useState } from 'react';
import { api, lire, quand, type ApercuImport, type Controle, type EtatDonnees, type LigneJournal, type Origine, type Reglages, type SauvegardeVue } from './api.ts';
import { Bascule, Bloc, Segments } from './Champs.tsx';
import { Icone } from './icones.tsx';
import { Operation, type Demande } from './Operation.tsx';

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
  const [toutes, setToutes] = useState(false);
  const [demande, setDemande] = useState<Demande | null>(null);
  const charger = () => lire<EtatDonnees>('donnees').then(setEtat, signaler);
  useEffect(() => {
    void charger();
    const minuterie = setInterval(() => document.visibilityState === 'visible' && lire<EtatDonnees>('donnees').then(setEtat, () => {}), 30_000);
    return () => clearInterval(minuterie);
  }, []);
  // Le journal et la liste changent aussi après un échec.
  const envoyer = async <T extends { etat: EtatDonnees }>(methode: string, chemin: string): Promise<T> => {
    try {
      const r = await api<T>(methode, chemin);
      setEtat(r.etat);
      return r;
    } catch (x) {
      void charger();
      throw x;
    }
  };
  type Fait = { detail: string; etat: EtatDonnees; reglages: Reglages };
  const sauvegarder = () => setDemande({
    titre: 'Sauvegarde', enCours: 'Sauvegarde en cours…', reussite: 'Sauvegarde réussie', echec: 'Échec de la sauvegarde',
    action: async () => ({ detail: `Copie contrôlée : ${(await envoyer<Fait>('POST', 'sauvegarde')).detail}.` }),
  });
  const restauration = (nom: string, le: number, annulation = false): Demande => ({
    titre: 'Restaurer cette sauvegarde ?', bouton: 'Restaurer',
    ...(!annulation && { question: `Briefing reviendra à l’état du ${dateHeure(le)}. L’état actuel est copié avant, pour pouvoir annuler.` }),
    enCours: 'Restauration en cours…', reussite: annulation ? 'Restauration annulée' : 'Restauration réussie', echec: 'Échec de la restauration',
    action: async () => {
      const r = await envoyer<Fait>('POST', `sauvegardes/${nom}/restaurer`).catch((x: Error) => {
        // Sans réponse du serveur, le résultat est inconnu : ne pas affirmer que rien n'a changé.
        throw new Error(x.message.startsWith('Serveur injoignable') ? `${x.message} Le journal dira si la restauration a eu lieu.`
          : `${x.message} L’état d’avant est conservé.`);
      });
      importe(r.reglages);
      const avant = r.etat.sauvegardes.find((s) => s.origine === 'restauration');
      return { detail: `${r.detail}. Contenu contrôlé.`,
        ...(!annulation && avant && { suite: { texte: 'Annuler la restauration', demande: restauration(avant.nom, avant.le, true) } }) };
    },
  });
  const verifier = (s: SauvegardeVue) => setDemande({
    titre: 'Vérification', enCours: 'Vérification en cours…', reussite: 'Sauvegarde en bon état', echec: 'Sauvegarde abîmée',
    action: async () => {
      const { controle } = await envoyer<{ controle: Controle; etat: EtatDonnees }>('POST', `sauvegardes/${s.nom}/verifier`);
      if (!controle.ok) throw new Error(`Ne comptez pas sur cette copie : ${controle.detail}.`);
      return { detail: `Elle contient ${controle.detail}.` };
    },
  });
  const supprimer = (s: SauvegardeVue) => setDemande({
    titre: 'Supprimer cette sauvegarde ?', question: `Celle du ${dateHeure(s.le)} sera effacée définitivement.`, bouton: 'Supprimer',
    enCours: 'Suppression…', reussite: 'Sauvegarde supprimée', echec: 'Échec de la suppression',
    action: async () => {
      await envoyer('DELETE', `sauvegardes/${s.nom}`);
      return { detail: `Celle du ${dateHeure(s.le)} a été effacée.` };
    },
  });
  const copies = etat?.sauvegardes ?? [];
  const derniere = copies.find((s) => s.origine === 'auto' || s.origine === 'manuelle');
  return <>
    {demande && <Operation key={demande.reussite} demande={demande} fermer={() => setDemande(null)} enchainer={setDemande} />}
    <Bloc>
      <div className={`bilan-sauvegarde ${etat?.probleme ? 'erreur' : ''}`}><Icone nom={etat?.probleme ? 'alerte' : 'sauvegarde'} />
        <p>{!etat ? 'Chargement…' : derniere ? <><b>Dernière sauvegarde</b><br />{dateHeure(derniere.le)}{derniere.controle?.ok && ', contrôlée'}</> : <b>Aucune sauvegarde pour l’instant</b>}
          {etat?.probleme && <><br />{etat.probleme === 'echec' ? 'La dernière tentative a échoué. Vérifiez l’espace disque de la machine.' : 'La sauvegarde automatique a pris du retard.'}</>}</p></div>
      <button className="primaire" disabled={!etat} onClick={sauvegarder}>Sauvegarder maintenant</button>
    </Bloc>
    <Planification reglages={reglages} modifier={modifier} />
    <Bloc titre="Mes sauvegardes" aide={copies.length ? `${copies.length} sur la machine, ${poids(copies.reduce((n, s) => n + s.taille, 0))}` : undefined}>
      {copies.length ? <div className="sources">{(toutes ? copies : copies.slice(0, VISIBLES)).map((s) => <details key={s.nom} name="sauvegardes">
        <summary><span>{dateHeure(s.le)}<small>{ORIGINES[s.origine]} · {poids(s.taille)}</small></span>
          <span className={`etat-source ${s.controle ? (s.controle.ok ? 'ordre' : 'panne') : ''}`}>{s.controle ? (s.controle.ok ? 'Vérifiée' : 'Abîmée') : 'À vérifier'}</span><Icone nom="bas" /></summary>
        {s.controle && <p className={s.controle.ok ? 'discret' : 'erreur'}>{s.controle.ok ? 'Contenu' : 'Problème'} : {s.controle.detail}. Contrôlée {quand(s.controle.le)}.</p>}
        <div className="boutons">
          <button className="secondaire" disabled={s.controle?.ok === false} onClick={() => setDemande(restauration(s.nom, s.le))}>Restaurer</button>
          <button className="secondaire" onClick={() => verifier(s)}>Vérifier</button>
          <a className="secondaire" href={`/api/sauvegardes/${s.nom}`} download>Télécharger</a>
          <button className="danger" onClick={() => supprimer(s)}>Supprimer</button></div></details>)}</div>
        : <p className="discret">Aucune pour l’instant.</p>}
      {copies.length > VISIBLES && <button className="lien" onClick={() => setToutes(!toutes)}>{toutes ? 'Afficher moins' : `Voir les ${copies.length} sauvegardes`}</button>}
      {etat && <p className="discret">Dossier : <code>{etat.dossier}</code>. Celles que vous faites vous-même sont gardées jusqu’à leur suppression.</p>}
    </Bloc>
    <Journal lignes={etat?.journal ?? []} /></>;
}

function Journal({ lignes }: { lignes: LigneJournal[] }) {
  const [tout, setTout] = useState(false);
  return <Bloc titre="Journal" aide="Sauvegardes, restaurations, imports et mises à jour">
    {lignes.length ? <ul className="journal">{(tout ? lignes : lignes.slice(0, VISIBLES)).map((l, i) => <li key={`${l.le}-${i}`}>
      <span className={`temoin ${l.ok ? 'ordre' : 'panne'}`}><Icone nom={l.ok ? 'lu' : 'fermer'} /></span>
      <p><b>{l.action} : {l.ok ? 'réussite' : 'échec'}</b><small>{dateHeure(l.le)}</small>{l.detail && <small>{l.detail}</small>}</p></li>)}</ul>
      : <p className="discret">Rien pour l’instant.</p>}
    {lignes.length > VISIBLES && <button className="lien" onClick={() => setTout(!tout)}>{tout ? 'Afficher moins' : 'Voir plus'}</button>}
    {lignes.length > 0 && <a className="secondaire" href="/api/journal" download>Télécharger le journal</a>}
  </Bloc>;
}

function Import({ signaler, importe }: { signaler: (x: unknown) => void; importe: (r: Reglages) => void }) {
  const [fichier, setFichier] = useState<{ contenu: unknown; apercu: ApercuImport } | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [demande, setDemande] = useState<Demande | null>(null);
  const executer = async (action: () => Promise<void>) => {
    setEnCours(true);
    await action().catch(signaler);
    setEnCours(false);
  };
  const choisir = (f: File) => executer(async () => {
    setFichier(null);
    let contenu: unknown;
    try {
      contenu = JSON.parse(await f.text());
    } catch {
      throw new Error('Ce fichier n’est pas un export de Briefing.');
    }
    setFichier({ contenu, apercu: await api<ApercuImport>('POST', 'import/essai', contenu) });
  });
  const importer = () => setDemande({
    titre: 'Import', enCours: 'Import en cours…', reussite: 'Import réussi', echec: 'Échec de l’import',
    action: async () => {
      const r = await api<{ detail: string; reglages: Reglages }>('POST', 'import', fichier!.contenu);
      setFichier(null);
      importe(r.reglages);
      return { detail: `${r.detail}.` };
    },
  });
  const a = fichier?.apercu;
  return <>
    {a ? <div className="import">
      <p>Export du <b>{new Date(a.exporteLe).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</b>. Cet import va :</p>
      <ul className="apercu"><li>remplacer vos réglages, votre ville et vos mots-clés ;</li>
        <li>ajouter {compte(a.sources, 'source')}, {compte(a.favoris, 'favori')} et {a.avis} avis.</li></ul>
      {a.conservationReduite && <p className="erreur">Les articles de plus de {a.conservationReduite} jours seront supprimés : la durée de conservation de ce fichier est plus courte.</p>}
      <p className="discret">Une sauvegarde est faite juste avant.</p>
      <button className="primaire" disabled={enCours} onClick={importer}>Importer</button>
      <button className="secondaire" disabled={enCours} onClick={() => setFichier(null)}>Annuler</button></div>
      : <label>Choisir un fichier exporté<small>Rien n’est modifié avant votre confirmation</small>
        <input type="file" accept=".json,application/json" disabled={enCours} onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void choisir(f);
        }} /></label>}
    {demande && <Operation demande={demande} fermer={() => setDemande(null)} enchainer={setDemande} />}</>;
}

export function Donnees(p: Props) {
  return <><Sauvegardes {...p} />
    <Bloc titre="Changer de machine" aide="Réglages, sources, favoris et 👍 / 👎 dans un petit fichier">
      <a className="secondaire" href="/api/export" download>Exporter</a>
      <Import signaler={p.signaler} importe={p.importe} />
      <p className="discret">Ce fichier contient votre ville et vos goûts : gardez-le pour vous.</p>
    </Bloc></>;
}
