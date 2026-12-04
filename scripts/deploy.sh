#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# BoliFlow POS — Operational script (bare-metal systemd deployment)
# ─────────────────────────────────────────────────────────────────────────────
# Usage:
#   ./deploy.sh                    # Update production (git pull → build → restart)
#   ./deploy.sh setup              # First-time server setup (calls deploy/baremetal/setup-server.sh)
#   ./deploy.sh --status           # Service health
#   ./deploy.sh --logs [svc]       # Tail logs (api, nginx)
#   ./deploy.sh --restart [svc]    # Restart a service (api)
#   ./deploy.sh --backup [cmd]     # Manual backup (see scripts/backup.sh)
#
# Production runs on a bare-metal Ubuntu 24.04 VPS with systemd + nginx.
# Container (docker-compose) is for local development only.
# ─────────────────────────────────────────────────────────────────────────────

set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log()  { echo -e "${GREEN}[Deploy]${NC} $1"; }
warn() { echo -e "${YELLOW}[Deploy]${NC} $1"; }
err()  { echo -e "${RED}[Deploy]${NC} $1" >&2; }

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

update() {
    if [ ! -x "${SCRIPT_DIR}/../deploy/baremetal/update.sh" ]; then
        err "deploy/baremetal/update.sh not found — run this from the repo on the VPS."
        exit 1
    fi
    log "Updating production (bare metal)..."
    sudo bash "${SCRIPT_DIR}/../deploy/baremetal/update.sh"
}

setup() {
    log "Running first-time server setup..."
    sudo bash "${SCRIPT_DIR}/../deploy/baremetal/setup-server.sh" "${1:-}"
}

status() {
    log "Services:"
    systemctl --no-pager --lines=0 status boliflow-api.service postgresql redis-server nginx \
        | grep -E "●|Loaded|Active" || true
    echo ""
    log "Backup timer:"
    systemctl --no-pager list-timers boliflow-backup.timer 2>/dev/null | grep boliflow || \
        warn "boliflow-backup.timer not active"
}

logs() {
    local SERVICE="${1:-api}"
    case "${SERVICE}" in
        api|boliflow-api) journalctl -u boliflow-api.service -f ;;
        nginx)            journalctl -u nginx -f ;;
        postgres)         journalctl -u postgresql -f ;;
        redis)            journalctl -u redis-server -f ;;
        *)                err "Unknown service: ${SERVICE} (api|nginx|postgres|redis)"; exit 1 ;;
    esac
}

restart() {
    local SERVICE="${1:-api}"
    case "${SERVICE}" in
        api|boliflow-api) systemctl restart boliflow-api.service ;;
        nginx)            systemctl reload nginx ;;
        *)                err "Unknown service: ${SERVICE} (api|nginx)"; exit 1 ;;
    esac
    log "Restarted ${SERVICE}"
}

case "${1:-}" in
    setup)
        setup "${2:-}"
        ;;
    --status|-s)
        status
        ;;
    --logs|-l)
        logs "${2:-api}"
        ;;
    --restart|-r)
        restart "${2:-api}"
        ;;
    --backup|-b)
        shift
        sudo env BACKUP_DIR="${BACKUP_DIR:-/var/backups/boliflow}" \
            bash "${SCRIPT_DIR}/backup.sh" "${@}"
        ;;
    --help|-h)
        echo "Usage: $0 [command]"
        echo ""
        echo "Commands:"
        echo "  setup [git-repo]  First-time bare-metal server setup"
        echo "  (none)            Update production (git pull → build → restart)"
        echo "  --status          Show service health"
        echo "  --logs            Tail service logs (api|nginx|postgres|redis)"
        echo "  --restart         Restart a service (api|nginx)"
        echo "  --backup          Run a manual backup (see scripts/backup.sh)"
        echo ""
        ;;
    *)
        update
        ;;
esac