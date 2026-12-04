#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# BoliFlow POS — Bare-metal server setup (Ubuntu 24.04, systemd + nginx)
#
# Produces:
#   PostgreSQL 16 + Redis 7 (apt, systemd)
#   Node 20 (NodeSource)
#   BoliFlow API under systemd (boliflow-api.service) → 127.0.0.1:3000
#   Frontend (dist/) served by nginx at /var/www/boliflow
#   nginx TLS with Cloudflare ORIGIN cert (in /etc/nginx/ssl)
#   Daily pg_dump backup (boliflow-backup.timer)
#
# Pre-requisites (on the VPS):
#   1. /etc/boliflow/boliflow.env  (see deploy/baremetal/conf/boliflow.env.example)
#   2. Cloudflare origin cert files:
#        /etc/nginx/ssl/cloudflare-origin.crt
#        /etc/nginx/ssl/cloudflare-origin.key
#      (Cloudflare → SSL/TLS → Origin Server → Create Certificate)
#   3. DNS A records (proxied) pointing app.boliflow.com + api.boliflow.com here
#
# Usage:
#   sudo bash setup-server.sh [GIT_REPO_URL]
#   (omit GIT_REPO_URL if the repo source is already at /opt/boliflow)
# ─────────────────────────────────────────────────────────────────────────────

set -euo pipefail

GIT_REPO="${1:-}"
APP_USER="boliflow"
APP_DIR=/opt/boliflow
WEB_DIR=/var/www/boliflow
ENV_FILE=/etc/boliflow/boliflow.env
NGINX_SSL_DIR=/etc/nginx/ssl

LOG='/tmp/boliflow-setup.log'

log() { echo -e "\033[0;32m[Setup]\033[0m $1" | tee -a "$LOG"; }
warn() { echo -e "\033[0;33m[Setup]\033[0m $1" | tee -a "$LOG"; }
err()  { echo -e "\033[0;31m[Setup]\033[0m $1" >&2 | tee -a "$LOG"; exit 1; }

[ "$(id -u)" = "0" ] || err "Run as root (sudo)."

log "BoliFlow bare-metal setup on $(. /etc/os-release; echo "$PRETTY_NAME")"

# ── 1. Packages ─────────────────────────────────────────────────────────────
apt-get update -y
apt-get install -y postgresql postgresql-contrib redis-server nginx git curl ca-certificates gnupg rsync >/dev/null

# Node 20 via NodeSource
if ! command -v node &>/dev/null || [ "$(node -v | cut -d. -f1 | tr -d v)" -lt 20 ]; then
    log "Installing Node.js 20 (NodeSource)..."
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
    apt-get install -y nodejs
fi
log "node $(node -v) / npm $(npm -v)"

# ── 2. PostgreSQL role + database ───────────────────────────────────────────
DB_USER="boliflow"
DB_NAME="boliflow"
DB_PASSWORD="$(grep -oP "(?<=DATABASE_URL=postgresql://)[^:]+" "$ENV_FILE" 2>/dev/null | head -1)"
DB_PASS_RAW="$(grep -oP "(?<=postgresql://$DB_USER:)[^@]+(?=@)" "$ENV_FILE" 2>/dev/null | head -1)"

systemctl enable --now postgresql redis-server >/dev/null 2>&1 || true

if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='$DB_USER'" | grep -q 1; then
    sudo -u postgres psql -c "CREATE ROLE $DB_USER LOGIN PASSWORD '$DB_PASS_RAW';"
    sudo -u postgres psql -c "CREATE DATABASE $DB_NAME OWNER $DB_USER;"
    log "Created PostgreSQL role '$DB_USER' + database '$DB_NAME'"
else
    log "PostgreSQL role '$DB_USER' already exists"
fi

# ── 3. Service user + directories ───────────────────────────────────────────
id -u "$APP_USER" &>/dev/null || {
    useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
    log "Created system user '$APP_USER'"
}

mkdir -p "$APP_DIR" "$WEB_DIR" /etc/boliflow "$NGINX_SSL_DIR" /var/backups/boliflow
[ -f "$ENV_FILE" ] || err "$ENV_FILE missing — create it first (see deploy/baremetal/conf/boliflow.env.example)"
chmod 600 "$ENV_FILE"

# ── 4. Source code ──────────────────────────────────────────────────────────
if [ -d "$APP_DIR/.git" ]; then
    log "Repo already present at $APP_DIR — pulling latest..."
    sudo -u "$APP_USER" git -C "$APP_DIR" pull --ff-only
elif [ -n "$GIT_REPO" ]; then
    log "Cloning $GIT_REPO → $APP_DIR"
    git clone "$GIT_REPO" "$APP_DIR"
    chown -R "$APP_USER":"$APP_USER" "$APP_DIR"
else
    log "Copying repo into $APP_DIR (running from this checkout)..."
    rsync -a --exclude node_modules --exclude .git --exclude dist ./ "$APP_DIR"/
    chown -R "$APP_USER":"$APP_USER" "$APP_DIR"
fi

# ── 5. Build backend (npm ci → prisma → tsc) ───────────────────────────────
cd "$APP_DIR/backend"
log "Installing backend deps + compiling..."
sudo -u "$APP_USER" sh -c 'cd /opt/boliflow/backend && npm ci && npx prisma generate && npx tsc'

# Prisma migration (need live DATABASE_URL → load env)
log "Running database migrations..."
set -a; . "$ENV_FILE"; set +a
npx prisma migrate deploy
unset DATABASE_URL

# ── 6. Build frontend + publish to web root ─────────────────────────────────
log "Building frontend..."
(cd "$APP_DIR" && node build.js)
rsync -a --delete "$APP_DIR/dist/" "$WEB_DIR"/
chown -R www-data:www-data "$WEB_DIR" || true

# ── 7. systemd units ────────────────────────────────────────────────────────
for unit in boliflow-api.service boliflow-backup.service boliflow-backup.timer; do
    cp "$APP_DIR/deploy/baremetal/systemd/$unit" /etc/systemd/system/
done
systemctl daemon-reload
systemctl enable --now boliflow-api.service
systemctl enable --now boliflow-backup.timer
log "Enabled boliflow-api.service + boliflow-backup.timer"

# ── 8. nginx sites + Cloudflare origin TLS ──────────────────────────────────
[ -f "$NGINX_SSL_DIR/cloudflare-origin.crt" ] || \
    warn "cloudflare-origin.crt missing — place it in $NGINX_SSL_DIR before enabling TLS"
[ -f "$NGINX_SSL_DIR/cloudflare-origin.key" ] || \
    warn "cloudflare-origin.key missing — place it in $NGINX_SSL_DIR before enabling TLS"

# Freshest Cloudflare edge ranges for real client IPs
curl -fsSL https://www.cloudflare.com/ips-v4 -o /tmp/cf-ips || true
if [ -s /tmp/cf-ips ]; then
    {
        echo "# Cloudflare edge IP ranges (fetched $(date -u +%F))";
        sed 's/^/set_real_ip_from /' /tmp/cf-ips;
        echo "real_ip_header CF-Connecting-IP;";
    } > /etc/nginx/conf.d/cloudflare-real-ip.conf
    log "Wrote Cloudflare real-IP ranges → /etc/nginx/conf.d/cloudflare-real-ip.conf"
else
    cp "$APP_DIR/deploy/baremetal/nginx/cloudflare-real-ip.conf" /etc/nginx/conf.d/
fi

cp "$APP_DIR/deploy/baremetal/nginx/app.boliflow.com.conf" /etc/nginx/sites-available/boliflow-app
cp "$APP_DIR/deploy/baremetal/nginx/api.boliflow.com.conf" /etc/nginx/sites-available/boliflow-api
rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/boliflow-app /etc/nginx/sites-enabled/boliflow-app
ln -sf /etc/nginx/sites-available/boliflow-api /etc/nginx/sites-enabled/boliflow-api

nginx -t && systemctl reload nginx
log "nginx configured + reloaded"

# ── 9. Verify ───────────────────────────────────────────────────────────────
log "Waiting for API health..."
for i in $(seq 1 30); do
    if curl -sf http://127.0.0.1:3000/api/health >/dev/null 2>&1; then
        log "✅ API healthy"
        break
    fi
    sleep 2
done
[ "$i" -lt 30 ] || { err "API health check failed — see: journalctl -u boliflow-api -e"; }

log ""
log "🎉 Bare-metal deployment complete."
log "   Frontend : https://app.boliflow.com"
log "   API      : https://api.boliflow.com  (or app.boliflow.com/api)"
log "   Backups  : systemctl status boliflow-backup.timer"
log ""
log "Next (Cloudflare): set SSL mode to Full [strict] on app/api.boliflow.com."