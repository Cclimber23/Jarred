import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChartSeries } from '../src/analytics.js';

const contract = { cap: 16, monthlyFee: 6_000_000 };

test('builds a weekly view for one month and excludes rejected work from usage', () => {
  const series = buildChartSeries([
    { date: '2026-04-02', hours: 2, status: 'approved' },
    { date: '2026-04-04', hours: 1, status: 'pending' },
    { date: '2026-04-10', hours: 16, status: 'approved' },
    { date: '2026-04-12', hours: 3, status: 'rejected' },
    { date: '2026-03-31', hours: 8, status: 'approved' },
  ], { ...contract, mode: 'monthly', month: '2026-04' });

  assert.equal(series.length, 5);
  assert.deepEqual(series[0], { label: '1–7', hours: 3, fee: 750_000 });
  assert.deepEqual(series[1], { label: '8–14', hours: 16, fee: 5_250_000 });
  assert.deepEqual(series.slice(2).map(({ hours, fee }) => ({ hours, fee })), [
    { hours: 0, fee: 0 }, { hours: 0, fee: 0 }, { hours: 0, fee: 0 },
  ]);
});

test('builds a twelve-month annual view with monthly fee caps applied independently', () => {
  const series = buildChartSeries([
    { date: '2026-01-08', hours: 2, status: 'approved' },
    { date: '2026-01-09', hours: 1, status: 'pending' },
    { date: '2026-03-18', hours: 18, status: 'approved' },
    { date: '2025-12-20', hours: 16, status: 'approved' },
  ], { ...contract, mode: 'annual', year: 2026 });

  assert.equal(series.length, 12);
  assert.deepEqual(series[0], { label: 'Jan', hours: 3, fee: 750_000 });
  assert.deepEqual(series[1], { label: 'Feb', hours: 0, fee: 0 });
  assert.deepEqual(series[2], { label: 'Mar', hours: 18, fee: 6_000_000 });
  assert.equal(series.reduce((sum, item) => sum + item.fee, 0), 6_750_000);
});
