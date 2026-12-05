// Swipe webhook signature and billing math.
// Run with: npm run test:swipe

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = '0123456789abcdef0123456789abcdef';
process.env.REFRESH_TOKEN_SECRET = 'abcdef0123456789abcdef0123456789';

import assert from 'node:assert/strict';
import { signSwipeWebhook, verifySwipeWebhook } from '../src/services/swipe/webhooks';
import { amountForPeriod, periodLabel, PERIOD_DAYS } from '../src/services/billing';

const secret = 'whsec_test_secret_1234567890';
const raw = JSON.stringify({
  eventType: 'transaction.state_changed',
  data: { transaction_id: 'pay-1', transaction_code: 'REF-1', status: 'COMPLETED', amount: 29, currency: 'MVR' },
});
const id = 'msg_test_1';
const timestamp = String(Math.floor(Date.now() / 1000));
const signature = signSwipeWebhook(secret, id, timestamp, raw);

assert.equal(verifySwipeWebhook(raw, { id, timestamp, signature }, secret), true, 'valid signature');
assert.equal(verifySwipeWebhook(raw + ' ', { id, timestamp, signature }, secret), false, 'tampered body');
assert.equal(verifySwipeWebhook(raw, { id, timestamp: String(Number(timestamp) - 1000), signature }, secret), false, 'stale timestamp');
assert.equal(verifySwipeWebhook(raw, { id, timestamp, signature: 'v1,invalid' }, secret), false, 'invalid signature');
assert.equal(verifySwipeWebhook(raw, { id: null, timestamp, signature }, secret), false, 'missing id');

assert.equal(amountForPeriod(29, 'MONTH'), 29);
assert.equal(amountForPeriod(29, 'YEAR'), 290);
assert.equal(periodLabel('YEAR'), '12 months');
assert.equal(PERIOD_DAYS.MONTH, 30);
assert.equal(PERIOD_DAYS.YEAR, 365);

console.log('PASS  Swipe webhook signatures and billing math');
