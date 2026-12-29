#!/usr/bin/env bash
# Remet Briefing dans l'état d'une sauvegarde. L'état actuel est d'abord copié, et remis en cas d'échec.
# Usage : sudo /opt/briefing/restore.sh [fichier]
set -euo pipefail

DOSSIER="${BRIEFING_DOSSIER:-/opt/briefing}"
COPIES_GARDEES=2

erreur() { echo "❌ $*" >&2; exit 1; }
outil() { docker compose run --rm --no-deps -T briefing node serveur/src/restaurer.ts "$@" </dev/null; }
demarrer() { docker compose up -d --no-build --wait --wait-timeout 120; }

decrire() {
  case "$1" in
    auto-*) echo "automatique" ;;
    manuelle-*) echo "manuelle" ;;
    avant-import*) echo "avant un import" ;;
    avant-restauration-*) echo "avant une restauration" ;;
    *) echo "avant une mise à jour" ;;
  esac
}

choisir() {
  local fichiers i reponse
  mapfile -t fichiers < <(find sauvegardes -maxdepth 1 -name '*.db' -printf '%T@ %f\n' | sort -rn | cut -d' ' -f2-)
  [ ${#fichiers[@]} -gt 0 ] || erreur "Aucune sauvegarde dans $DOSSIER/sauvegardes."
  echo "Sauvegardes disponibles, de la plus récente à la plus ancienne :"
  for i in "${!fichiers[@]}"; do
    printf '  %2d) %s  %s\n' $((i + 1)) "$(date -r "sauvegardes/${fichiers[$i]}" '+%d/%m/%Y %H:%M')" "$(decrire "${fichiers[$i]}")"
  done
  read -r -p "Numéro à restaurer (Entrée pour abandonner) : " reponse || true
  [ -n "$reponse" ] || { echo "Abandon, rien n'a été modifié."; exit 0; }
  [[ "$reponse" =~ ^[1-9][0-9]{0,2}$ ]] && [ "$reponse" -le ${#fichiers[@]} ] || erreur "Numéro inconnu. Rien n'a été modifié."
  CHOIX="${fichiers[$((reponse - 1))]}"
}

revenir() {
  echo "⚠️  Échec : remise de l'état précédent."
  docker compose stop briefing || true
  outil revenir || erreur "L'état précédent n'a pas pu être remis. Il est intact dans le volume, dossier avant-restauration."
  demarrer || erreur "Briefing ne redémarre pas. Voir : sudo docker logs briefing"
  noter restauration echec "$CHOIX, par restore.sh : état précédent remis"
  erreur "Restauration annulée, Briefing fonctionne comme avant."
}

main() {
  local reponse copie
  [ "$(id -u)" -eq 0 ] || erreur "À lancer en administrateur : sudo $DOSSIER/restore.sh"
  cd "$DOSSIER" 2>/dev/null || erreur "$DOSSIER est absent. Lancer d'abord install.sh."
  [ -f .env ] || erreur "Le fichier .env est absent. Lancer d'abord install.sh."
  # shellcheck source=outils/nettoyage.sh
  source outils/nettoyage.sh
  [ -d sauvegardes ] || erreur "Aucune sauvegarde dans $DOSSIER/sauvegardes."

  CHOIX="${1:-}"
  if [ -n "$CHOIX" ]; then CHOIX="$(basename "$CHOIX")"; else choisir; fi
  [ -f "sauvegardes/$CHOIX" ] || erreur "Sauvegarde introuvable : $CHOIX"
  echo "→ Vérification de $CHOIX"
  outil verifier "$CHOIX" || { noter restauration echec "$CHOIX est inutilisable, rien n'a été modifié"; erreur "Cette sauvegarde est inutilisable. Rien n'a été modifié."; }

  echo "Briefing va revenir à l'état du $(date -r "sauvegardes/$CHOIX" '+%d/%m/%Y à %H:%M'). Ce qui a changé depuis sera retiré."
  read -r -p "Continuer ? [o/N] " reponse || true
  [[ "$reponse" =~ ^[oO] ]] || { echo "Abandon, rien n'a été modifié."; exit 0; }

  echo "→ Arrêt de Briefing et copie de l'état actuel"
  docker compose stop briefing || revenir
  copie="avant-restauration-$(date +%Y%m%d-%H%M%S).db"
  if ! outil copier "$copie"; then
    copie=""
    echo "⚠️  La base actuelle est illisible : ses fichiers seront gardés dans le volume, dossier base-illisible."
  fi

  echo "→ Restauration et redémarrage"
  outil remplacer "$CHOIX" || revenir
  demarrer || revenir

  if [ -n "$copie" ]; then
    outil terminer || true
    find sauvegardes -maxdepth 1 -name 'avant-restauration-*.db' | sort -r | tail -n +$((COPIES_GARDEES + 1)) \
      | while IFS= read -r ancienne; do rm -f -- "$ancienne"; done
    echo "  Pour annuler : sudo $DOSSIER/restore.sh $copie"
  else
    outil garder || true
  fi
  noter restauration ok "$CHOIX, par restore.sh"
  echo "✅ Briefing est restauré et contrôlé."
}

main "$@"
exit
