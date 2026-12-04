#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# BoliFlow POS — Database Backup Script
# ─────────────────────────────────────────────────────────────────────────────
# Usage:
#   ./backup.sh                    # Manual backup
#   ./backup.sh --cron             # Install nightly cron
#   ./backup.sh --restore <file>   # Restore from backup
#
# Requires: pg_dump, gzip, (optional) rclone for offsite
# ─────────────────────────────────────────────────────────────────────────────

set -euo pipefail

# ── Configuration ────────────────────────────────────────────────────────────
BACKUP_DIR="${BACKUP_DIR:-/var/backups/boliflow}"
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"

# Derive Postgres connection from DATABASE_URL when present (bare-metal systemd
# loads /etc/boliflow/boliflow.env, which sets DATABASE_URL). Otherwise fall
# back to the defaults below.
if [ -n "${DATABASE_URL:-}" ]; then
    PG_USER="${PG_USER:-$(printf '%s' "$DATABASE_URL" | sed -E 's|postgresql://([^:/]+):.*|\1|')}"
    PG_PASSWORD="${PG_PASSWORD:-$(printf '%s' "$DATABASE_URL" | sed -E 's|postgresql://[^:]+:([^@]+)@.*|\1|')}"
    PG_HOST="${PG_HOST:-$(printf '%s' "$DATABASE_URL" | sed -E 's|postgresql://[^@]+@([^:/]+).*|\1|')}"
    PG_PORT="${PG_PORT:-$(printf '%s' "$DATABASE_URL" | sed -E 's|postgresql://[^@]+@[^:]+:([0-9]+)/.*|\1|')}"
    PG_DB="${PG_DB:-$(printf '%s' "$DATABASE_URL" | sed -E 's|postgresql://[^@]+@[^:]+:[0-9]+/([^?]+).*|\1|')}"
fi
PG_HOST="${PG_HOST:-localhost}"
PG_PORT="${PG_PORT:-5432}"
PG_DB="${PG_DB:-boliflow}"
PG_USER="${PG_USER:-boliflow}"
RCLONE_REMOTE="${RCLONE_REMOTE:-}" # e.g., "b2:boliflow-backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="${BACKUP_DIR}/boliflow_${PG_DB}_${TIMESTAMP}.sql.gz"

# ── Colors ───────────────────────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log()  { echo -e "${GREEN}[Backup]${NC} $1"; }
warn() { echo -e "${YELLOW}[Warning]${NC} $1"; }
err()  { echo -e "${RED}[Error]${NC} $1" >&2; }

# ── Functions ────────────────────────────────────────────────────────────────

do_backup() {
    log "Starting backup of ${PG_DB}..."

    mkdir -p "${BACKUP_DIR}"

    # Dump and compress
    PGPASSWORD="${PG_PASSWORD:-}" pg_dump \
        -h "${PG_HOST}" \
        -p "${PG_PORT}" \
        -U "${PG_USER}" \
        -d "${PG_DB}" \
        --format=plain \
        --no-owner \
        --no-privileges \
        2>/dev/null | gzip > "${BACKUP_FILE}"

    local SIZE
    SIZE=$(du -h "${BACKUP_FILE}" | cut -f1)
    log "Backup complete: ${BACKUP_FILE} (${SIZE})"

    # Offsite sync (if rclone configured)
    if [ -n "${RCLONE_REMOTE}" ] && command -v rclone &>/dev/null; then
        log "Syncing to offsite: ${RCLONE_REMOTE}"
        rclone copy "${BACKUP_FILE}" "${RCLONE_REMOTE}/" --progress
        log "Offsite sync complete"
    fi

    # Cleanup old backups
    cleanup_old
}

cleanup_old() {
    local COUNT
    COUNT=$(find "${BACKUP_DIR}" -name "boliflow_*.sql.gz" -mtime +${BACKUP_KEEP_DAYS} | wc -l)
    if [ "$COUNT" -gt 0 ]; then
        find "${BACKUP_DIR}" -name "boliflow_*.sql.gz" -mtime +${BACKUP_KEEP_DAYS} -delete
        log "Cleaned up ${COUNT} old backup(s)"
    fi
}

do_restore() {
    local RESTORE_FILE="$1"
    if [ ! -f "${RESTORE_FILE}" ]; then
        err "File not found: ${RESTORE_FILE}"
        exit 1
    fi

    warn "⚠️  This will OVERWRITE the database '${PG_DB}'!"
    read -p "Are you sure? (yes/no): " CONFIRM
    if [ "${CONFIRM}" != "yes" ]; then
        log "Restore cancelled."
        exit 0
    fi

    log "Restoring from ${RESTORE_FILE}..."

    gunzip -c "${RESTORE_FILE}" | PGPASSWORD="${PG_PASSWORD:-}" psql \
        -h "${PG_HOST}" \
        -p "${PG_PORT}" \
        -U "${PG_USER}" \
        -d "${PG_DB}" \
        --quiet 2>/dev/null

    log "Restore complete"
}

install_cron() {
    local SCRIPT_PATH
    SCRIPT_PATH=$(readlink -f "$0")
    local CRON_LINE="0 2 * * * PG_PASSWORD=${PG_PASSWORD:-} ${SCRIPT_PATH} >> /var/log/boliflow-backup.log 2>&1"

    (crontab -l 2>/dev/null | grep -v "boliflow.*backup"; echo "${CRON_LINE}") | crontab -
    log "Nightly backup cron installed (runs at 2:00 AM)"
    log "Logs: /var/log/boliflow-backup.log"
}

list_backups() {
    log "Available backups:"
    ls -lh "${BACKUP_DIR}"/boliflow_*.sql.gz 2>/dev/null || echo "  No backups found"
}

# ── Main ─────────────────────────────────────────────────────────────────────

case "${1:-}" in
    --cron)
        install_cron
        ;;
    --restore)
        do_restore "${2:?Usage: $0 --restore <backup-file>}"
        ;;
    --list)
        list_backups
        ;;
    *)
        do_backup
        ;;
esac
