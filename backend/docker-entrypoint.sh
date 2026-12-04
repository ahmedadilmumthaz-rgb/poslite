#!/bin/sh
# BoliFlow API — container entrypoint
# Applies pending Prisma migrations before starting the server.
set -e

if [ "${SKIP_MIGRATIONS:-0}" != "1" ] && [ -n "${DATABASE_URL:-}" ]; then
  echo "[entrypoint] Applying database migrations..."
  if ! prisma migrate deploy; then
    echo "[entrypoint] prisma migrate deploy failed — refusing to start" >&2
    exit 1
  fi
fi

exec "$@"
