const TRACES = {
  alerte: 'M12 4L2.8 19.5h18.4zM12 10v4.5M12 17v.1',
  briefing: 'M5 7h14M5 12h14M5 17h5M14 17l2.5 2.5L21 15',
  actualites: 'M4 5h16M4 10h16M4 15h9M4 20h9M17 15h3v5h-3z',
  favori: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z',
  lu: 'M4.5 12.5l5 5 10-11',
  parametres: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  plus: 'M7 11v9H4v-9zM7 11l4-7c1.7 0 2.6 1.2 2.3 2.8L12.7 10H18a2 2 0 0 1 2 2.4l-1.2 6A2 2 0 0 1 16.8 20H7',
  moins: 'M7 13V4H4v9zM7 13l4 7c1.700 0 2.6-1.200 2.3-2.8L12.700 14H18a2 2 0 0 0 2-2.4l-1.200-6A2 2 0 0 0 16.8 4H7',
  retour: 'M15 5l-7 7 7 7',
  chercher: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.300 15.300L20.500 20.500',
  filtrer: 'M4 6h16M7 12h10M10 18h4',
  actualiser: 'M20 11a8 8 0 1 0-2.300 6.200M20 4.500V11h-6.500',
  haut: 'M6 14.500l6-6 6 6',
  suite: 'M9 5l7 7-7 7',
  theme: 'M4 4h7l9 9-7 7-9-9zM8 8v.1',
  mots: 'M5 9h14M5 15h14M10 4L8 20M16 4l-2 16',
  source: 'M5 19v.1M5 12a7 7 0 0 1 7 7M5 5a14 14 0 0 1 14 14',
  lieu: 'M12 21s7-6.200 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21zM12 7.500v4M10 9.500h4',
  cloche: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 21h4',
  texte: 'M3 18L8 6l5 12M4.800 14h6.400M21 11v7M21 14.500a3 3 0 1 0-6 0 3 3 0 0 0 6 0z',
  sauvegarde: 'M4 14v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5M12 3v12M7.500 10.500L12 15l4.500-4.500',
  journal: 'M6 3.500h12a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1zM8.500 8.500h7M8.500 12h7M8.500 15.500h4',
  duree: 'M12 7v5l3.500 2M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17z',
  telephone: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
  bas: 'M6 9.500l6 6 6-6',
  fermer: 'M6 6l12 12M18 6L6 18',
  externe: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
};

export type NomIcone = keyof typeof TRACES;

export function Icone({ nom, plein = false }: { nom: NomIcone; plein?: boolean }) {
  return (
    <svg className="icone" viewBox="0 0 24 24" aria-hidden="true" fill={plein ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d={TRACES[nom]} />
    </svg>
  );
}
