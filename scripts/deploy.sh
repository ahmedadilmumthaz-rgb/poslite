#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# BoliFlow POS — Deployment Script
# ─────────────────────────────────────────────────────────────────────────────
# Usage:
#   ./deploy.sh                    # Deploy production
#   ./deploy.sh staging            # Deploy staging
#   ./deploy.sh --status           # Check service health
#   ./deploy.sh --logs api         # Tail API logs
#   ./deploy.sh --restart api      # Restart a service
# ─────────────────────────────────────────────────────────────────────────────

set -euo pipefail

ENV="${1:-production}"
COMPOSE_FILE="docker-compose.yml"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log()  { echo -e "${GREEN}[Deploy]${NC} $1"; }
warn() { echo -e "${YELLOW}[Deploy]${NC} $1"; }
err()  { echo -e "${RED}[Deploy]${NC} $1" >&2; }

# ── Pre-flight checks ───────────────────────────────────────────────────────

preflight() {
    if [ ! -f ".env" ]; then
        err ".env file not found!"
        echo "  Copy .env.example to .env and fill in production values."
        echo "  cp .env.example .env"
        exit 1
    fi

    if grep -q "CHANGE_ME" .env; then
        err "Default values detected in .env — update before deploying!"
        grep "CHANGE_ME" .env | head -5
        exit 1
    fi

    if ! command -v docker &>/dev/null; then
        err "Docker not found. Install Docker first."
        exit 1
    fi

    if ! docker compose version &>/dev/null; then
        err "Docker Compose not found. Install docker-compose-plugin."
        exit 1
    fi

    log "Pre-flight checks passed"
}

# ── Deploy ───────────────────────────────────────────────────────────────────

deploy() {
    local ENV_FILE=".env"

    if [ "${ENV}" = "staging" ]; then
        ENV_FILE=".env.staging"
        log "Deploying STAGING..."
    elif [ "${ENV}" = "production" ]; then
        log "Deploying PRODUCTION..."
    else
        log "Deploying ${ENV}..."
    fi

    # Pull latest images
    docker compose pull 2>/dev/null || true

    # Build and start
    docker compose --env-file "${ENV_FILE}" up -d --build --remove-orphans

    # Run migrations
    log "Running database migrations..."
    docker compose exec -T api npx prisma db push --skip-generate 2>/dev/null || true

    # Seed if first deploy
    if [ "${FIRST_DEPLOY:-}" = "true" ]; then
        log "First deploy — seeding database..."
        docker compose exec -T api npx tsx prisma/seed.ts 2>/dev/null || true
    fi

    # Health check
    log "Waiting for API health check..."
    local RETRIES=30
    while [ $RETRIES -gt 0 ]; do
        if curl -sf http://localhost:${API_PORT:-3000}/api/health >/dev/null 2>&1; then
            log "✅ API is healthy"
            break
        fi
        RETRIES=$((RETRIES - 1))
        sleep 2
    done

    if [ $RETRIES -eq 0 ]; then
        err "API health check failed after 60s"
        docker compose logs api --tail=30
        exit 1
    fi

    log "🎉 Deployment complete!"
    echo ""
    echo "  Frontend:  https://app.l.boliflow.com"
    echo "  API:       https://api.l.boliflow.com"
    echo "  Monitor:   https://status.l.boliflow.com"
    echo "  MinIO:     https://files.l.boliflow.com"
    echo ""
}

# ── Status ───────────────────────────────────────────────────────────────────

status() {
    docker compose ps --format "table {{.Name}}\t{{.Status}}\t{{.Ports}}"
}

# ── Logs ─────────────────────────────────────────────────────────────────────

logs() {
    local SERVICE="${1:-api}"
    docker compose logs -f "${SERVICE}"
}

# ── Restart ──────────────────────────────────────────────────────────────────

restart() {
    local SERVICE="${1:?Usage: $0 --restart <service>}"
    docker compose restart "${SERVICE}"
    log "Restarted ${SERVICE}"
}

# ── Main ─────────────────────────────────────────────────────────────────────

case "${1:-}" in
    --status|-s)
        status
        ;;
    --logs|-l)
        logs "${2:-api}"
        ;;
    --restart|-r)
        restart "${2}"
        ;;
    --help|-h)
        echo "Usage: $0 [environment|command]"
        echo ""
        echo "Environments:"
        echo "  production  Deploy production (default)"
        echo "  staging     Deploy staging"
        echo ""
        echo "Commands:"
        echo "  --status    Show service health"
        echo "  --logs      Tail service logs (default: api)"
        echo "  --restart   Restart a service"
        echo ""
        ;;
    *)
        preflight
        deploy
        ;;
esac
