#!/usr/bin/env bash
# Met Briefing à jour depuis Git : sauvegarde, construction, redémarrage.
# En cas d'échec, l'ancienne version est remise en service.
# Usage : sudo /opt/briefing/update.sh [--forcer]
set -euo pipefail

DOSSIER="${BRIEFING_DOSSIER:-/opt/briefing}"
SAUVEGARDES_GARDEES=3

erreur() { echo "❌ $*" >&2; exit 1; }

sauvegarder() {
  local nom
  nom="briefing-$(date +%Y%m%d-%H%M%S).db"
  preparer_sauvegardes
  echo "→ Sauvegarde de la base : sauvegardes/$nom"
  # Avec l'image actuelle, donc avant toute mise à jour. VACUUM INTO copie sans arrêter l'application.
  docker compose run --rm --no-deps -T -e "NOM=$nom" briefing node -e \
    'new (require("node:sqlite").DatabaseSync)(process.env.BRIEFING_BASE).prepare("VACUUM INTO ?").run("/sauvegardes/" + process.env.NOM)' \
    || { noter sauvegarde-mise-a-jour echec "Mise à jour annulée, rien n'a été modifié"; erreur "La sauvegarde a échoué. Mise à jour annulée, rien n'a été modifié."; }
  docker compose run --rm --no-deps -T briefing node serveur/src/restaurer.ts verifier "$nom" </dev/null \
    || { noter sauvegarde-mise-a-jour echec "Copie abîmée, mise à jour annulée"; erreur "La sauvegarde est abîmée. Mise à jour annulée, rien n'a été modifié."; }
  noter sauvegarde-mise-a-jour ok "$nom contrôlée"
  find sauvegardes -maxdepth 1 -name 'briefing-*.db' | sort -r | tail -n +$((SAUVEGARDES_GARDEES + 1)) \
    | while IFS= read -r ancienne; do rm -f -- "$ancienne"; done
}

revenir() {
  echo "⚠️  Échec : retour à la version précédente."
  docker compose logs --tail 30 briefing || true
  noter mise-a-jour echec "Retour à la version précédente"
  git reset --quiet --hard "$1"
  docker tag briefing:precedente briefing:local
  docker compose up -d --no-build --wait --wait-timeout 120 || erreur "L'ancienne version ne redémarre pas non plus."
  nettoyer
  erreur "Mise à jour annulée, l'ancienne version fonctionne."
}

main() {
  local forcer=false avant apres
  case "${1:-}" in
    "") ;;
    --forcer) forcer=true ;;
    *) erreur "Option inconnue : $1. Usage : sudo ./update.sh [--forcer]" ;;
  esac
  [ "$(id -u)" -eq 0 ] || erreur "À lancer en administrateur : sudo $DOSSIER/update.sh"
  cd "$DOSSIER" 2>/dev/null || erreur "$DOSSIER est absent. Lancer d'abord install.sh."
  # shellcheck source=outils/nettoyage.sh
  source outils/nettoyage.sh
  [ -f .env ] || erreur "Le fichier .env est absent. Lancer d'abord install.sh."
  [ -z "$(git status --porcelain --untracked-files=no)" ] \
    || erreur "Des fichiers ont été modifiés à la main dans $DOSSIER. Rien n'a été changé."

  echo "→ Recherche d'une mise à jour"
  git fetch --quiet
  avant="$(git rev-parse HEAD)"
  apres="$(git rev-parse '@{upstream}')"
  if [ "$avant" = "$apres" ] && ! $forcer; then
    echo "✅ Briefing est déjà à jour (version $(version))."
    return
  fi

  sauvegarder
  docker tag briefing:local briefing:precedente
  retenir_cache
  git merge --quiet --ff-only '@{upstream}'
  git --no-pager log --oneline "$avant..HEAD"

  echo "→ Construction et redémarrage"
  docker compose build --pull || revenir "$avant"
  docker compose up -d --wait --wait-timeout 120 || revenir "$avant"
  nettoyer
  noter mise-a-jour ok "Version $(version) installée"
  echo "✅ Briefing est à jour (version $(version))."
}

# Tout est lu avant l'exécution : Git peut remplacer ce fichier sans risque.
main "$@"
exit
