import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMonthSummary } from '../src/summary.js';

test('summarizes approved, pending, rejected, and remaining hours', () => {
  const result = calculateMonthSummary([
    { hours: 5, status: 'approved' },
    { hours: 3, status: 'pending' },
    { hours: 2, status: 'rejected' },
  ], { cap: 16, monthlyFee: 6_000_000 });

  assert.deepEqual(result, {
    loggedHours: 8,
    approvedHours: 5,
    pendingHours: 3,
    remainingHours: 8,
    overCapHours: 0,
    estimatedFee: 1_875_000,
  });
});

test('flags hours beyond the cap and does not automatically estimate over-cap charges', () => {
  const result = calculateMonthSummary([
    { hours: 18, status: 'approved' },
  ], { cap: 16, monthlyFee: 6_000_000 });

  assert.equal(result.loggedHours, 18);
  assert.equal(result.remainingHours, 0);
  assert.equal(result.overCapHours, 2);
  assert.equal(result.estimatedFee, 6_000_000);
});

test('returns zeroed summary for an empty month', () => {
  assert.deepEqual(calculateMonthSummary([], { cap: 16, monthlyFee: 6_000_000 }), {
    loggedHours: 0,
    approvedHours: 0,
    pendingHours: 0,
    remainingHours: 16,
    overCapHours: 0,
    estimatedFee: 0,
  });
});
