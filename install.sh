#!/usr/bin/env bash
# Installe Briefing dans /opt/briefing, dans son propre conteneur Docker.
# Ne modifie aucune autre application. Peut être relancé sans perte de données.
# Usage : sudo ./install.sh [--port 8787]
set -euo pipefail

DOSSIER="${BRIEFING_DOSSIER:-/opt/briefing}"
PORT_DEPART=8787

erreur() { echo "❌ $*" >&2; exit 1; }

# Ports écoutés sur la machine, et ports réservés par les conteneurs, même arrêtés (sauf Briefing).
ports_pris() {
  local ids
  ss -Htln | awk '{ sub(/.*:/, "", $4); print $4 }'
  ids=$(docker ps -aq)
  # shellcheck disable=SC2086
  [ -z "$ids" ] || docker inspect --format \
    '{{if ne .Name "/briefing"}}{{range .HostConfig.PortBindings}}{{range .}}{{.HostPort}} {{end}}{{end}}{{end}}' $ids \
    | tr ' ' '\n' | awk -F- 'NF == 2 { for (p = $1; p <= $2; p++) print p; next } /./'
}

port_valide() { [[ "$1" =~ ^[1-9][0-9]{0,4}$ ]] && [ "$1" -ge 1024 ] && [ "$1" -le 65535 ]; }
port_libre() { ! grep -qx "$1" <<<"$PRIS"; }

main() {
  local port="" ici depot actuel propose
  while [ $# -gt 0 ]; do
    case "$1" in
      --port) port="${2:-}"; port_valide "$port" || erreur "Port invalide : entre 1024 et 65535."; shift 2 ;;
      *) erreur "Option inconnue : $1. Usage : sudo ./install.sh [--port 8787]" ;;
    esac
  done

  [ "$(id -u)" -eq 0 ] || erreur "À lancer en administrateur : sudo ./install.sh"
  for outil in git docker ss awk; do
    command -v "$outil" >/dev/null || erreur "Outil manquant : $outil"
  done
  docker compose version >/dev/null 2>&1 || erreur "Docker Compose v2 est nécessaire (commande « docker compose »)."
  docker info >/dev/null 2>&1 || erreur "Docker ne répond pas."

  # L'installation se fait toujours dans /opt/briefing, d'où que le script soit lancé.
  ici="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
  if [ "$ici" != "$DOSSIER" ]; then
    if [ ! -d "$DOSSIER/.git" ]; then
      [ ! -e "$DOSSIER" ] || [ -z "$(ls -A "$DOSSIER")" ] || erreur "$DOSSIER existe déjà et n'est pas Briefing."
      depot="$(git -C "$ici" remote get-url origin)" || erreur "Adresse du dépôt Git introuvable."
      echo "→ Copie du projet dans $DOSSIER"
      git clone "$depot" "$DOSSIER"
    fi
    [ -z "$port" ] || set -- --port "$port"
    exec bash "$DOSSIER/install.sh" "$@"
  fi
  cd "$DOSSIER"
  # shellcheck source=outils/nettoyage.sh
  source outils/nettoyage.sh

  if docker inspect briefing >/dev/null 2>&1; then
    [ "$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' briefing)" = briefing ] \
      || erreur "Un autre conteneur s'appelle déjà « briefing ». Rien n'a été modifié."
  fi

  PRIS="$(ports_pris | sort -nu)"
  actuel=""
  [ ! -f .env ] || actuel="$(sed -n 's/^BRIEFING_PORT=\([0-9]*\).*/\1/p' .env | tail -n 1)"
  # Briefing occupe déjà son propre port : ce n'est pas un conflit.
  if [ -n "$actuel" ] && [ "$(docker inspect --format '{{.State.Running}}' briefing 2>/dev/null || true)" = true ]; then
    PRIS="$(grep -vx "$actuel" <<<"$PRIS" || true)"
  fi

  echo "Ports déjà utilisés : $(tr '\n' ' ' <<<"$PRIS")"
  if [ -z "$port" ]; then
    propose="${actuel:-$PORT_DEPART}"
    while ! port_libre "$propose"; do propose=$((propose + 1)); done
    port="$propose"
    if [ -t 0 ] && [ "$propose" != "$actuel" ]; then
      read -r -p "Port pour Briefing [$propose] : " port
      port="${port:-$propose}"
    fi
  fi
  port_valide "$port" || erreur "Port invalide : entre 1024 et 65535."
  port_libre "$port" || erreur "Le port $port est déjà utilisé par une autre application. Rien n'a été modifié."

  if [ -f .env ] && grep -q '^BRIEFING_PORT=' .env; then
    sed -i "s/^BRIEFING_PORT=.*/BRIEFING_PORT=$port/" .env
  else
    echo "BRIEFING_PORT=$port" >> .env
  fi
  chmod 600 .env
  preparer_sauvegardes

  echo "→ Construction et démarrage sur le port $port"
  retenir_cache
  docker compose build --pull || { nettoyer; erreur "La construction a échoué."; }
  if ! docker compose up -d --wait --wait-timeout 120; then
    docker compose logs --tail 30
    nettoyer
    erreur "Briefing n'a pas démarré. Voir les messages ci-dessus."
  fi
  nettoyer
  echo "✅ Briefing $(version) est installé dans $DOSSIER : http://$(hostname -I | awk '{ print $1 }'):$port"
}

main "$@"
exit
