#!/usr/bin/env bash
# Met Briefing à jour depuis Git : sauvegarde, construction, redémarrage.
# En cas d'échec, l'ancienne version est remise en service.
# Usage : sudo /opt/briefing/update.sh [--forcer | --precedente]
#   --forcer      reconstruit même sans nouveauté
#   --precedente  revient à la version d'avant la dernière mise à jour, sans toucher aux données
set -euo pipefail

DOSSIER="${BRIEFING_DOSSIER:-/opt/briefing}"
SAUVEGARDES_GARDEES=3
# Commit de l'image briefing:precedente.
PRECEDENTE=.git/briefing-precedente

erreur() { echo "❌ $*" >&2; exit 1; }

image() { docker image inspect "$1" >/dev/null 2>&1; }

# Démarre l'image briefing:local et vérifie que c'est bien la version attendue qui répond.
demarrer() {
  docker compose up -d --no-build --wait --wait-timeout 120 && docker compose exec -T briefing node -e \
    'fetch("http://127.0.0.1:8787/api/version").then((r) => r.json()).then((r) => process.exit(r.version === process.argv[1] ? 0 : 1), () => process.exit(1))' \
    "$(version)" </dev/null
}

# Copie contrôlée de la base. Un échec est noté au journal ; c'est à l'appelant de décider de la suite.
sauvegarder() {
  local nom
  nom="briefing-$(date +%Y%m%d-%H%M%S).db"
  preparer_sauvegardes
  echo "→ Sauvegarde de la base : sauvegardes/$nom"
  # Avec l'image actuelle, donc avant toute mise à jour. VACUUM INTO copie sans arrêter l'application.
  docker compose run --rm --no-deps -T -e "NOM=$nom" briefing node -e \
    'new (require("node:sqlite").DatabaseSync)(process.env.BRIEFING_BASE).prepare("VACUUM INTO ?").run("/sauvegardes/" + process.env.NOM)' \
    || { noter sauvegarde-mise-a-jour echec "Copie impossible"; return 1; }
  docker compose run --rm --no-deps -T briefing node serveur/src/restaurer.ts verifier "$nom" </dev/null \
    || { noter sauvegarde-mise-a-jour echec "Copie abîmée"; return 1; }
  noter sauvegarde-mise-a-jour ok "$nom contrôlée"
  find sauvegardes -maxdepth 1 -name 'briefing-*.db' | sort -r | tail -n +$((SAUVEGARDES_GARDEES + 1)) \
    | while IFS= read -r ancienne; do rm -f -- "$ancienne"; done
}

# Usage : revenir <commit de départ> <action du journal>
revenir() {
  echo "⚠️  Échec : remise en service de la version $(version "$1")."
  docker compose logs --tail 30 briefing || true
  noter "$2" echec "Version $(version "$1") remise en service"
  git reset --quiet --hard "$1"
  docker tag briefing:depart briefing:local
  demarrer || erreur "La version $(version) ne redémarre pas non plus. Voir : sudo docker logs briefing"
  rm -f "$MARQUE"
  nettoyer
  erreur "Rien n'a changé : la version $(version) fonctionne."
}

verifier_fichiers() {
  [ -z "$(git status --porcelain --untracked-files=no)" ] \
    || erreur "Des fichiers ont été modifiés à la main dans $DOSSIER. Rien n'a été changé."
}

version_precedente() {
  local actuelle cible
  # Coupure précédente : repartir d'abord de son point de départ.
  if [ -f "$MARQUE" ] && image briefing:depart && git cat-file -e "$(cat "$MARQUE")^{commit}" 2>/dev/null; then
    rm -f .git/index.lock
    git reset --quiet --hard "$(cat "$MARQUE")"
    docker tag briefing:depart briefing:local
  fi
  verifier_fichiers
  cible="$(cat "$PRECEDENTE" 2>/dev/null || true)"
  [ -n "$cible" ] && image briefing:precedente && git cat-file -e "$cible^{commit}" 2>/dev/null \
    || erreur "Aucune version précédente n'est gardée. Rien n'a été changé."
  actuelle="$(git rev-parse HEAD)"
  [ "$actuelle" != "$cible" ] || erreur "La version précédente ($(version)) est déjà en service."

  # La base n'est pas modifiée : une copie impossible ne doit pas bloquer le retour quand la version actuelle est en panne.
  sauvegarder || echo "⚠️  Sauvegarde impossible. Le retour continue : il ne modifie pas les données."
  echo "→ Retour de la version $(version) à la version $(version "$cible")"
  retenir_cache
  docker tag briefing:local briefing:depart
  echo "$actuelle" > "$MARQUE"
  docker tag briefing:precedente briefing:local
  git reset --quiet --hard "$cible"
  demarrer || revenir "$actuelle" retour-version
  rm -f "$MARQUE"
  nettoyer
  noter retour-version ok "Version $(version) remise en service"
  echo "✅ Briefing est revenu à la version $(version). « sudo $DOSSIER/update.sh » réinstallera la plus récente."
}

main() {
  local forcer=false reprise=false retour=false avant apres origine
  case "${1:-}" in
    "") ;;
    --forcer) forcer=true ;;
    --precedente) retour=true ;;
    *) erreur "Option inconnue : $1. Usage : sudo ./update.sh [--forcer | --precedente]" ;;
  esac
  [ "$(id -u)" -eq 0 ] || erreur "À lancer en administrateur : sudo $DOSSIER/update.sh"
  cd "$DOSSIER" 2>/dev/null || erreur "$DOSSIER est absent. Lancer d'abord install.sh."
  # shellcheck source=outils/nettoyage.sh
  source outils/nettoyage.sh
  [ -f .env ] || erreur "Le fichier .env est absent. Lancer d'abord install.sh."
  if $retour; then version_precedente; return; fi

  # Coupure pendant la mise à jour précédente : repartir de sa version de départ, sinon Git paraît déjà à jour.
  if [ -f "$MARQUE" ]; then
    avant="$(cat "$MARQUE")"
    if git cat-file -e "$avant^{commit}" 2>/dev/null; then
      echo "→ La mise à jour précédente a été interrompue : reprise"
      reprise=true
      rm -f .git/index.lock
      git reset --quiet --hard "$avant"
    else
      rm -f "$MARQUE"
      forcer=true
    fi
  fi

  verifier_fichiers

  echo "→ Recherche d'une mise à jour"
  git fetch --quiet
  avant="$(git rev-parse HEAD)"
  apres="$(git rev-parse '@{upstream}')"
  if [ "$avant" = "$apres" ] && ! $forcer && ! $reprise; then
    echo "✅ Briefing est déjà à jour (version $(version))."
    return
  fi

  sauvegarder || erreur "La sauvegarde a échoué. Mise à jour annulée, rien n'a été modifié."
  # À la reprise, briefing:local peut déjà être la nouvelle version : l'ancienne reste celle mise de côté.
  if ! $reprise || ! image briefing:depart; then
    origine=briefing:local
    # Coupure d'un update.sh antérieur à la 0.8.8, qui la mettait de côté sous ce nom.
    if $reprise && [ ! -f "$PRECEDENTE" ] && image briefing:precedente; then origine=briefing:precedente; fi
    docker tag "$origine" briefing:depart
  fi
  echo "$avant" > "$MARQUE"
  retenir_cache
  git merge --quiet --ff-only '@{upstream}'
  git --no-pager log --oneline "$avant..HEAD"

  echo "→ Construction et redémarrage"
  docker compose build --pull || revenir "$avant" mise-a-jour
  demarrer || revenir "$avant" mise-a-jour
  # Une reconstruction de la même version ne remplace pas la précédente.
  if [ "$avant" != "$(git rev-parse HEAD)" ]; then
    docker tag briefing:depart briefing:precedente
    echo "$avant" > "$PRECEDENTE"
  fi
  rm -f "$MARQUE"
  nettoyer
  noter mise-a-jour ok "Version $(version) installée"
  echo "✅ Briefing est à jour (version $(version))."
}

# Tout est lu avant l'exécution : Git peut remplacer ce fichier sans risque.
main "$@"
exit
