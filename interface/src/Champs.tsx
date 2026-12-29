import type { ReactNode } from 'react';

export function Bascule({ nom, aide, valeur, changer }: { nom: string; aide?: string; valeur: boolean; changer: (v: boolean) => void }) {
  return <label className="bascule"><span>{nom}{aide && <small>{aide}</small>}</span>
    <input type="checkbox" role="switch" checked={valeur} onChange={(e) => changer(e.target.checked)} /></label>;
}

export function Segments<T extends string | number>({ nom, options, valeur, changer }: {
  nom: string; options: [T, string][]; valeur: T; changer: (v: T) => void;
}) {
  return <fieldset className="segments"><legend>{nom}</legend><div>{options.map(([v, texte]) => (
    <button key={v} type="button" aria-pressed={v === valeur} onClick={() => changer(v)}>{texte}</button>))}</div></fieldset>;
}

export function Bloc({ titre, aide, children }: { titre?: string; aide?: string; children: ReactNode }) {
  return <section className="bloc">{titre && <h2>{titre}{aide && <small>{aide}</small>}</h2>}{children}</section>;
}
