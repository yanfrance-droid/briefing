import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api, lire, quand, THEMES, type Alertes, type ChangementListe, type EssaiFlux, type Etat, type Lieu, type Probleme, type Reglages, type SourceLocale, type SourceVue } from './api.ts';
import { Bascule, Bloc, Segments } from './Champs.tsx';
import { Donnees } from './Donnees.tsx';
import { Icone, type NomIcone } from './icones.tsx';
import { Journal } from './Journal.tsx';

interface Props {
  reglages: Reglages;
  changer: (apercu: (r: Reglages) => Reglages, envoi: () => Promise<Reglages>) => Promise<void>;
  recevoir: (r: Reglages) => void;
  signaler: (x: unknown) => void;
  alertes: Alertes | null;
  testerAlerte: () => void;
  problemes: Probleme[] | null;
}

const ETATS: Record<Etat, string> = {
  attente: 'En attente', pause: 'En pause', ordre: 'En ordre', panne: 'En panne', muette: 'Aucun article récent',
};

interface PageReglage { titre: string; icone: NomIcone; resume?: string; probleme?: boolean; contenu: ReactNode }

const LARGE = matchMedia('(min-width: 60rem)');

/** Sur téléphone et tablette : une liste, puis une page par réglage. Sur PC : la liste et la page côte à côte. */
function Navigation({ groupes, pied }: { groupes: [string, PageReglage[]][]; pied: ReactNode }) {
  const [titre, setTitre] = useState<string | null>(null);
  const [large, setLarge] = useState(LARGE.matches);
  const defilement = useRef(0);
  const entete = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const mesurer = () => setLarge(LARGE.matches);
    // Le bouton « retour » du téléphone revient à la liste.
    const retour = () => setTitre(history.state?.reglage ?? null);
    LARGE.addEventListener('change', mesurer);
    addEventListener('popstate', retour);
    return () => {
      LARGE.removeEventListener('change', mesurer);
      removeEventListener('popstate', retour);
      if (history.state?.reglage) history.back();
    };
  }, []);
  useLayoutEffect(() => {
    if (LARGE.matches) return;
    scrollTo(0, titre ? 0 : defilement.current);
    if (titre) entete.current?.focus({ preventScroll: true });
  }, [titre]);
  const ouvrir = (t: string) => {
    if (!large) {
      defilement.current = scrollY;
      history.pushState({ reglage: t }, '');
    }
    setTitre(t);
  };
  const fermer = () => (history.state?.reglage ? history.back() : setTitre(null));
  const pages = groupes.flatMap(([, p]) => p);
  const page = pages.find((p) => p.titre === titre) ?? (large ? pages[0] : undefined);

  return <div className="parametres">
    {(large || !page) && <div className="reglages-liste">
      <header className="tete"><h1>Paramètres</h1><p>Enregistrés aussitôt, sur tous vos appareils</p></header>
      {groupes.map(([nom, contenu]) => <section key={nom} className="groupe"><h2>{nom}</h2>
        <ul>{contenu.map((p) => <li key={p.titre}>
          <button className="reglage" aria-current={large && p === page ? 'page' : undefined} onClick={() => ouvrir(p.titre)}>
            <span className="pastille"><Icone nom={p.icone} /></span><b>{p.titre}</b>
            {p.resume && <small className={p.probleme ? 'erreur' : undefined}>{p.resume}</small>}<Icone nom="suite" /></button></li>)}</ul></section>)}
      {pied}
    </div>}
    {page && <div className="reglages-page" key={page.titre}>
      <header>{!large && <button className="bouton-retour" onClick={fermer}><Icone nom="retour" />Paramètres</button>}
        <h1 ref={entete} tabIndex={-1}>{page.titre}</h1></header>
      {page.contenu}
    </div>}
  </div>;
}

type Changer = (c: ChangementListe) => Promise<void>;

function MotsCles({ nom, aide, mots, liste, changer }: {
  nom: string; aide: string; mots: string[]; liste: 'motsFavoris' | 'motsExclus' | 'motsUrgents'; changer: Changer;
}) {
  const [texte, setTexte] = useState('');
  const ajouter = (e: FormEvent) => {
    e.preventDefault();
    if (texte.trim()) void changer({ liste, ajouter: texte.trim() });
    setTexte('');
  };
  return <form className="mots" onSubmit={ajouter}>
    <label>{nom}<small>{aide}</small>
      <span className="ligne"><input value={texte} maxLength={60} enterKeyHint="done" onChange={(e) => setTexte(e.target.value)} />
        <button className="secondaire">Ajouter</button></span></label>
    {mots.length > 0 && <ul className="etiquettes">{mots.map((m) => <li key={m}>
      <button type="button" aria-label={`Retirer ${m}`} onClick={() => void changer({ liste, retirer: m })}>{m}<Icone nom="fermer" /></button></li>)}</ul>}
  </form>;
}

function Lieux({ reglages, changer, signaler, sourcesModifiees }: {
  reglages: Reglages; changer: Changer; signaler: Props['signaler']; sourcesModifiees: () => void;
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
    if (!reglages.lieux.some((x) => x.code === l.code)) await changer({ liste: 'lieux', ajouter: l });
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
        onClick={() => void changer({ liste: 'lieux', retirer: l.code })}><Icone nom="fermer" /></button></li>)}</ul>}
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
  return <><Bloc titre="Ajouter une source"><NouvelleSource ajoutee={setSources} signaler={signaler} /></Bloc>
    <Bloc titre="Sources suivies" aide="Touchez une source pour la régler"><div className="sources">{sources.map((s) => <details key={s.id}>
    <summary><span>{s.nom}<small>{THEMES[s.theme]}{s.reseau && ` · ${s.reseau}`}</small></span><span className={`etat-source ${s.etat}`}>{ETATS[s.etat]}</span></summary>
    <div className="contenu">
      <p className="discret">Dernier article : {s.dernierArticle ? quand(s.dernierArticle) : 'aucun'}. Dernière réponse : {s.dernierSucces ? quand(s.dernierSucces) : 'aucune'}.</p>
      {s.erreur && <p className="erreur">Dernière erreur : {s.erreur}</p>}
      <Bascule nom="Active" aide="En pause, elle n’est plus consultée" valeur={s.active} changer={(active) => void modifier(s, { active })} />
      <Bascule nom="Prioritaire" aide="Consultée toutes les 5 minutes au lieu de 30" valeur={s.priorite === 'haute'}
        changer={(v) => void modifier(s, { priorite: v ? 'haute' : 'normale' })} />
      <ChoixTheme valeur={s.theme} changer={(theme) => void modifier(s, { theme })} />
      {s.supprimable && <button className="danger" onClick={() => supprimer(s)}>Supprimer cette source</button>}
    </div></details>)}</div></Bloc></>;
}

export function Parametres({ reglages, changer, recevoir, signaler, alertes, testerAlerte, problemes }: Props) {
  const [sources, setSources] = useState<SourceVue[]>([]);
  const chargerSources = () => void lire<SourceVue[]>('sources').then(setSources, signaler);
  useEffect(chargerSources, []);
  const [version, setVersion] = useState('');
  useEffect(() => { lire<{ version: string }>('version').then((r) => setVersion(r.version), () => {}); }, []);

  const modifier = (m: Partial<Reglages>) => changer((r) => ({ ...r, ...m }), () => api<Reglages>('PATCH', 'reglages', m));
  // Seul le changement part, jamais la liste entière : un autre appareil a pu la modifier.
  const changerListe = (c: ChangementListe, apercu: Partial<Reglages> | ((r: Reglages) => Reglages) = {}) =>
    changer(typeof apercu === 'function' ? apercu : (r) => ({ ...r, ...apercu }), () => api<Reglages>('POST', 'reglages/liste', c));
  const deplacer = (id: string, pas: -1 | 1) => void changerListe({ liste: 'themes', id, deplacer: pas }, (r) => {
    const themes = [...r.themes];
    const rang = themes.findIndex((t) => t.id === id);
    themes.splice(Math.max(0, rang + pas), 0, ...themes.splice(rang, 1));
    return { ...r, themes };
  });
  const montrerTheme = (id: string, actif: boolean) => void changerListe({ liste: 'themes', id, actif },
    (r) => ({ ...r, themes: r.themes.map((t) => (t.id === id ? { ...t, actif } : t)) }));
  const defauts = sources.filter((s) => s.etat === 'panne' || s.etat === 'muette').length;
  const masques = reglages.themes.filter((t) => !t.actif).length;

  const actives = [reglages.alerteMeteo, reglages.alerteCrues, reglages.alerteActu, reglages.alerteImportante].filter(Boolean).length;
  const verifie = (nom: string, le: number | null) => `${nom} ${le ? quand(le) : 'pas encore'}`;

  const groupes: [string, PageReglage[]][] = [
    ['Mes actualités', [
      {
        titre: 'Thèmes', icone: 'theme', resume: masques ? `${masques} masqué${masques > 1 ? 's' : ''}` : 'Tous affichés',
        contenu: <Bloc>
          <ul className="lignes">{reglages.themes.map((t, i) => <li key={t.id}>
            <button className="rond" aria-label={`Monter ${THEMES[t.id]}`} disabled={i === 0} onClick={() => deplacer(t.id, -1)}><Icone nom="haut" /></button>
            <button className="rond" aria-label={`Descendre ${THEMES[t.id]}`} disabled={i === reglages.themes.length - 1} onClick={() => deplacer(t.id, 1)}><Icone nom="bas" /></button>
            <Bascule nom={THEMES[t.id]!} valeur={t.actif}
              changer={(actif) => montrerTheme(t.id, actif)} /></li>)}</ul>
        </Bloc>,
      },
      {
        titre: 'Mots-clés', icone: 'mots', resume: `${reglages.motsFavoris.length + reglages.motsExclus.length || 'Aucun'}`,
        contenu: <Bloc>
          <MotsCles nom="Mots favoris" aide="Ces sujets remontent dans le tri « Mes intérêts »" mots={reglages.motsFavoris} liste="motsFavoris" changer={changerListe} />
          <MotsCles nom="Mots exclus" aide="Ces sujets n’apparaissent plus" mots={reglages.motsExclus} liste="motsExclus" changer={changerListe} />
        </Bloc>,
      },
      {
        titre: 'Filtre anti-pub', icone: 'filtrer', resume: reglages.antiPub ? 'Actif' : 'Coupé',
        contenu: <Bloc>
          <Bascule nom="Écarter les publicités" aide="Bons plans, articles sponsorisés, guides d’achat et tests de produits" valeur={reglages.antiPub} changer={(antiPub) => void modifier({ antiPub })} />
          <p className="discret">Rien n’est supprimé : dans Actualités → Tout voir, un lien en bas de la liste montre ce qui a été écarté.</p>
          <p className="discret">Le filtre se fie aux indications des médias, puis aux titres des sources spécialisées. Une publicité bien déguisée peut encore passer.</p>
        </Bloc>,
      },
      {
        titre: 'Sources', icone: 'source', resume: defauts ? `${defauts} à vérifier` : `${sources.length}, toutes suivies`,
        contenu: <>
          <Sources sources={sources} setSources={setSources} signaler={signaler} />
        </>,
      },
      {
        titre: 'Ma ville', icone: 'lieu', resume: reglages.lieux.map((l) => l.nom).join(', ') || 'À choisir',
        contenu: <Bloc>
          <Lieux reglages={reglages} changer={changerListe} signaler={signaler} sourcesModifiees={chargerSources} />
        </Bloc>,
      },
    ]],
    ['Briefing et alertes', [
      {
        titre: 'Briefing', icone: 'briefing', resume: `${reglages.nbSujets} sujets, ${reglages.heureSemaine.replace(':', ' h ')}`,
        contenu: <Bloc>
          <Segments nom="Nombre de sujets au maximum" valeur={reglages.nbSujets} changer={(nbSujets) => void modifier({ nbSujets })}
            options={[[5, '5'], [8, '8'], [10, '10']]} />
          <label>Prêt en semaine à<input type="time" value={reglages.heureSemaine} onChange={(e) => e.target.value && void modifier({ heureSemaine: e.target.value })} /></label>
          <label>Prêt le week-end à<input type="time" value={reglages.heureWeekend} onChange={(e) => e.target.value && void modifier({ heureWeekend: e.target.value })} /></label>
          <Bascule nom="Il y a un an" aide="Faits marquants du même jour, après le briefing" valeur={reglages.unAn} changer={(unAn) => void modifier({ unAn })} />
          <p className="discret">Ces choix s’appliquent au prochain briefing.</p>
        </Bloc>,
      },
      {
        titre: 'Alertes', icone: 'cloche', resume: actives === 4 ? 'Toutes actives' : actives ? `${actives} sur 4` : 'Coupées',
        contenu: <Bloc>
          {reglages.lieux.length === 0 && <p className="discret">Choisissez votre ville dans « Ma ville » pour recevoir les vigilances de votre département.</p>}
          <Bascule nom="Vigilance météo" aide="Météo-France, pour vos départements" valeur={reglages.alerteMeteo} changer={(alerteMeteo) => void modifier({ alerteMeteo })} />
          <Bascule nom="Crues" aide="Vigicrues, pour vos départements" valeur={reglages.alerteCrues} changer={(alerteCrues) => void modifier({ alerteCrues })} />
          <Bascule nom="Infos urgentes" aide="En rouge : un événement grave et récent annoncé par 3 médias fiables" valeur={reglages.alerteActu} changer={(alerteActu) => void modifier({ alerteActu })} />
          <Bascule nom="Actualités importantes" aide="En orange : un sujet repris par 6 médias fiables en une heure, ou un événement grave d’ampleur encore inconnue" valeur={reglages.alerteImportante} changer={(alerteImportante) => void modifier({ alerteImportante })} />
          {(reglages.alerteActu || reglages.alerteImportante) && <MotsCles nom="Mots graves" aide="Événements surveillés. Un mot ajouté par vous suffit à passer en rouge ; les autres demandent aussi des victimes, un danger ou une forte ampleur" mots={reglages.motsUrgents} liste="motsUrgents" changer={changerListe} />}
          <button className="secondaire" onClick={testerAlerte}>Afficher une alerte de test</button>
          {alertes?.verifieLe && <p className="discret">Dernière vérification : {[
            (reglages.alerteMeteo || reglages.alerteCrues) && verifie('météo', alertes.verifieLe.meteo),
            reglages.alerteCrues && verifie('crues', alertes.verifieLe.crues)].filter(Boolean).join(', ') || 'coupée'}.</p>}
          <p className="discret">Le bandeau n’apparaît que dans l’application. En cas de danger, suivez les consignes officielles et FR-Alert.</p>
        </Bloc>,
      },
    ]],
    ['Affichage et lecture', [
      {
        titre: 'Apparence et lecture', icone: 'texte', resume: { auto: 'Automatique', clair: 'Claire', sombre: 'Sombre' }[reglages.apparence],
        contenu: <Bloc>
          <Segments nom="Taille du texte" valeur={reglages.tailleTexte} changer={(tailleTexte) => void modifier({ tailleTexte })}
            options={[['normal', 'Normale'], ['grand', 'Grande'], ['tres-grand', 'Très grande']]} />
          <Segments nom="Apparence" valeur={reglages.apparence} changer={(apparence) => void modifier({ apparence })}
            options={[['auto', 'Automatique'], ['clair', 'Claire'], ['sombre', 'Sombre']]} />
          <Bascule nom="Marquer comme lu à l’ouverture" valeur={reglages.luAuto} changer={(luAuto) => void modifier({ luAuto })} />
          <Segments nom="Un sujet lu revient quand de nouveaux médias en parlent" valeur={reglages.misAJour}
            changer={(misAJour) => void modifier({ misAJour })} options={[[1, '1 média'], [2, '2'], [3, '3'], [5, '5']]} />
        </Bloc>,
      },
    ]],
    ['Mes données', [
      {
        titre: 'Sauvegarde', icone: 'sauvegarde', resume: reglages.sauvegardeAuto ? `${reglages.sauvegardeFrequence === 'jour' ? 'Chaque jour' : 'Chaque semaine'}, ${reglages.sauvegardeHeure.replace(':', ' h ')}` : 'Manuelle',
        contenu: <>
          <Donnees reglages={reglages} modifier={modifier} signaler={signaler} importe={(r) => { recevoir(r); chargerSources(); }} />
        </>,
      },
      {
        titre: 'Conservation', icone: 'duree', resume: `${reglages.conservation} jours`,
        contenu: <Bloc>
          <Segments nom="Durée de conservation des articles et des déjà lus" valeur={reglages.conservation} changer={(conservation) => {
            if (conservation > reglages.conservation || confirm(`Les articles de plus de ${conservation} jours seront supprimés définitivement. Continuer ?`)) void modifier({ conservation });
          }} options={[[45, '45 jours'], [90, '90'], [180, '180'], [365, '365']]} />
          <p className="discret">Les favoris sont gardés sans limite.</p>
        </Bloc>,
      },
    ]],
    ['Suivi et aide', [
      {
        titre: 'Journal', icone: 'journal', probleme: !!problemes?.length,
        resume: problemes ? (problemes.length ? `${problemes.length} problème${problemes.length > 1 ? 's' : ''}` : 'Tout fonctionne') : '',
        contenu: <Journal problemes={problemes} signaler={signaler} />,
      },
      {
        titre: 'Installer sur l’appareil', icone: 'telephone',
        contenu: <Bloc>
          <p><b>iPhone, iPad :</b> dans Safari, touchez Partager, puis « Sur l’écran d’accueil ».</p>
          <p><b>Android :</b> dans Chrome, touchez ⋮, puis « Ajouter à l’écran d’accueil ».</p>
          <p><b>PC :</b> au clavier, J et K pour circuler, Entrée pour ouvrir, L pour lu, F pour favori, Échap pour fermer.</p>
        </Bloc>,
      },
    ]],
  ];
  return <Navigation groupes={groupes} pied={version && <p className="etat version">Briefing, version {version}</p>} />;
}
