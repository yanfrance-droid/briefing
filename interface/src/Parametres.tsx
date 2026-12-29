import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api, lire, quand, THEMES, type Alertes, type EssaiFlux, type Etat, type Lieu, type Reglages, type SourceLocale, type SourceVue } from './api.ts';
import { Donnees } from './Donnees.tsx';
import { Icone } from './icones.tsx';

interface Props {
  reglages: Reglages;
  setReglages: (r: Reglages) => void;
  signaler: (x: unknown) => void;
  alertes: Alertes | null;
  testerAlerte: () => void;
}

const ETATS: Record<Etat, string> = {
  attente: 'En attente', pause: 'En pause', ordre: 'En ordre', panne: 'En panne', muette: 'Aucun article récent',
};

function Rubrique({ titre, resume, ouverte, children }: { titre: string; resume?: string; ouverte?: boolean; children: ReactNode }) {
  // Ouverture de départ seulement : choisir une ville ne doit pas refermer la rubrique.
  const [depart] = useState(ouverte);
  return <details className="rubrique" open={depart}>
    <summary><span>{titre}</span>{resume && <small>{resume}</small>}<Icone nom="bas" /></summary>
    <div className="contenu">{children}</div></details>;
}

function Groupe({ titre, children }: { titre: string; children: ReactNode }) {
  return <section className="groupe"><h2>{titre}</h2>{children}</section>;
}

function Bascule({ nom, aide, valeur, changer }: { nom: string; aide?: string; valeur: boolean; changer: (v: boolean) => void }) {
  return <label className="bascule"><span>{nom}{aide && <small>{aide}</small>}</span>
    <input type="checkbox" role="switch" checked={valeur} onChange={(e) => changer(e.target.checked)} /></label>;
}

function Segments<T extends string | number>({ nom, options, valeur, changer }: {
  nom: string; options: [T, string][]; valeur: T; changer: (v: T) => void;
}) {
  return <fieldset className="segments"><legend>{nom}</legend><div>{options.map(([v, texte]) => (
    <button key={v} type="button" aria-pressed={v === valeur} onClick={() => changer(v)}>{texte}</button>))}</div></fieldset>;
}

function MotsCles({ nom, aide, mots, changer }: { nom: string; aide: string; mots: string[]; changer: (m: string[]) => void }) {
  const [texte, setTexte] = useState('');
  const ajouter = (e: FormEvent) => {
    e.preventDefault();
    if (texte.trim()) changer([...mots, texte.trim()]);
    setTexte('');
  };
  return <form className="mots" onSubmit={ajouter}>
    <label>{nom}<small>{aide}</small>
      <span className="ligne"><input value={texte} maxLength={60} enterKeyHint="done" onChange={(e) => setTexte(e.target.value)} />
        <button className="secondaire">Ajouter</button></span></label>
    {mots.length > 0 && <ul className="etiquettes">{mots.map((m) => <li key={m}>
      <button type="button" aria-label={`Retirer ${m}`} onClick={() => changer(mots.filter((x) => x !== m))}>{m}<Icone nom="fermer" /></button></li>)}</ul>}
  </form>;
}

function Lieux({ reglages, modifier, signaler, sourcesModifiees }: {
  reglages: Reglages; modifier: (m: Partial<Reglages>) => Promise<void>; signaler: Props['signaler']; sourcesModifiees: () => void;
}) {
  const [texte, setTexte] = useState('');
  const [trouves, setTrouves] = useState<Lieu[] | null>(null);
  const [locales, setLocales] = useState<SourceLocale[]>([]);
  const [ajout, setAjout] = useState('');

  useEffect(() => { lire<SourceLocale[]>('sources-locales').then(setLocales, signaler); }, [reglages.lieux]);
  useEffect(() => {
    const q = texte.trim();
    if (q.length < 2) return setTrouves(null);
    let actuel = true;
    const minuterie = setTimeout(() => {
      lire<Lieu[]>(`communes?q=${encodeURIComponent(q)}`).then((l) => actuel && setTrouves(l), (x) => actuel && signaler(x));
    }, 350);
    return () => { actuel = false; clearTimeout(minuterie); };
  }, [texte]);

  const choisir = async (l: Lieu) => {
    setTexte('');
    if (!reglages.lieux.some((x) => x.code === l.code)) await modifier({ lieux: [...reglages.lieux, l] });
  };
  const ajouter = async (cle: string) => {
    setAjout(cle);
    try {
      setLocales(await api<SourceLocale[]>('POST', 'sources-locales', { cle }));
      sourcesModifiees();
    } catch (x) {
      signaler(x);
    }
    setAjout('');
  };

  return <>
    {reglages.lieux.length > 0 && <ul className="lignes">{reglages.lieux.map((l) => <li key={l.code}>
      <span>{l.nom}<small>{l.departement} ({l.codeDepartement})</small></span>
      <button className="rond" aria-label={`Retirer ${l.nom}`}
        onClick={() => void modifier({ lieux: reglages.lieux.filter((x) => x.code !== l.code) })}><Icone nom="fermer" /></button></li>)}</ul>}
    <label>{reglages.lieux.length ? 'Ajouter un autre lieu' : 'Votre ville'}<small>Nom ou code postal</small>
      <input type="search" value={texte} autoComplete="off" onChange={(e) => setTexte(e.target.value)} /></label>
    {trouves && (trouves.length
      ? <ul className="lignes choix">{trouves.map((l) => <li key={l.code}><button onClick={() => void choisir(l)}>
          <span>{l.nom}<small>{l.codePostal} · {l.departement}</small></span></button></li>)}</ul>
      : <p className="discret">Aucune ville trouvée.</p>)}
    {reglages.lieux.length > 0 && <><h3>Sources locales proposées</h3>
      {locales.length ? <ul className="lignes">{locales.map((s) => <li key={s.cle}><span>{s.nom}<small>Pour {s.zone}</small></span>
        {s.ajoutee ? <span className="discret">Ajoutée</span>
          : <button className="secondaire" disabled={ajout !== ''} onClick={() => void ajouter(s.cle)}>{ajout === s.cle ? 'Ajout…' : 'Ajouter'}</button>}</li>)}</ul>
        : <p className="discret">Aucune source connue pour ce lieu. Vous pouvez en ajouter une dans la rubrique Sources.</p>}</>}
  </>;
}

function ChoixTheme({ valeur, changer }: { valeur: string; changer: (t: string) => void }) {
  return <label>Thème<select value={valeur} onChange={(e) => changer(e.target.value)}>
    {Object.entries(THEMES).map(([id, nom]) => <option key={id} value={id}>{nom}</option>)}</select></label>;
}

function NouvelleSource({ ajoutee, signaler }: { ajoutee: (s: SourceVue[]) => void; signaler: Props['signaler'] }) {
  const [url, setUrl] = useState('');
  const [nom, setNom] = useState('');
  const [theme, setTheme] = useState('france');
  const [essai, setEssai] = useState<EssaiFlux | null>(null);
  const [enCours, setEnCours] = useState(false);
  const executer = async (action: () => Promise<void>) => {
    setEnCours(true);
    await action().catch(signaler);
    setEnCours(false);
  };
  const envoyer = (e: FormEvent) => {
    e.preventDefault();
    void executer(async () => {
      if (!essai) {
        const r = await api<EssaiFlux>('POST', 'sources/essai', { url });
        setEssai(r);
        setNom(r.nom);
        return;
      }
      ajoutee(await api<SourceVue[]>('POST', 'sources', { url, nom, theme }));
      setUrl('');
      setEssai(null);
    });
  };
  return <form className="nouvelle" onSubmit={envoyer}>
    <h3>Ajouter une source</h3>
    <label>Adresse à suivre<small>Flux RSS, page Bluesky ou page Mastodon. Aucun compte à créer.</small><input type="url" required placeholder="https://" value={url}
      onChange={(e) => { setUrl(e.target.value); setEssai(null); }} /></label>
    {essai && <>
      <p>{essai.total ? `Cette adresse fonctionne : ${essai.total} articles ou messages.` : 'Cette adresse répond, mais rien n’y est publié pour l’instant.'}</p>
      <ul className="apercu">{essai.titres.map((t, i) => <li key={i}>{t}</li>)}</ul>
      <label>Nom<input required maxLength={60} value={nom} onChange={(e) => setNom(e.target.value)} /></label>
      <ChoixTheme valeur={theme} changer={setTheme} /></>}
    <button className={essai ? 'primaire' : 'secondaire'} disabled={enCours}>
      {enCours ? 'Vérification…' : essai ? 'Ajouter cette source' : 'Tester l’adresse'}</button>
  </form>;
}

function Sources({ sources, setSources, signaler }: { sources: SourceVue[]; setSources: (s: SourceVue[]) => void; signaler: Props['signaler'] }) {
  const modifier = (s: SourceVue, m: Partial<SourceVue>) => api<SourceVue[]>('PATCH', `sources/${s.id}`, m).then(setSources, signaler);
  const supprimer = (s: SourceVue) => {
    if (confirm(`Supprimer « ${s.nom} » et ses articles ? Vos favoris sont gardés.`)) {
      api<SourceVue[]>('DELETE', `sources/${s.id}`).then(setSources, signaler);
    }
  };
  return <><div className="sources">{sources.map((s) => <details key={s.id}>
    <summary><span>{s.nom}<small>{THEMES[s.theme]}{s.reseau && ` · ${s.reseau}`}</small></span><span className={`etat-source ${s.etat}`}>{ETATS[s.etat]}</span></summary>
    <div className="contenu">
      <p className="discret">Dernier article : {s.dernierArticle ? quand(s.dernierArticle) : 'aucun'}. Dernière réponse : {s.dernierSucces ? quand(s.dernierSucces) : 'aucune'}.</p>
      {s.erreur && <p className="erreur">Dernière erreur : {s.erreur}</p>}
      <Bascule nom="Active" aide="En pause, elle n’est plus consultée" valeur={s.active} changer={(active) => void modifier(s, { active })} />
      <Bascule nom="Prioritaire" aide="Consultée toutes les 5 minutes au lieu de 30" valeur={s.priorite === 'haute'}
        changer={(v) => void modifier(s, { priorite: v ? 'haute' : 'normale' })} />
      <ChoixTheme valeur={s.theme} changer={(theme) => void modifier(s, { theme })} />
      {s.supprimable && <button className="danger" onClick={() => supprimer(s)}>Supprimer cette source</button>}
    </div></details>)}</div>
    <NouvelleSource ajoutee={setSources} signaler={signaler} /></>;
}

export function Parametres({ reglages, setReglages, signaler, alertes, testerAlerte }: Props) {
  const [sources, setSources] = useState<SourceVue[]>([]);
  const courant = useRef(reglages);
  courant.current = reglages;
  const chargerSources = () => void lire<SourceVue[]>('sources').then(setSources, signaler);
  useEffect(chargerSources, []);
  const [version, setVersion] = useState('');
  useEffect(() => { lire<{ version: string }>('version').then((r) => setVersion(r.version), () => {}); }, []);

  const modifier = async (m: Partial<Reglages>) => {
    const avant = courant.current;
    setReglages({ ...avant, ...m });
    try {
      setReglages(await api<Reglages>('PATCH', 'reglages', m));
    } catch (x) {
      setReglages(avant);
      signaler(x);
    }
  };
  const deplacer = (rang: number, vers: number) => {
    const themes = [...reglages.themes];
    themes.splice(vers, 0, ...themes.splice(rang, 1));
    void modifier({ themes });
  };
  const defauts = sources.filter((s) => s.etat === 'panne' || s.etat === 'muette').length;
  const masques = reglages.themes.filter((t) => !t.actif).length;

  const actives = [reglages.alerteMeteo, reglages.alerteCrues, reglages.alerteActu].filter(Boolean).length;
  const verifie = (nom: string, le: number | null) => `${nom} ${le ? quand(le) : 'pas encore'}`;

  return <div className="parametres">
    <header className="tete"><h1>Paramètres</h1><p>Enregistrés aussitôt, sur tous vos appareils</p></header>
    <Groupe titre="Contenu">
      <Rubrique titre="Thèmes" resume={masques ? `${masques} masqué${masques > 1 ? 's' : ''}` : 'Tous affichés'}>
        <ul className="lignes">{reglages.themes.map((t, i) => <li key={t.id}>
          <button className="rond" aria-label={`Monter ${THEMES[t.id]}`} disabled={i === 0} onClick={() => deplacer(i, i - 1)}><Icone nom="haut" /></button>
          <button className="rond" aria-label={`Descendre ${THEMES[t.id]}`} disabled={i === reglages.themes.length - 1} onClick={() => deplacer(i, i + 1)}><Icone nom="bas" /></button>
          <Bascule nom={THEMES[t.id]!} valeur={t.actif}
            changer={(actif) => void modifier({ themes: reglages.themes.map((x) => (x.id === t.id ? { ...x, actif } : x)) })} /></li>)}</ul>
      </Rubrique>
      <Rubrique titre="Mots-clés" resume={`${reglages.motsFavoris.length + reglages.motsExclus.length || 'Aucun'}`}>
        <MotsCles nom="Mots favoris" aide="Ces sujets remontent dans le tri « Mes intérêts »" mots={reglages.motsFavoris} changer={(motsFavoris) => void modifier({ motsFavoris })} />
        <MotsCles nom="Mots exclus" aide="Ces sujets n’apparaissent plus" mots={reglages.motsExclus} changer={(motsExclus) => void modifier({ motsExclus })} />
      </Rubrique>
      <Rubrique titre="Sources" resume={defauts ? `${defauts} à vérifier` : `${sources.length}, toutes suivies`}>
        <Sources sources={sources} setSources={setSources} signaler={signaler} />
      </Rubrique>
      <Rubrique titre="Lieu" resume={reglages.lieux.map((l) => l.nom).join(', ') || 'À choisir'}>
        <Lieux reglages={reglages} modifier={modifier} signaler={signaler} sourcesModifiees={chargerSources} />
      </Rubrique>
    </Groupe>
    <Groupe titre="Briefing et alertes">
      <Rubrique titre="Briefing" resume={`${reglages.nbSujets} sujets, ${reglages.heureSemaine.replace(':', ' h ')}`}>
        <Segments nom="Nombre de sujets au maximum" valeur={reglages.nbSujets} changer={(nbSujets) => void modifier({ nbSujets })}
          options={[[5, '5'], [8, '8'], [10, '10']]} />
        <label>Prêt en semaine à<input type="time" value={reglages.heureSemaine} onChange={(e) => e.target.value && void modifier({ heureSemaine: e.target.value })} /></label>
        <label>Prêt le week-end à<input type="time" value={reglages.heureWeekend} onChange={(e) => e.target.value && void modifier({ heureWeekend: e.target.value })} /></label>
        <Bascule nom="Il y a un an" aide="Faits marquants du même jour, après le briefing" valeur={reglages.unAn} changer={(unAn) => void modifier({ unAn })} />
        <p className="discret">Ces choix s’appliquent au prochain briefing.</p>
      </Rubrique>
      <Rubrique titre="Alertes" resume={actives === 3 ? 'Toutes actives' : actives ? `${actives} sur 3` : 'Coupées'}>
        {reglages.lieux.length === 0 && <p className="discret">Choisissez votre ville dans « Lieu » pour recevoir les vigilances de votre département.</p>}
        <Bascule nom="Vigilance météo" aide="Météo-France, pour vos départements" valeur={reglages.alerteMeteo} changer={(alerteMeteo) => void modifier({ alerteMeteo })} />
        <Bascule nom="Crues" aide="Vigicrues, pour vos départements" valeur={reglages.alerteCrues} changer={(alerteCrues) => void modifier({ alerteCrues })} />
        <Bascule nom="Grosses actualités" aide="Un sujet grave publié par 3 médias fiables en 30 minutes" valeur={reglages.alerteActu} changer={(alerteActu) => void modifier({ alerteActu })} />
        {reglages.alerteActu && <MotsCles nom="Mots graves" aide="Un sujet n’est urgent que si ses titres contiennent l’un de ces mots" mots={reglages.motsUrgents} changer={(motsUrgents) => void modifier({ motsUrgents })} />}
        <button className="secondaire" onClick={testerAlerte}>Afficher une alerte de test</button>
        {alertes?.verifieLe && <p className="discret">Dernière vérification : {[
          (reglages.alerteMeteo || reglages.alerteCrues) && verifie('météo', alertes.verifieLe.meteo),
          reglages.alerteCrues && verifie('crues', alertes.verifieLe.crues)].filter(Boolean).join(', ') || 'coupée'}.</p>}
        <p className="discret">Le bandeau n’apparaît que dans l’application. En cas de danger, suivez les consignes officielles et FR-Alert.</p>
      </Rubrique>
    </Groupe>
    <Groupe titre="Affichage">
      <Rubrique titre="Lecture" resume="Texte, couleurs, déjà lus">
        <Segments nom="Taille du texte" valeur={reglages.tailleTexte} changer={(tailleTexte) => void modifier({ tailleTexte })}
          options={[['normal', 'Normale'], ['grand', 'Grande'], ['tres-grand', 'Très grande']]} />
        <Segments nom="Apparence" valeur={reglages.apparence} changer={(apparence) => void modifier({ apparence })}
          options={[['auto', 'Automatique'], ['clair', 'Claire'], ['sombre', 'Sombre']]} />
        <Bascule nom="Marquer comme lu à l’ouverture" valeur={reglages.luAuto} changer={(luAuto) => void modifier({ luAuto })} />
        <Segments nom="Un sujet lu revient quand de nouveaux médias en parlent" valeur={reglages.misAJour}
          changer={(misAJour) => void modifier({ misAJour })} options={[[1, '1 média'], [2, '2'], [3, '3'], [5, '5']]} />
      </Rubrique>
      <Rubrique titre="Mettre sur l’écran d’accueil">
        <p><b>iPhone, iPad :</b> dans Safari, touchez Partager, puis « Sur l’écran d’accueil ».</p>
        <p><b>Android :</b> dans Chrome, touchez ⋮, puis « Ajouter à l’écran d’accueil ».</p>
        <p><b>PC :</b> au clavier, J et K pour circuler, Entrée pour ouvrir, L pour lu, F pour favori, Échap pour fermer.</p>
      </Rubrique>
    </Groupe>
    <Groupe titre="Mes données">
      <Rubrique titre="Sauvegarde" resume="Copie, export, import">
        <Donnees signaler={signaler} importe={(r) => { setReglages(r); chargerSources(); }} />
      </Rubrique>
      <Rubrique titre="Conservation" resume={`${reglages.conservation} jours`}>
        <Segments nom="Durée de conservation des articles et des déjà lus" valeur={reglages.conservation} changer={(conservation) => {
          if (conservation > reglages.conservation || confirm(`Les articles de plus de ${conservation} jours seront supprimés définitivement. Continuer ?`)) void modifier({ conservation });
        }} options={[[45, '45 jours'], [90, '90'], [180, '180'], [365, '365']]} />
        <p className="discret">Les favoris sont gardés sans limite.</p>
      </Rubrique>
    </Groupe>
    {version && <p className="etat version">Briefing, version {version}</p>}
  </div>;
}
