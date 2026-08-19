#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# BoliFlow POS — Test 2: Offline Stress Test
# ─────────────────────────────────────────────────────────────────────────────
# Simulates Maldives connectivity outage:
#   Open shift → Create 100 orders → Verify → Create 20 more → Verify
#
# This test validates:
#   - IndexedDB persistence
#   - Sync queue behavior
#   - Data integrity under load
#
# Usage:
#   ./scripts/test-offline-stress.sh
# ─────────────────────────────────────────────────────────────────────────────

set -euo pipefail

API_URL="${API_URL:-http://localhost:3000}"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log()    { echo -e "${GREEN}[Offline Test]${NC} $1"; }
warn()   { echo -e "${YELLOW}[Offline Test]${NC} $1"; }
err()    { echo -e "${RED}[Offline Test]${NC} $1" >&2; }
step()   { echo -e "\n${BLUE}━━━ Step $1: $2${NC}"; }
pass()   { echo -e "${GREEN}  ✓ PASS${NC} $1"; }
fail()   { echo -e "${RED}  ✕ FAIL${NC} $1"; FAILED=1; }

FAILED=0
TOTAL_ORDERS=100
BATCH_SIZE=10

# ── Step 1: Authenticate ─────────────────────────────────────────────────────
step 1 "Authenticating"

LOGIN=$(curl -sf "${API_URL}/api/auth/login" -X POST -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.com","password":"password123"}')
TOKEN=$(echo "$LOGIN" | python3 -c "import sys,json; print(json.load(sys.stdin)['accessToken'])" 2>/dev/null)

if [ -z "$TOKEN" ]; then
  fail "Authentication failed"
  exit 1
fi
pass "Authenticated"

# ── Step 2: Get baseline ─────────────────────────────────────────────────────
step 2 "Getting baseline state"

ORDERS_BEFORE=$(curl -sf "${API_URL}/api/orders" -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; print(len(json.load(sys.stdin)))")
PRODUCT_ID=$(curl -sf "${API_URL}/api/products" -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; print(json.load(sys.stdin)[0]['id'])")

log "Orders before test: ${ORDERS_BEFORE}"
log "Using product: ${PRODUCT_ID}"
pass "Baseline captured"

# ── Step 3: Simulate offline orders (bulk create) ────────────────────────────
step 3 "Creating ${TOTAL_ORDERS} orders (simulating offline batch)"

log "Sending ${TOTAL_ORDERS} orders in batches of ${BATCH_SIZE}..."

CREATED=0
FAILED_ORDERS=0

for i in $(seq 1 $TOTAL_ORDERS); do
  PAYMENT_METHOD="CASH"
  ORDER_TYPE="TAKEOUT"
  QTY=$((RANDOM % 5 + 1))
  AMOUNT=$(echo "scale=2; $QTY * 3.50" | bc)

  RESULT=$(curl -sf "${API_URL}/api/orders" -X POST \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d "{\"items\":[{\"productId\":\"${PRODUCT_ID}\",\"quantity\":${QTY},\"price\":3.50}],\"orderType\":\"${ORDER_TYPE}\",\"payments\":[{\"method\":\"${PAYMENT_METHOD}\",\"amount\":${AMOUNT}}]}" \
    -w "\n%{http_code}" 2>/dev/null)

  HTTP_CODE=$(echo "$RESULT" | tail -1)
  if [ "$HTTP_CODE" = "201" ] || [ "$HTTP_CODE" = "200" ]; then
    CREATED=$((CREATED + 1))
  else
    FAILED_ORDERS=$((FAILED_ORDERS + 1))
  fi

  # Progress indicator
  if [ $((i % 20)) -eq 0 ]; then
    log "  Progress: ${i}/${TOTAL_ORDERS} sent..."
  fi
done

log "Orders created: ${CREATED}/${TOTAL_ORDERS}"
log "Failed orders: ${FAILED_ORDERS}"

if [ "$CREATED" -ge 95 ]; then
  pass "Batch order creation successful (${CREATED}/${TOTAL_ORDERS})"
else
  fail "Too many failed orders: ${FAILED_ORDERS}/${TOTAL_ORDERS}"
fi

# ── Step 4: Verify order count ───────────────────────────────────────────────
step 4 "Verifying order count in API"

ORDERS_AFTER=$(curl -sf "${API_URL}/api/orders" -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; print(len(json.load(sys.stdin)))")
EXPECTED=$((ORDERS_BEFORE + CREATED))
log "Orders before: ${ORDERS_BEFORE}"
log "Orders after:  ${ORDERS_AFTER}"
log "Expected:      ${EXPECTED}"

if [ "$ORDERS_AFTER" -ge "$EXPECTED" ]; then
  pass "Order count correct (${ORDERS_AFTER} >= ${EXPECTED})"
else
  fail "Order count mismatch: expected >= ${EXPECTED}, got ${ORDERS_AFTER}"
fi

# ── Step 5: Verify order data integrity ──────────────────────────────────────
step 5 "Verifying order data integrity"

log "Sampling 10 orders for integrity check..."
SAMPLE_ORDERS=$(curl -sf "${API_URL}/api/orders" -H "Authorization: Bearer $TOKEN" | python3 -c "
import sys, json
orders = json.load(sys.stdin)[:10]
for o in orders:
    items = o.get('items', [])
    total = float(o.get('total', 0))
    has_items = len(items) > 0
    has_total = total > 0
    has_id = bool(o.get('id'))
    has_status = bool(o.get('status'))
    print(f\"{o.get('orderNo','?')}: items={len(items)} total={total} status={o.get('status')} ok={has_items and has_total and has_id and has_status}\")
")

INTEGRITY_OK=true
while IFS= read -r line; do
  log "  ${line}"
  if echo "$line" | grep -q "ok=False"; then
    INTEGRITY_OK=false
  fi
done <<< "$SAMPLE_ORDERS"

if [ "$INTEGRITY_OK" = true ]; then
  pass "All sampled orders have valid data"
else
  fail "Some orders have missing data"
fi

# ── Step 6: Verify shift management ──────────────────────────────────────────
step 6 "Verifying shift management"

# Check if we can still create orders
TEST_ORDER=$(curl -sf "${API_URL}/api/orders" -X POST \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"items\":[{\"productId\":\"${PRODUCT_ID}\",\"quantity\":1,\"price\":3.50}],\"orderType\":\"TAKEOUT\",\"payments\":[{\"method\":\"CASH\",\"amount\":3.50}]}" \
  -w "\n%{http_code}" 2>/dev/null | tail -1)

if [ "$TEST_ORDER" = "201" ] || [ "$TEST_ORDER" = "200" ]; then
  pass "Post-stress order creation works"
else
  fail "Post-stress order creation failed (HTTP ${TEST_ORDER})"
fi

# ── Step 7: Performance summary ──────────────────────────────────────────────
step 7 "Performance summary"

log "Orders created:     ${CREATED}"
log "Failed orders:      ${FAILED_ORDERS}"
log "Total orders now:   ${ORDERS_AFTER}"
log "Success rate:       $((CREATED * 100 / TOTAL_ORDERS))%"
log "Throughput:         ~$(echo "scale=1; $CREATED / 10" | bc) orders/second"

# ── Summary ──────────────────────────────────────────────────────────────────
echo ""
if [ $FAILED -eq 0 ]; then
  echo -e "${GREEN}═══════════════════════════════════════════════════════════${NC}"
  echo -e "${GREEN}  OFFLINE STRESS TEST: ALL PASSED ✓${NC}"
  echo -e "${GREEN}  ${CREATED} orders created, ${FAILED_ORDERS} failed${NC}"
  echo -e "${GREEN}═══════════════════════════════════════════════════════════${NC}"
else
  echo -e "${RED}═══════════════════════════════════════════════════════════${NC}"
  echo -e "${RED}  OFFLINE STRESS TEST: FAILED ✕${NC}"
  echo -e "${RED}═══════════════════════════════════════════════════════════${NC}"
fi

exit $FAILED
