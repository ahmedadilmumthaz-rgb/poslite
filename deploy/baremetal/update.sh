#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# BoliFlow POS — Bare-metal update (git pull → build → restart → reload nginx)
# Usage: sudo bash update.sh [GIT_REPO_URL]
# ─────────────────────────────────────────────────────────────────────────────

set -euo pipefail

GIT_REPO="${1:-}"
APP_DIR=/opt/boliflow
WEB_DIR=/var/www/boliflow
ENV_FILE=/etc/boliflow/boliflow.env

log() { echo -e "\033[0;32m[Update]\033[0m $1"; }
err() { echo -e "\033[0;31m[Update]\033[0m $1" >&2; exit 1; }

[ "$(id -u)" = "0" ] || err "Run as root (sudo)."
[ -f "$ENV_FILE" ] || err "$ENV_FILE missing."

log "Pulling latest code..."
if [ -d "$APP_DIR/.git" ]; then
    git -C "$APP_DIR" pull --ff-only
elif [ -n "$GIT_REPO" ]; then
    git clone "$GIT_REPO" "$APP_DIR"
else
    err "No git repo at $APP_DIR and no GIT_REPO provided."
fi

log "Rebuilding backend..."
sudo -u boliflow sh -c 'cd /opt/boliflow/backend && npm ci && npx prisma generate && npx tsc'

log "Running database migrations..."
set -a; . "$ENV_FILE"; set +a
(cd "$APP_DIR/backend" && npx prisma migrate deploy)
unset DATABASE_URL

log "Rebuilding frontend..."
(cd "$APP_DIR" && node build.js)
rsync -a --delete "$APP_DIR/dist/" "$WEB_DIR"/

log "Restarting services..."
systemctl restart boliflow-api.service
systemctl reload nginx

log "Waiting for API health..."
for i in $(seq 1 30); do
    if curl -sf http://127.0.0.1:3000/api/health >/dev/null 2>&1; then
        log "✅ API healthy"
        break
    fi
    sleep 2
done
[ "$i" -lt 30 ] || err "API health check failed — journalctl -u boliflow-api -e"

log "🎉 Update complete."