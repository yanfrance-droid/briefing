import { Component, type ReactNode } from 'react';

/** Si l'affichage échoue, propose de recharger au lieu de laisser un écran vide. */
export class Secours extends Component<{ children: ReactNode }, { panne: boolean }> {
  override state = { panne: false };
  static getDerivedStateFromError() {
    return { panne: true };
  }
  override render() {
    if (!this.state.panne) return this.props.children;
    return <div className="etat" role="alert"><h2>L’affichage a rencontré un problème</h2>
      <p>Vos favoris, vos lectures et vos réglages sont conservés.</p>
      <button className="primaire" onClick={() => location.reload()}>Recharger</button></div>;
  }
}
