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
  filtrer: 'M4 6h16M7 12h10M10 18h4',
  actualiser: 'M20 11a8 8 0 1 0-2.300 6.200M20 4.500V11h-6.500',
  haut: 'M6 14.500l6-6 6 6',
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
