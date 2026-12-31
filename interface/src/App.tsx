import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, lire, quand, THEMES, type Alerte, type Alertes, type Briefing, type Evenement, type EvenementDetail, type Liste, type Niveau, type Nombres, type Probleme, type Reglages, type SujetBriefing, type Tri } from './api.ts';
import { Bandeau, Jaunes, NonVerifiees } from './Bandeau.tsx';
import { jourLong, PageBriefing } from './Briefing.tsx';
import { Carte, type Actions } from './Carte.tsx';
import { Detail } from './Detail.tsx';
import { Icone, type NomIcone } from './icones.tsx';
import { ajouterSuite, ajusterDates, annoncer, cle, heureActualisation, JOURS_MAX, repereMort } from './listes.ts';
import { Parametres } from './Parametres.tsx';
import { Tirage } from './Tirage.tsx';

type Onglet = 'briefing' | 'fil' | 'favoris' | 'lus' | 'parametres';
type Periode = '24h' | 'aujourdhui' | 'hier' | '7j' | 'plage';
interface Choix { niveau: Niveau; theme: string; tri: Tri; periode: Periode; du: string; au: string }
interface Confirmation { nombre: number; quoi: string; action: () => void }
interface Message { texte: string; annuler?: () => void }

const ONGLETS: [Onglet, string, NomIcone][] = [
  ['briefing', 'Briefing', 'briefing'], ['fil', 'Actualités', 'actualites'], ['favoris', 'Favoris', 'favori'], ['lus', 'Déjà lus', 'lu'], ['parametres', 'Paramètres', 'parametres'],
];
const PERIODES: [Periode, string][] = [
  ['24h', 'Dernières 24 heures'], ['aujourdhui', 'Aujourd’hui'], ['hier', 'Hier'], ['7j', '7 derniers jours'], ['plage', 'Dates au choix'],
];
const TRIS: [Tri, string][] = [['importance', 'Importance'], ['date', 'Plus récents'], ['interets', 'Mes intérêts']];

const jourIso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const CHOIX_DEPART: Choix = { niveau: 'essentiel', theme: '', tri: 'importance', periode: '24h', du: jourIso(new Date()), au: jourIso(new Date()) };

/** Début du jour, décalé en jours de calendrier (juste même au changement d'heure). */
function minuit(decalage = 0, base = new Date()): number {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + decalage).getTime();
}

function requete(vue: 'fil' | 'lus', c: Choix): URLSearchParams {
  const p = new URLSearchParams({ vue, tri: c.tri });
  if (vue === 'lus') return p;
  p.set('niveau', c.niveau);
  if (c.theme) p.set('theme', c.theme);
  const jour = (iso: string) => new Date(`${iso}T00:00`);
  const bornes: Record<Periode, [number, number?]> = {
    '24h': [Date.now() - 86_400_000],
    aujourdhui: [minuit()],
    hier: [minuit(-1), minuit()],
    '7j': [minuit(-6)],
    plage: [minuit(0, jour(c.du)), minuit(1, jour(c.au))],
  };
  const [debut, fin] = bornes[c.periode];
  p.set('debut', String(debut));
  if (fin) p.set('fin', String(fin));
  return p;
}

function useChoix() {
  const [choix, setChoix] = useState<Choix>(() => {
    try {
      const c = { ...CHOIX_DEPART, ...JSON.parse(localStorage.getItem('choix') ?? '{}') };
      if (c.niveau === 'pubs') c.niveau = 'essentiel';
      // Des dates choisies un autre jour n'ont plus de sens au retour.
      return c.periode === 'plage' ? { ...c, periode: '24h' } : { ...c, du: CHOIX_DEPART.du, au: CHOIX_DEPART.au };
    } catch {
      return CHOIX_DEPART;
    }
  });
  const modifier = useCallback((m: Partial<Choix>) => setChoix((c) => {
    const n = { ...c, ...m };
    localStorage.setItem('choix', JSON.stringify(n));
    return n;
  }), []);
  return [choix, modifier] as const;
}

/** Compter sept jours ou plus occupe longtemps le serveur : pas à chaque minute ni à chaque geste. */
const PAUSE_LONGUES = 5 * 60_000;
const MIN_RECHERCHE = 2;
const simplifier = (t: string) => ` ${t.replace(/œ/gi, 'oe').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')}`;
/** Même règle que le serveur, pour les favoris, déjà tous chargés. */
const correspond = (e: EvenementDetail, texte: string) => {
  const contenu = simplifier([e.titre, e.chapo, ...e.medias, ...e.articles.flatMap((a) => [a.titre, a.chapo, a.source])].join(' '));
  return simplifier(texte).split(' ').filter(Boolean).every((m) => contenu.includes(` ${m.length > 3 ? m.replace(/[sx]$/, '') : m}`));
};

export function App() {
  const [onglet, setOnglet] = useState<Onglet>('briefing');
  const [reglages, setReglages] = useState<Reglages | null>(null);
  const [choix, modifierChoix] = useChoix();
  const [recue, setListe] = useState<Liste & { pour: Onglet; recueLe: number } | null>(null);
  // Une liste n'est montrée que dans l'onglet qui l'a demandée : les données diffèrent d'un onglet à l'autre.
  const liste = recue?.pour === onglet ? recue : null;
  const affiches = useRef<Evenement[]>([]);
  affiches.current = liste?.evenements ?? [];
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const dernierBriefing = useRef<Briefing | null>(null);
  const [alertes, setAlertes] = useState<Alertes | null>(null);
  /** Dernière vérification réussie (0 : aucune), quand le serveur ne répond plus aux demandes d'alertes. */
  const [alertesPerdues, setAlertesPerdues] = useState<number | null>(null);
  const alertesLe = useRef(0);
  const [problemes, setProblemes] = useState<Probleme[] | null>(null);
  /** Nombres des boutons du menu, tels que le serveur ou la dernière liste les a donnés. */
  const [nombres, setNombres] = useState<Partial<Nombres>>({});
  const [jour, setJour] = useState<string | null>(null);
  const [modifs, setModifs] = useState<Record<string, Partial<Evenement>>>({});
  const [ouvert, setOuvert] = useState<Evenement | null>(null);
  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [enCours, setEnCours] = useState(false);
  /** Actualisation demandée par le bouton ou en tirant la liste. */
  const [actualisation, setActualisation] = useState(false);
  /** Texte de la recherche ; null quand elle est fermée. */
  const [saisie, setSaisie] = useState<string | null>(null);
  const saisieActuelle = useRef(saisie);
  saisieActuelle.current = saisie;
  const [recherche, setRecherche] = useState('');
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const fenetre = useRef<HTMLDialogElement>(null);
  // Les favoris sont triés sur place : inutile de les redemander à chaque lettre.
  const texteServeur = onglet === 'fil' || onglet === 'lus' ? recherche : '';
  const feuille = useRef<HTMLDialogElement>(null);
  const demande = useRef(0);
  const chargeLe = useRef(0);
  /** Filtres de la liste affichée : la suite et « Tout lu » portent sur la même période. */
  const filtres = useRef(new URLSearchParams());

  const signaler = useCallback((x: unknown) => setMessage({ texte: x instanceof Error ? x.message : String(x) }), []);

  const sansReglages = useRef(true);
  /** Derniers réglages confirmés par le serveur, et changements en cours d'envoi. */
  const confirmes = useRef<Reglages | null>(null);
  const envois = useRef({ total: 0, enCours: 0, file: Promise.resolve() });
  const recevoirReglages = useCallback((r: Reglages) => {
    sansReglages.current = false;
    if (JSON.stringify(r) !== JSON.stringify(confirmes.current)) confirmes.current = r;
    if (!envois.current.enCours) setReglages(confirmes.current);
  }, []);
  const chargerReglages = useCallback(async () => {
    const { total } = envois.current;
    const r = await lire<Reglages>('reglages');
    // Un changement parti entre-temps rend cette réponse dépassée.
    if (total === envois.current.total) recevoirReglages(r);
  }, [recevoirReglages]);
  /** Montre le changement aussitôt, puis l'envoie après les précédents : sur un réseau lent, aucun n'est perdu. */
  const changerReglages = useCallback((apercu: (r: Reglages) => Reglages, envoi: () => Promise<Reglages>): Promise<void> => {
    const e = envois.current;
    e.total++;
    e.enCours++;
    setReglages((r) => r && apercu(r));
    e.file = e.file.then(envoi).then((r) => { confirmes.current = r; }, signaler).then(() => {
      if (!--e.enCours) setReglages(confirmes.current);
    });
    return e.file;
  }, [signaler]);

  /**
   * `discret` : nouvel essai automatique, qui laisse le message d'erreur affiché en attendant. `nouveauxDepuis` : compte ce qui est arrivé depuis.
   * Rend la liste reçue, l'erreur, ou rien si une autre demande a pris la place.
   */
  const charger = useCallback(async (depuis = 0, discret = false, nouveauxDepuis?: number): Promise<Liste | Error | void> => {
    // Sans les réglages, pas d'alertes : ils sont redemandés tant qu'ils manquent.
    if (sansReglages.current) void chargerReglages().then(() => onglet === 'parametres' && setErreur(''), (x: Error) => onglet === 'parametres' && setErreur(x.message));
    if (onglet === 'parametres') return;
    const numero = ++demande.current;
    setEnCours(true);
    if (!depuis && !discret) setErreur('');
    try {
      let recue: Liste;
      if (onglet === 'briefing') {
        const r = await lire<{ briefing: Briefing | null }>(`briefing${jour ? `?jour=${jour}` : ''}`);
        if (numero !== demande.current) return;
        setBriefing(r.briefing);
        dernierBriefing.current = r.briefing;
        recue = { total: r.briefing?.sujets.length ?? 0, evenements: r.briefing?.sujets ?? [] };
      } else if (onglet === 'favoris') {
        const favoris = await lire<EvenementDetail[]>('favoris');
        recue = { total: favoris.length, evenements: favoris };
      } else {
        if (!depuis) {
          filtres.current = onglet === 'fil' && texteServeur ? new URLSearchParams({ vue: 'recherche' }) : requete(onglet, choix);
          if (texteServeur) filtres.current.set('texte', texteServeur);
        }
        const p = new URLSearchParams(filtres.current);
        p.set('depuis', String(depuis));
        if (nouveauxDepuis !== undefined && p.get('vue') === 'fil') p.set('nouveauxDepuis', String(nouveauxDepuis));
        recue = await lire<Liste>(`evenements?${p}`);
      }
      // Une réponse arrivée après un changement de filtre est ignorée.
      if (numero !== demande.current) return;
      if (depuis) {
        const suite = ajouterSuite(affiches.current, depuis, recue);
        if (!suite) {
          scrollTo(0, 0);
          setMessage({ texte: 'De nouveaux sujets sont arrivés' });
          return dernierCharger.current();
        }
        setListe((l) => ({ ...recue, ...suite, le: l?.le, pour: onglet, recueLe: l?.recueLe ?? Date.now() }));
      } else {
        setErreur('');
        chargeLe.current = Date.now();
        setListe({ ...recue, pour: onglet, recueLe: chargeLe.current });
        setModifs({});
      }
      return recue;
    } catch (x) {
      if (numero !== demande.current) return;
      if (depuis) signaler(x);
      else setErreur((x as Error).message);
      return x as Error;
    } finally {
      if (numero === demande.current) setEnCours(false);
    }
  }, [onglet, choix, jour, texteServeur, signaler, chargerReglages]);

  // « Annuler » peut être touché après un changement d'onglet ou de filtre : il recharge la liste affichée à ce moment-là.
  const dernierCharger = useRef(charger);
  dernierCharger.current = charger;

  // La recherche part quand la frappe s'arrête.
  useEffect(() => {
    const texte = (saisie ?? '').trim();
    const minuterie = setTimeout(() => setRecherche(texte.length < MIN_RECHERCHE ? '' : texte), texte ? 300 : 0);
    return () => clearTimeout(minuterie);
  }, [saisie]);

  useEffect(() => { if (confirmation) fenetre.current?.showModal(); }, [confirmation]);

  // Après une panne, l'application se rétablit seule : au retour du réseau, sinon toutes les 15 secondes.
  useEffect(() => {
    if (!erreur) return;
    const reprendre = () => { if (document.visibilityState === 'visible') void dernierCharger.current(0, true); };
    const minuterie = setInterval(reprendre, 15_500);
    addEventListener('online', reprendre);
    return () => {
      clearInterval(minuterie);
      removeEventListener('online', reprendre);
    };
  }, [erreur]);
  // Dans Actualités, la liste donne déjà son nombre. Une recherche ou les publicités écartées ne le changent pas.
  const filCompte = onglet === 'fil' && !recherche && choix.niveau !== 'pubs';
  const cleFil = reglages && JSON.stringify([choix.niveau === 'tout', choix.theme, choix.periode, choix.du, choix.au, reglages.themes, reglages.motsFavoris, reglages.motsExclus, reglages.antiPub]);
  const filConnu = useRef({ cle: '', le: 0 });
  const demandeNombres = useRef(0);
  const compter = useCallback(async () => {
    if (!cleFil || document.visibilityState !== 'visible') return;
    const longue = choix.periode === '7j' || choix.periode === 'plage';
    const avecFil = !filCompte && !(longue && filConnu.current.cle === cleFil && Date.now() - filConnu.current.le < PAUSE_LONGUES);
    const numero = ++demandeNombres.current;
    try {
      const n = await lire<Nombres>(`nombres${avecFil ? `?${requete('fil', choix.niveau === 'pubs' ? { ...choix, niveau: 'essentiel' } : choix)}` : ''}`);
      if (numero !== demandeNombres.current) return;
      if (avecFil) filConnu.current = { cle: cleFil, le: Date.now() };
      setNombres((a) => ({ ...a, ...n }));
    } catch {
      // Serveur injoignable : les derniers nombres restent affichés, et la panne est annoncée ailleurs.
    }
  }, [cleFil, filCompte, choix]);
  const dernierCompter = useRef(compter);
  dernierCompter.current = compter;
  useEffect(() => { void compter(); }, [compter, onglet]);

  const actualiserAlertes = useRef(() => {});
  const actualisationEnCours = useRef(false);
  /** Demandée par le bouton ou le geste : l'icône tourne assez longtemps pour être vue, puis un message donne le résultat. */
  const actualiserListe = async () => {
    if (actualisationEnCours.current) return;
    actualisationEnCours.current = true;
    setActualisation(true);
    actualiserAlertes.current();
    const prepareLe = briefing?.prepareLe;
    const sujets = briefing?.sujets.length ?? 0;
    try {
      const [r] = await Promise.all([charger(0, false, liste?.le), new Promise((ok) => setTimeout(ok, 600))]);
      if (!r) return;
      if (r instanceof Error) setMessage({ texte: r.message.split('. ')[0]! });
      else if (onglet !== 'briefing') setMessage({ texte: annoncer(liste?.le ? r.nouveaux : undefined) });
      else {
        const recu = dernierBriefing.current;
        setMessage({ texte: recu && recu.prepareLe !== prepareLe ? 'Nouveau briefing' : annoncer(Math.max(0, r.total - sujets)) });
      }
    } finally {
      actualisationEnCours.current = false;
      setActualisation(false);
    }
  };

  useEffect(() => {
    // Pendant une recherche, les résultats précédents restent affichés jusqu'aux suivants.
    if (!texteServeur) setListe(null);
    scrollTo(0, 0);
    void charger();
  }, [charger, texteServeur]);

  // Les alertes et les problèmes suivent les lieux et les réglages, puis se rafraîchissent tant que l'écran est visible.
  const reglesAlerte = reglages && JSON.stringify([reglages.lieux, reglages.alerteMeteo, reglages.alerteCrues, reglages.alerteActu, reglages.alerteImportante]);
  useEffect(() => {
    const actualiser = () => {
      if (document.visibilityState !== 'visible') return;
      if (sansReglages.current) return void chargerReglages().catch(() => setAlertesPerdues(alertesLe.current));
      // Ils ont pu changer sur un autre appareil.
      chargerReglages().catch(() => {});
      lire<Alertes>('alertes').then((a) => {
        alertesLe.current = Date.now();
        setAlertesPerdues(null);
        setAlertes(a);
      }, () => setAlertesPerdues(Date.now() - alertesLe.current > 150_000 ? alertesLe.current : null));
      lire<Probleme[]>('problemes').then(setProblemes, () => {});
      void dernierCompter.current();
    };
    actualiserAlertes.current = actualiser;
    actualiser();
    const minuterie = setInterval(actualiser, 60_000);
    document.addEventListener('visibilitychange', actualiser);
    addEventListener('online', actualiser);
    addEventListener('focus', actualiser);
    return () => {
      clearInterval(minuterie);
      removeEventListener('online', actualiser);
      removeEventListener('focus', actualiser);
      document.removeEventListener('visibilitychange', actualiser);
    };
  }, [reglesAlerte, chargerReglages]);

  // Au retour dans l'application après 10 minutes, la liste est rafraîchie.
  useEffect(() => {
    const revenir = () => {
      if (document.visibilityState === 'visible' && !ouvert && Date.now() - chargeLe.current > 600_000) void charger();
    };
    document.addEventListener('visibilitychange', revenir);
    return () => document.removeEventListener('visibilitychange', revenir);
  }, [charger, ouvert]);

  useEffect(() => {
    const racine = document.documentElement.dataset;
    racine.apparence = reglages?.apparence ?? 'auto';
    racine.taille = reglages?.tailleTexte ?? 'normal';
  }, [reglages]);

  useEffect(() => {
    if (!message) return;
    const minuterie = setTimeout(() => setMessage(null), 7000);
    return () => clearTimeout(minuterie);
  }, [message]);

  // Le bouton « retour » du téléphone ferme le détail, puis la recherche.
  useEffect(() => {
    // Après un rechargement, plus rien n'est ouvert : l'ancien repère fausserait le retour suivant.
    if (history.state) history.replaceState(null, '');
    const retour = () => {
      setOuvert(null);
      if (!history.state?.recherche) setSaisie(null);
      if (repereMort(history.state, saisieActuelle.current !== null)) history.back();
    };
    addEventListener('popstate', retour);
    return () => removeEventListener('popstate', retour);
  }, []);
  const fermer = useCallback(() => {
    if (history.state?.detail) history.back();
    else setOuvert(null);
  }, []);
  const ouvrirRecherche = () => {
    if (!history.state?.recherche) history.pushState({ ...history.state, recherche: true }, '');
    setSaisie('');
  };
  const fermerRecherche = () => {
    // Un sujet ouvert à côté, sur PC, reste affiché.
    if (history.state?.recherche && !ouvert) history.back();
    else setSaisie(null);
  };

  const aJour = useCallback((e: Evenement): Evenement => ({ ...e, ...modifs[cle(e)] }), [modifs]);
  const noter = useCallback((e: Evenement, m: Partial<Evenement>) =>
    setModifs((tous) => ({ ...tous, [cle(e)]: { ...tous[cle(e)], ...m } })), []);

  const actions = useMemo<Actions>(() => {
    const marquer = async (e: Evenement, lu: boolean) => {
      noter(e, { lu, misAJour: false });
      try {
        await api('POST', 'lus', { ids: [e.id], lu });
        void dernierCompter.current();
        return true;
      } catch (x) {
        noter(e, { lu: e.lu, misAJour: e.misAJour });
        signaler(x);
        return false;
      }
    };
    const retirer = async (e: Evenement, favori: number, retire: boolean) => {
      noter(e, { favori: retire ? null : favori });
      try {
        await api('PATCH', `favoris/${favori}`, { retire });
        void dernierCompter.current();
        if (retire) setMessage({ texte: 'Retiré des favoris', annuler: () => void retirer(e, favori, false) });
      } catch (x) {
        noter(e, { favori: retire ? favori : null });
        signaler(x);
      }
    };
    return {
      ouvrir(e) {
        if (!history.state?.detail) history.pushState({ ...history.state, detail: true }, '');
        setOuvert(e);
        if (reglages?.luAuto && e.id !== null && !e.lu) void marquer(e, true);
      },
      async lu(e) {
        if (await marquer(e, !e.lu)) {
          setMessage({ texte: e.lu ? 'Marqué comme non lu' : 'Marqué comme lu', annuler: () => void marquer(e, e.lu) });
        }
      },
      async favori(e) {
        if (e.favori !== null) return retirer(e, e.favori, true);
        try {
          const { favori } = await api<{ favori: number }>('PUT', `evenements/${e.id}/favori`);
          noter(e, { favori });
          void dernierCompter.current();
          setMessage({ texte: 'Ajouté aux favoris', annuler: () => void retirer(e, favori, true) });
        } catch (x) {
          signaler(x);
        }
      },
      async avis(e, valeur) {
        const avis = e.avis === valeur ? 0 : valeur;
        noter(e, { avis });
        try {
          await api('PUT', `evenements/${e.id}/avis`, { valeur: avis });
        } catch (x) {
          noter(e, { avis: e.avis });
          signaler(x);
        }
      },
    };
  }, [noter, reglages?.luAuto, signaler]);

  // Un sujet traité quitte la liste, sans déplacer les autres avant l'action.
  const visibles = (liste?.evenements ?? []).map(aJour).filter((e) =>
    (onglet === 'favoris' && recherche && !correspond(e as EvenementDetail, recherche) ? false
      : onglet === 'briefing' ? true : onglet === 'fil' ? !!recherche || !e.lu : onglet === 'lus' ? e.lu : e.favori !== null));
  const partis = (liste?.evenements.length ?? 0) - visibles.length;
  const total = (liste?.total ?? 0) - partis;
  const aLire = visibles.filter((e) => !e.lu && e.id !== null);
  /** Nombre de l'onglet affiché, pris dans sa liste : il suit aussitôt chaque geste. */
  const direct: Partial<Nombres> = !liste ? {} : filCompte ? { fil: total }
    : onglet === 'briefing' && !jour ? { briefing: aLire.length }
    : onglet === 'favoris' ? { favoris: liste.evenements.map(aJour).filter((e) => e.favori !== null).length } : {};
  const cleDirect = JSON.stringify(direct);
  // Seulement quand ce nombre change : juste après un changement de filtre, la liste est encore l'ancienne.
  useEffect(() => {
    const n = JSON.parse(cleDirect) as Partial<Nombres>;
    setNombres((a) => ({ ...a, ...n }));
    if (n.fil !== undefined && cleFil) filConnu.current = { cle: cleFil, le: Date.now() };
  }, [cleDirect]);
  const detail = ouvert && aJour(ouvert);
  // Sans réseau, une alerte terminée ne doit pas rester affichée.
  const enVigueur = (alertes?.alertes ?? []).filter((a) => !a.fin || a.fin > Date.now());

  /** Après « Tout lu » ou son annulation : la liste affichée et les nombres des boutons. */
  const relire = () => Promise.all([dernierCharger.current(), dernierCompter.current()]);

  const toutLu = async () => {
    // Un sujet reçu après l'affichage de la liste n'a pas été vu : il reste à lire.
    const p = new URLSearchParams(filtres.current);
    if (liste?.le) p.set('vu', String(liste.le));
    try {
      const { ids } = await api<{ ids: number[] }>('POST', `lus/tout?${p}`);
      await relire();
      setMessage({
        texte: `${ids.length} sujet${ids.length > 1 ? 's' : ''} marqué${ids.length > 1 ? 's' : ''} comme lu${ids.length > 1 ? 's' : ''}`,
        annuler: () => void api('POST', 'lus', { ids, lu: false }).then(relire, signaler),
      });
    } catch (x) {
      signaler(x);
    }
  };

  const finirBriefing = async () => {
    const ids = aLire.map((e) => e.id!);
    const marquer = async (lu: boolean) => {
      await api('POST', 'lus', { ids, lu });
      await relire();
    };
    try {
      await marquer(true);
      setMessage({ texte: 'Briefing marqué comme lu', annuler: () => void marquer(false).catch(signaler) });
    } catch (x) {
      signaler(x);
    }
  };

  const demanderToutLu = () => setConfirmation(onglet === 'briefing'
    ? { nombre: aLire.length, quoi: 'du briefing', action: () => void finirBriefing() }
    : { nombre: total, quoi: [choix.niveau === 'essentiel' ? 'de « L’essentiel »' : choix.niveau === 'pubs' ? 'écartés par le filtre anti-pub' : 'de « Tout voir »',
      choix.theme && `, thème ${THEMES[choix.theme]}`].filter(Boolean).join(''), action: () => void toutLu() });

  const masquerAlerte = (a: Alerte) => void api<Alertes>('POST', 'alertes/masquer', { cle: a.cle }).then(setAlertes, signaler);
  const lireAlerte = (a: Alerte) => void lire<EvenementDetail>(`evenements/${a.evenement}`).then(actions.ouvrir, signaler);
  const testerAlerte = () => void api<Alertes>('POST', 'alertes/test').then((r) => {
    setAlertes(r);
    scrollTo({ top: 0, behavior: 'smooth' });
  }, signaler);

  // Clavier sur PC : J et K pour circuler, L, F, Entrée et Échap.
  useEffect(() => {
    const touche = (ev: KeyboardEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || feuille.current?.open || fenetre.current?.open) return;
      if ((ev.target as HTMLElement).closest('input, select, textarea')) return;
      const t = ev.key.toLowerCase();
      if (t === 'escape' && ouvert) return fermer();
      if (onglet === 'parametres') return;
      const cartes = [...document.querySelectorAll<HTMLElement>('[data-carte]')];
      const rang = cartes.indexOf(document.activeElement?.closest<HTMLElement>('[data-carte]') ?? null!);
      if (t === 'j' || t === 'k') {
        ev.preventDefault();
        const suivante = cartes[Math.max(0, Math.min(cartes.length - 1, rang + (t === 'j' ? 1 : -1)))];
        suivante?.querySelector<HTMLElement>('.titre')?.focus();
        suivante?.scrollIntoView({ block: 'center' });
        return;
      }
      const cible = rang >= 0 ? visibles.find((e) => cle(e) === cartes[rang]!.dataset.carte) : detail;
      if (!cible) return;
      if (t === 'l' && cible.id !== null) {
        actions.lu(cible);
        cartes[rang + 1]?.querySelector<HTMLElement>('.titre')?.focus();
      }
      if (t === 'f') actions.favori(cible);
    };
    addEventListener('keydown', touche);
    return () => removeEventListener('keydown', touche);
  });

  const aller = (o: Onglet) => {
    const pas = (ouvert && history.state?.detail ? 1 : 0) + (saisie !== null && history.state?.recherche ? 1 : 0);
    if (pas) history.go(-pas);
    setOuvert(null);
    if (o === onglet) {
      if (history.state?.reglage) history.back();
      scrollTo({ top: 0, behavior: 'smooth' });
      void charger();
    }
    setOnglet(o);
    setSaisie(null);
    setRecherche('');
    setJour(null);
  };

  const montrer = (niveau: Niveau) => {
    modifierChoix({ niveau });
    scrollTo({ top: 0 });
  };
  const choisirDate = (change: 'du' | 'au', date: string) => {
    if (!date) return;
    // Année en cours de frappe au clavier (« 0002 ») : l'autre date ne suit pas.
    if (date < '2000') return modifierChoix({ [change]: date });
    const { limite, ...dates } = ajusterDates(change === 'du' ? date : choix.du, change === 'au' ? date : choix.au, change);
    modifierChoix(dates);
    if (limite) setMessage({ texte: `${JOURS_MAX} jours au plus : la date de ${change === 'du' ? 'fin' : 'début'} a été ajustée` });
  };
  const themes = reglages?.themes.filter((t) => t.actif) ?? [];
  const actualisee = liste && <> · <span className="actualisee">actualisé {heureActualisation(liste.recueLe)}</span></>;
  const sansLieu = saisie === null && choix.theme === 'local' && reglages?.lieux.length === 0;
  const reglette = (
    <div className="reglette">
      <label>Période<select value={choix.periode} onChange={(e) => modifierChoix({ periode: e.target.value as Periode })}>
        {PERIODES.map(([v, nom]) => <option key={v} value={v}>{nom}</option>)}</select></label>
      {choix.periode === 'plage' && <>
        <label>Du<input type="date" value={choix.du} max={jourIso(new Date())} onChange={(e) => choisirDate('du', e.target.value)} /></label>
        <label>Au<input type="date" value={choix.au} max={jourIso(new Date())} onChange={(e) => choisirDate('au', e.target.value)} /></label>
        <p className="limite">{JOURS_MAX} jours au plus</p>
      </>}
      <label>Trier par<select value={choix.tri} onChange={(e) => modifierChoix({ tri: e.target.value as Tri })}>
        {TRIS.map(([v, nom]) => <option key={v} value={v}>{nom}</option>)}</select></label>
    </div>
  );

  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  const { briefing: nBriefing = 0, fil: nFil = 0, favoris: nFavoris = 0 } = { ...nombres, ...direct };
  const nProblemes = problemes?.length ?? 0;
  const reperes: Partial<Record<Onglet, { n: number; classe: string; dit: string }>> = {
    briefing: { n: nBriefing, classe: 'repere sujets', dit: `${pluriel(nBriefing, 'sujet')} à lire` },
    fil: { n: nFil, classe: 'repere sujets', dit: `${pluriel(nFil, 'sujet')} à lire` },
    favoris: { n: nFavoris, classe: 'repere favoris', dit: pluriel(nFavoris, 'favori') },
    parametres: { n: nProblemes, classe: 'repere', dit: `${pluriel(nProblemes, 'problème')} en cours` },
  };

  return (
    <div className="application" data-detail={!!detail} data-onglet={saisie === null ? onglet : 'recherche'}>
      <div className="bas">
        {onglet === 'fil' && saisie === null && (
          <div className="themes" role="group" aria-label="Thèmes">
            <button className="puce filtre" aria-label="Période et tri" onClick={() => feuille.current?.showModal()}><Icone nom="filtrer" /></button>
            {[{ id: '', nom: 'Tout' }, ...themes.map((t) => ({ id: t.id, nom: THEMES[t.id]! }))].map((t) => (
              <button key={t.id} className="puce" aria-pressed={choix.theme === t.id}
                onClick={() => modifierChoix({ theme: t.id })}>{t.nom}</button>))}
          </div>)}
        <nav aria-label="Navigation principale">
          <p className="marque">Briefing</p>
          {ONGLETS.map(([id, nom, icone]) => { const r = reperes[id]; return (
            <button key={id} aria-current={onglet === id ? 'page' : undefined} onClick={() => aller(id)}>
              <Icone nom={icone} /><span>{nom}</span>
              {!!r?.n && <span className={r.classe} aria-label={r.dit}>{r.n > 99 ? '99+' : r.n}</span>}</button>); })}
        </nav>
      </div>

      <Tirage actif={onglet !== 'parametres' && !(detail && innerWidth < 960)} enCours={actualisation} lancer={() => void actualiserListe()} />
      <main>
        <Bandeau alertes={enVigueur} masquer={masquerAlerte} lire={lireAlerte} />
        {onglet === 'parametres' ? (reglages
          ? <Parametres reglages={reglages} changer={changerReglages} recevoir={recevoirReglages} signaler={signaler} alertes={alertes} testerAlerte={testerAlerte} problemes={problemes} />
          : erreur ? <div className="etat" role="alert"><h2>Impossible de charger les paramètres</h2><p>{erreur}</p>
              <button className="primaire" onClick={() => void charger()}>Réessayer</button></div> : <p className="etat">Chargement…</p>) : <>
          <header className="tete">
            <h1>{onglet === 'briefing' && briefing ? jourLong(briefing.jour) : ONGLETS.find(([id]) => id === onglet)![1]}</h1>
            {onglet === 'briefing' && briefing && <p>{aLire.length ? `${aLire.length} à lire sur ${total}` : `${total} sujets`} · préparé {quand(briefing.prepareLe)}{actualisee}</p>}
            {onglet !== 'briefing' && liste && <p>{total} sujet{total > 1 ? 's' : ''}
              {recherche ? ' · recherche' : onglet === 'fil' && ` · ${PERIODES.find(([v]) => v === choix.periode)![1].toLowerCase()}`}{actualisee}</p>}
            <div className="outils">
              {(onglet === 'briefing' || (onglet === 'fil' && saisie === null)) && aLire.length > 0
                && <button className="tout-lu" title="Tout marquer comme lu" onClick={demanderToutLu}><Icone nom="lu" />Tout lu</button>}
              {onglet !== 'briefing' && <button className="rond" aria-label="Rechercher" title="Rechercher" aria-pressed={saisie !== null}
                onClick={saisie === null ? ouvrirRecherche : fermerRecherche}><Icone nom="chercher" /></button>}
              <button className="rond" aria-label="Actualiser" title="Actualiser" aria-busy={enCours || actualisation} onClick={() => void actualiserListe()}><Icone nom="actualiser" /></button>
            </div>
          </header>
          {saisie !== null && <div className="recherche"><Icone nom="chercher" />
            <input type="search" enterKeyHint="search" autoFocus maxLength={100} value={saisie} placeholder="Titre, résumé ou média"
              aria-label={onglet === 'fil' ? 'Rechercher dans tous les articles conservés' : onglet === 'favoris' ? 'Rechercher dans les favoris' : 'Rechercher dans les sujets lus'}
              onChange={(e) => setSaisie(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') fermerRecherche(); if (e.key === 'Enter') e.currentTarget.blur(); }} />
            <button className="rond" aria-label="Fermer la recherche" onClick={fermerRecherche}><Icone nom="fermer" /></button></div>}
          {onglet === 'fil' && saisie !== null && !recherche && <p className="discret aide-recherche">Dans tous les articles conservés, même déjà lus ou écartés.</p>}
          {onglet === 'fil' && saisie === null && <div className="reglette-pc">{reglette}</div>}
          {onglet === 'fil' && saisie === null && (choix.niveau === 'pubs'
            ? <div className="ecartes"><p><b>Écartés par le filtre anti-pub</b><small>Un article utile s’y trouve ? Coupez le filtre dans Paramètres → Filtre anti-pub.</small></p>
              <button className="secondaire" onClick={() => montrer('tout')}>Retour</button></div>
            : <div className="niveaux segments" role="group" aria-label="Sujets affichés"><div>
              <button aria-pressed={choix.niveau === 'essentiel'} onClick={() => montrer('essentiel')}>L’essentiel</button>
              <button aria-pressed={choix.niveau === 'tout'} onClick={() => montrer('tout')}>Tout voir</button></div></div>)}
          {sansLieu && <div className="etat"><h2>Choisissez votre ville</h2>
            <p>L’actualité locale a besoin d’un lieu.</p>
            <button className="primaire" onClick={() => aller('parametres')}>Ouvrir les paramètres</button></div>}
          {erreur && <div className="etat" role="alert"><h2>Impossible de charger la liste</h2><p>{erreur}</p>
            <button className="primaire" onClick={() => void charger()}>Réessayer</button></div>}
          {!liste && !erreur && <p className="etat">Chargement…</p>}
          {onglet === 'briefing' && !jour && <><NonVerifiees muets={alertes?.muets ?? []} incertains={alertes?.incertains ?? []} serveurDepuis={alertesPerdues} /><Jaunes alertes={enVigueur} /></>}
          {onglet === 'briefing' ? liste && !erreur && (briefing
            ? <PageBriefing briefing={briefing} sujets={visibles as SujetBriefing[]} actions={actions} choisi={detail && cle(detail)}
                aller={setJour} voirTout={() => aller('fil')} marquerLus={demanderToutLu} />
            : <div className="etat"><h2>Le premier briefing se prépare</h2><p>Il arrive après la première collecte, dans quelques minutes.</p>
                <button className="primaire" onClick={() => void charger()}>Actualiser</button></div>) : <>
          <ul className="liste">
            {visibles.map((e) => <Carte key={cle(e)} e={e} actions={actions} griser={onglet === 'fil'} choisie={!!detail && cle(detail) === cle(e)} />)}
          </ul>
          {liste && !erreur && (onglet !== 'favoris' && visibles.length < total
            ? <button className="secondaire large" disabled={enCours}
                onClick={() => void charger(onglet === 'lus' || !recherche ? visibles.length : liste.evenements.length)}>Afficher la suite</button>
            : recherche ? <div className="etat"><h2>{visibles.length ? 'C’est tout' : 'Aucun résultat'}</h2>
                {!visibles.length && <p>Essayez un seul mot, ou le début d’un mot.</p>}</div>
            : !sansLieu && <div className="etat">
                <h2>{onglet === 'fil' ? 'Vous êtes à jour' : visibles.length ? 'C’est tout' : onglet === 'favoris' ? 'Aucun favori' : 'Aucun sujet lu'}</h2>
                <p>{onglet === 'fil' ? (choix.niveau === 'essentiel' ? 'Vous avez vu l’essentiel pour ces filtres.' : 'Aucun autre sujet pour ces filtres.')
                  : onglet === 'favoris' ? 'Glissez un sujet vers la gauche, ou touchez l’étoile, pour le garder ici.'
                    : 'Glissez un sujet vers la droite, ou touchez « Lu », pour le ranger ici.'}</p>
                {onglet === 'fil' && choix.niveau === 'essentiel' && !!liste.autres && <button className="secondaire" onClick={() => montrer('tout')}>
                  {liste.autres > 1 ? `Voir les ${liste.autres} autres sujets` : 'Voir l’autre sujet'}</button>}
                {onglet === 'fil' && choix.niveau === 'tout' && !!liste.pubs && <button className="lien" onClick={() => montrer('pubs')}>
                  {liste.pubs > 1 ? `${liste.pubs} publicités écartées` : '1 publicité écartée'}</button>}</div>)}
          </>}
        </>}
      </main>

      {detail && <Detail key={cle(detail)} e={detail} actions={actions} fermer={fermer}
        alertes={enVigueur.filter((a) => a.evenement === null || a.evenement !== detail.id)} voirAlertes={() => { fermer(); setTimeout(() => scrollTo({ top: 0 }), 50); }} />}

      <dialog ref={feuille} className="feuille" aria-label="Période et tri"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <div>{reglette}<button className="primaire large" onClick={() => feuille.current?.close()}>Voir les sujets</button></div>
      </dialog>

      {confirmation && <dialog ref={fenetre} className="operation" aria-labelledby="confirmation-titre" onClose={() => setConfirmation(null)}>
        <div className="sceau question"><Icone nom="lu" /></div>
        <h2 id="confirmation-titre">{confirmation.nombre > 1 ? `Marquer ${confirmation.nombre} sujets comme lus ?` : 'Marquer ce sujet comme lu ?'}</h2>
        <p>{confirmation.nombre > 1 ? 'Sujets' : 'Sujet'} {confirmation.nombre > 1 ? confirmation.quoi : confirmation.quoi.replace('écartés', 'écarté')}. Vous pourrez annuler pendant quelques secondes.</p>
        <div className="boutons"><button className="secondaire" onClick={() => fenetre.current?.close()}>Annuler</button>
          <button className="primaire" onClick={() => { fenetre.current?.close(); confirmation.action(); }}>Tout marquer</button></div>
      </dialog>}

      <div className="message" role="status" data-visible={!!message}>
        {message && <><span>{message.texte}</span>
          {message.annuler && <button onClick={() => { message.annuler!(); setMessage(null); }}>Annuler</button>}
          <button aria-label="Fermer" onClick={() => setMessage(null)}><Icone nom="fermer" /></button></>}
      </div>
    </div>
  );
}
