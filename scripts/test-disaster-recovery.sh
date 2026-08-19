#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# BoliFlow POS — Test 1: Disaster Recovery
# ─────────────────────────────────────────────────────────────────────────────
# Validates: Backup → Destroy → Restore → Verify data integrity
#
# Prerequisites:
#   - Backend running (local or Docker)
#   - PostgreSQL accessible
#   - pg_dump, pg_restore, psql available
#
# Usage:
#   ./scripts/test-disaster-recovery.sh
# ─────────────────────────────────────────────────────────────────────────────

set -euo pipefail

API_URL="${API_URL:-http://localhost:3000}"
PG_HOST="${PG_HOST:-localhost}"
PG_PORT="${PG_PORT:-5432}"
PG_DB="${PG_DB:-boliflow}"
PG_USER="${PG_USER:-postgres}"
BACKUP_DIR="/tmp/boliflow-dr-test"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log()    { echo -e "${GREEN}[DR Test]${NC} $1"; }
warn()   { echo -e "${YELLOW}[DR Test]${NC} $1"; }
err()    { echo -e "${RED}[DR Test]${NC} $1" >&2; }
step()   { echo -e "\n${BLUE}━━━ Step $1: $2${NC}"; }
pass()   { echo -e "${GREEN}  ✓ PASS${NC} $1"; }
fail()   { echo -e "${RED}  ✕ FAIL${NC} $1"; FAILED=1; }

FAILED=0
ORDER_COUNT_BEFORE=0
ORDER_COUNT_AFTER=0

# ── Step 1: Capture pre-backup state ─────────────────────────────────────────
step 1 "Capturing pre-backup state"

log "Getting auth token..."
LOGIN=$(curl -sf "${API_URL}/api/auth/login" -X POST -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.com","password":"password123"}')
TOKEN=$(echo "$LOGIN" | python3 -c "import sys,json; print(json.load(sys.stdin)['accessToken'])" 2>/dev/null)
if [ -z "$TOKEN" ]; then
  fail "Could not authenticate"
  exit 1
fi
pass "Authenticated"

ORDER_COUNT_BEFORE=$(curl -sf "${API_URL}/api/orders" -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; print(len(json.load(sys.stdin)))")
log "Orders before backup: ${ORDER_COUNT_BEFORE}"

PRODUCT_COUNT=$(curl -sf "${API_URL}/api/products" -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; print(len(json.load(sys.stdin)))")
log "Products before backup: ${PRODUCT_COUNT}"

# ── Step 2: Create backup ────────────────────────────────────────────────────
step 2 "Creating database backup"

mkdir -p "${BACKUP_DIR}"
BACKUP_FILE="${BACKUP_DIR}/boliflow_dr_${TIMESTAMP}.sql.gz"

log "Running pg_dump..."
PGPASSWORD="${PG_PASSWORD:-}" pg_dump \
  -h "${PG_HOST}" -p "${PG_PORT}" -U "${PG_USER}" -d "${PG_DB}" \
  --format=plain --no-owner 2>/dev/null | gzip > "${BACKUP_FILE}"

BACKUP_SIZE=$(du -h "${BACKUP_FILE}" | cut -f1)
log "Backup created: ${BACKUP_FILE} (${BACKUP_SIZE})"

if [ -s "${BACKUP_FILE}" ]; then
  pass "Backup file exists and has content"
else
  fail "Backup file is empty"
  exit 1
fi

# ── Step 3: Create test data (simulates new orders) ──────────────────────────
step 3 "Creating test data to verify recovery"

log "Creating test order..."
PRODUCT_ID=$(curl -sf "${API_URL}/api/products" -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; print(json.load(sys.stdin)[0]['id'])")

curl -sf "${API_URL}/api/orders" -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"items\":[{\"productId\":\"${PRODUCT_ID}\",\"quantity\":2,\"price\":3.50}],\"orderType\":\"TAKEOUT\",\"payments\":[{\"method\":\"CASH\",\"amount\":7.00}]}" > /dev/null

ORDER_COUNT_MID=$(curl -sf "${API_URL}/api/orders" -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; print(len(json.load(sys.stdin)))")
log "Orders after test data: ${ORDER_COUNT_MID}"

if [ "$ORDER_COUNT_MID" -gt "$ORDER_COUNT_BEFORE" ]; then
  pass "Test order created successfully"
else
  fail "Test order was not created"
fi

# ── Step 4: Restore backup ───────────────────────────────────────────────────
step 4 "Restoring backup (simulating disaster recovery)"

warn "Restoring backup — this will overwrite current data..."
gunzip -c "${BACKUP_FILE}" | PGPASSWORD="${PG_PASSWORD:-}" psql \
  -h "${PG_HOST}" -p "${PG_PORT}" -U "${PG_USER}" -d "${PG_DB}" \
  --quiet 2>/dev/null

pass "Backup restored"

# ── Step 5: Verify restored state matches pre-backup ─────────────────────────
step 5 "Verifying restored data integrity"

sleep 2  # Allow connection pool to refresh

ORDER_COUNT_AFTER=$(curl -sf "${API_URL}/api/orders" -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; print(len(json.load(sys.stdin)))")
log "Orders after restore: ${ORDER_COUNT_AFTER}"

PRODUCT_COUNT_AFTER=$(curl -sf "${API_URL}/api/products" -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; print(len(json.load(sys.stdin)))")
log "Products after restore: ${PRODUCT_COUNT_AFTER}"

# ── Step 6: Validate ─────────────────────────────────────────────────────────
step 6 "Validation"

if [ "$ORDER_COUNT_AFTER" -eq "$ORDER_COUNT_BEFORE" ]; then
  pass "Order count matches pre-backup (${ORDER_COUNT_AFTER} = ${ORDER_COUNT_BEFORE})"
else
  fail "Order count mismatch: expected ${ORDER_COUNT_BEFORE}, got ${ORDER_COUNT_AFTER}"
fi

if [ "$PRODUCT_COUNT_AFTER" -eq "$PRODUCT_COUNT" ]; then
  pass "Product count matches pre-backup (${PRODUCT_COUNT_AFTER} = ${PRODUCT_COUNT})"
else
  fail "Product count mismatch: expected ${PRODUCT_COUNT}, got ${PRODUCT_COUNT_AFTER}"
fi

# ── Step 7: Verify API still works ───────────────────────────────────────────
step 7 "Verifying API functionality after restore"

HEALTH=$(curl -sf "${API_URL}/api/health" | python3 -c "import sys,json; print(json.load(sys.stdin)['status'])")
if [ "$HEALTH" = "ok" ]; then
  pass "API health check passed"
else
  fail "API health check failed"
fi

LOGIN2=$(curl -sf "${API_URL}/api/auth/login" -X POST -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.com","password":"password123"}' | python3 -c "import sys,json; print('ok')" 2>/dev/null)
if [ "$LOGIN2" = "ok" ]; then
  pass "Authentication works after restore"
else
  fail "Authentication failed after restore"
fi

# ── Summary ──────────────────────────────────────────────────────────────────
echo ""
if [ $FAILED -eq 0 ]; then
  echo -e "${GREEN}═══════════════════════════════════════════════════════════${NC}"
  echo -e "${GREEN}  DISASTER RECOVERY TEST: ALL PASSED ✓${NC}"
  echo -e "${GREEN}═══════════════════════════════════════════════════════════${NC}"
else
  echo -e "${RED}═══════════════════════════════════════════════════════════${NC}"
  echo -e "${RED}  DISASTER RECOVERY TEST: FAILED ✕${NC}"
  echo -e "${RED}═══════════════════════════════════════════════════════════${NC}"
fi

exit $FAILED
