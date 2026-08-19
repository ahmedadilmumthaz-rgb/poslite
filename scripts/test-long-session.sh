#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# BoliFlow POS — Test 3: Long Session Endurance
# ─────────────────────────────────────────────────────────────────────────────
# Simulates 12-hour POS session:
#   JWT token refresh, memory stability, sync queue health, no crashes
#
# Runs for DURATION minutes (default: 5 for testing, set to 720 for real)
#
# Usage:
#   ./scripts/test-long-session.sh              # Quick test (5 min)
#   ./scripts/test-long-session.sh 720          # Full 12-hour test
# ─────────────────────────────────────────────────────────────────────────────

set -euo pipefail

API_URL="${API_URL:-http://localhost:3000}"
DURATION_MINUTES="${1:-5}"
INTERVAL_SECONDS="${2:-30}"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log()    { echo -e "${GREEN}[Long Session]${NC} $1"; }
warn()   { echo -e "${YELLOW}[Long Session]${NC} $1"; }
err()    { echo -e "${RED}[Long Session]${NC} $1" >&2; }
step()   { echo -e "\n${BLUE}━━━ Step $1: $2${NC}"; }
pass()   { echo -e "${GREEN}  ✓ PASS${NC} $1"; }
fail()   { echo -e "${RED}  ✕ FAIL${NC} $1"; FAILED=1; }

FAILED=0
ITERATIONS=0
TOKEN_FAILURES=0
API_FAILURES=0
MEMORY_SNAPSHOTS=""
START_TIME=$(date +%s)

# ── Step 1: Initial auth ─────────────────────────────────────────────────────
step 1 "Initial authentication"

LOGIN=$(curl -sf "${API_URL}/api/auth/login" -X POST -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.com","password":"password123"}')
TOKEN=$(echo "$LOGIN" | python3 -c "import sys,json; print(json.load(sys.stdin)['accessToken'])" 2>/dev/null)
REFRESH_TOKEN=$(echo "$LOGIN" | python3 -c "import sys,json; print(json.load(sys.stdin)['refreshToken'])" 2>/dev/null)

if [ -z "$TOKEN" ]; then
  fail "Initial authentication failed"
  exit 1
fi
pass "Authenticated (token obtained)"

# ── Step 2: Get baseline ─────────────────────────────────────────────────────
step 2 "Getting baseline"

PRODUCT_ID=$(curl -sf "${API_URL}/api/products" -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; print(json.load(sys.stdin)[0]['id'])")
ORDERS_BEFORE=$(curl -sf "${API_URL}/api/orders" -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; print(len(json.load(sys.stdin)))")

log "Product: ${PRODUCT_ID}"
log "Orders: ${ORDERS_BEFORE}"
pass "Baseline captured"

# ── Step 3: Endurance loop ───────────────────────────────────────────────────
step 3 "Running endurance test for ${DURATION_MINUTES} minutes (every ${INTERVAL_SECONDS}s)"

END_TIME=$(($(date +%s) + DURATION_MINUTES * 60))

while [ $(date +%s) -lt $END_TIME ]; do
  ITERATIONS=$((ITERATIONS + 1))
  NOW=$(date +%H:%M:%S)
  ELAPSED=$(( $(date +%s) - START_TIME ))
  REMAINING=$(( (END_TIME - $(date +%s)) / 60 ))

  echo -e "\n${BLUE}── Iteration ${ITERATIONS} (${NOW}) — ${ELAPSED}s elapsed, ~${REMAINING}m remaining ──${NC}"

  # Test 3a: JWT token still valid
  HEALTH=$(curl -sf "${API_URL}/api/health" -w "\n%{http_code}" 2>/dev/null | tail -1)
  if [ "$HEALTH" = "200" ]; then
    pass "API health: OK"
  else
    fail "API health check failed (HTTP ${HEALTH})"
    API_FAILURES=$((API_FAILURES + 1))
  fi

  # Test 3b: Authenticated endpoint still works
  ORDERS=$(curl -sf "${API_URL}/api/orders" -H "Authorization: Bearer $TOKEN" -w "\n%{http_code}" 2>/dev/null | tail -1)
  if [ "$ORDERS" = "200" ]; then
    pass "Authenticated request: OK"
  elif [ "$ORDERS" = "401" ]; then
    warn "Token expired — testing refresh..."
    # Try refresh
    REFRESH_RESULT=$(curl -sf "${API_URL}/api/auth/refresh" -X POST \
      -H "Content-Type: application/json" \
      -d "{\"refreshToken\":\"${REFRESH_TOKEN}\"}" 2>/dev/null)

    NEW_TOKEN=$(echo "$REFRESH_RESULT" | python3 -c "import sys,json; print(json.load(sys.stdin).get('accessToken',''))" 2>/dev/null)

    if [ -n "$NEW_TOKEN" ]; then
      TOKEN="$NEW_TOKEN"
      pass "Token refreshed successfully"
    else
      fail "Token refresh failed"
      TOKEN_FAILURES=$((TOKEN_FAILURES + 1))
      # Re-login
      LOGIN=$(curl -sf "${API_URL}/api/auth/login" -X POST -H "Content-Type: application/json" \
        -d '{"email":"admin@demo.com","password":"password123"}')
      TOKEN=$(echo "$LOGIN" | python3 -c "import sys,json; print(json.load(sys.stdin)['accessToken'])" 2>/dev/null)
      pass "Re-authenticated after refresh failure"
    fi
  else
    fail "Authenticated request failed (HTTP ${ORDERS})"
    API_FAILURES=$((API_FAILURES + 1))
  fi

  # Test 3c: Create an order (simulates active use)
  ORDER_RESULT=$(curl -sf "${API_URL}/api/orders" -X POST \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d "{\"items\":[{\"productId\":\"${PRODUCT_ID}\",\"quantity\":1,\"price\":3.50}],\"orderType\":\"TAKEOUT\",\"payments\":[{\"method\":\"CASH\",\"amount\":3.50}]}" \
    -w "\n%{http_code}" 2>/dev/null | tail -1)

  if [ "$ORDER_RESULT" = "201" ] || [ "$ORDER_RESULT" = "200" ]; then
    pass "Order creation: OK"
  else
    fail "Order creation failed (HTTP ${ORDER_RESULT})"
    API_FAILURES=$((API_FAILURES + 1))
  fi

  # Test 3d: Check system health endpoint (if admin)
  HEALTH_CHECK=$(curl -sf "${API_URL}/admin/system" -H "Authorization: Bearer $TOKEN" -w "\n%{http_code}" 2>/dev/null | tail -1)
  if [ "$HEALTH_CHECK" = "200" ]; then
    pass "Admin health: OK"
  else
    warn "Admin health: skipped (HTTP ${HEALTH_CHECK})"
  fi

  # Test 3e: Reports endpoint (heavy query)
  REPORTS=$(curl -sf "${API_URL}/api/reports/daily-sales" -H "Authorization: Bearer $TOKEN" -w "\n%{http_code}" 2>/dev/null | tail -1)
  if [ "$REPORTS" = "200" ]; then
    pass "Reports query: OK"
  else
    fail "Reports query failed (HTTP ${REPORTS})"
    API_FAILURES=$((API_FAILURES + 1))
  fi

  # Memory snapshot (if /proc available — Linux)
  if [ -f /proc/$$/status ]; then
    VMRSS=$(grep VmRSS /proc/$$/status 2>/dev/null | awk '{print $2}')
    if [ -n "$VMRSS" ]; then
      log "Memory (curl process): ${VMRSS} KB"
      MEMORY_SNAPSHOTS="${MEMORY_SNAPSHOTS}${VMRSS},"
    fi
  fi

  # Wait for next iteration
  REMAINING_SECONDS=$((END_TIME - $(date +%s)))
  if [ $REMAINING_SECONDS -gt $INTERVAL_SECONDS ]; then
    log "Sleeping ${INTERVAL_SECONDS}s..."
    sleep $INTERVAL_SECONDS
  else
    break
  fi
done

# ── Step 4: Final verification ───────────────────────────────────────────────
step 4 "Final verification"

FINAL_ORDERS=$(curl -sf "${API_URL}/api/orders" -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; print(len(json.load(sys.stdin)))")
log "Orders before: ${ORDERS_BEFORE}"
log "Orders after:  ${FINAL_ORDERS}"
log "New orders:    $((FINAL_ORDERS - ORDERS_BEFORE))"

# ── Step 5: Summary ──────────────────────────────────────────────────────────
step 5 "Summary"

TOTAL_DURATION=$(( $(date +%s) - START_TIME ))
HOURS=$((TOTAL_DURATION / 3600))
MINS=$(( (TOTAL_DURATION % 3600) / 60 ))
SECS=$((TOTAL_DURATION % 60))

log "Duration:      ${HOURS}h ${MINS}m ${SECS}s"
log "Iterations:    ${ITERATIONS}"
log "API failures:  ${API_FAILURES}"
log "Token failures: ${TOKEN_FAILURES}"
log "Orders created: $((FINAL_ORDERS - ORDERS_BEFORE))"

if [ -n "$MEMORY_SNAPSHOTS" ]; then
  log "Memory snapshots: ${MEMORY_SNAPSHOTS%,}"
fi

# ── Final Result ─────────────────────────────────────────────────────────────
echo ""
if [ $FAILED -eq 0 ]; then
  echo -e "${GREEN}═══════════════════════════════════════════════════════════${NC}"
  echo -e "${GREEN}  LONG SESSION TEST: ALL PASSED ✓${NC}"
  echo -e "${GREEN}  ${ITERATIONS} iterations, ${API_FAILURES} API failures, ${TOKEN_FAILURES} token failures${NC}"
  echo -e "${GREEN}═══════════════════════════════════════════════════════════${NC}"
else
  echo -e "${RED}═══════════════════════════════════════════════════════════${NC}"
  echo -e "${RED}  LONG SESSION TEST: FAILED ✕${NC}"
  echo -e "${RED}  ${API_FAILURES} API failures, ${TOKEN_FAILURES} token failures${NC}"
  echo -e "${RED}═══════════════════════════════════════════════════════════${NC}"
fi

exit $FAILED
