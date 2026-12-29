# shellcheck shell=bash
# Fonctions communes : libère l'espace disque après install.sh ou update.sh.
# Ne supprime que ce que Briefing a créé : jamais de « docker system prune », qui toucherait les autres applications.

liste_cache() {
  docker system df -v --format '{{range .BuildCache}}{{println .ID}}{{end}}' 2>/dev/null | awk 'NF' | sort -u
}

# À appeler avant la construction, pour reconnaître ensuite les fichiers temporaires de Briefing.
retenir_cache() { CACHE_AVANT="$(liste_cache || true)"; }

nettoyer() {
  local passage id restants
  echo "→ Nettoyage des restes de Briefing"
  docker image rm briefing:precedente >/dev/null 2>&1 || true
  # Anciennes images sans nom portant l'étiquette de Briefing.
  docker image prune --force --filter label=application=briefing >/dev/null || true
  # Plusieurs passages : un élément n'est supprimable qu'après ceux qui en dépendent.
  for passage in 1 2 3; do
    restants="$(comm -13 <(printf '%s\n' "${CACHE_AVANT:-}") <(liste_cache))"
    [ -n "$restants" ] || break
    while IFS= read -r id; do
      docker builder prune --all --force --filter "id=$id" >/dev/null 2>&1 </dev/null || true
    done <<<"$restants"
  done
  echo "  Espace libre : $(df -h "$PWD" | awk 'NR == 2 { print $4 }')"
}

# Dossier des sauvegardes, lisible et modifiable par le seul utilisateur du conteneur.
preparer_sauvegardes() {
  mkdir -p sauvegardes
  chown 1000:1000 sauvegardes
  chmod 700 sauvegardes
}

# Ajoute une ligne au journal visible dans Paramètres. Usage : noter <action> <ok|echec> <détail>
noter() {
  printf '%s\t%s\t%s\t%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" "$3" >> sauvegardes/journal.log || true
  chown 1000:1000 sauvegardes/journal.log || true
}

# Version installée, lue dans package.json.
version() { sed -n 's/^  "version": "\(.*\)",$/\1/p' package.json; }
