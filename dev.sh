
#!/usr/bin/env bash
  # Uso: ./dev.sh [shell|nvim|api|web|stop]   (senza argomenti = shell)
  set -euo pipefail

  # Vai nella root del repo, da qualunque cartella tu lanci lo script.
  cd "$(dirname "${BASH_SOURCE[0]}")"
 
  # Forza lo stack di sviluppo: senza, compose userebbe la produzione.
  export COMPOSE_FILE=docker-compose.dev.yml

  # Il container serve acceso per tutti i comandi tranne "stop".
  start() {
    docker compose up -d --build
 
    # Setup iniziale solo se mancano le dipendenze del frontend.
    # node_modules sta nel repo (bind mount), quindi sopravvive ai rebuild.
    if ! docker compose exec -T devcontainer test -d web/node_modules; then
      docker compose exec devcontainer bash .devcontainer/post-create.sh
    fi
  }

  WORKDIR=/workspace/adventure-blog
 
  case "${1:-shell}" in
    nvim)  start; docker compose exec devcontainer nvim ;;
    api)   start; docker compose exec -w "$WORKDIR/backend" devcontainer air ;;
    web)   start; docker compose exec -w "$WORKDIR/web" devcontainer npm run dev ;;
    shell) start; docker compose exec devcontainer bash ;;
    stop)  docker compose stop ;;
    *)     echo "Uso: $0 [shell|nvim|api|web|stop]" >&2; exit 1 ;;
  esac
