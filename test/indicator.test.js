import assert from 'node:assert/strict';
import test from 'node:test';
import { rogersSatchell } from '../dist/indicator.js';

const hour = 3600000;
const now = Date.parse('2026-01-02T00:00:00Z');
const flat = { start: now - 2 * hour, open: 100, high: 100, low: 100, close: 100 };
const last = { start: now - hour, open: 100, high: 400, low: 50, close: 200 };
const options = { period: 2, now };

test('averages log products before taking the square root, without a previous close', () => {
  // Upper and lower products are each 2 * ln(2)^2.
  const value = rogersSatchell([last, flat], options);
  assert.ok(Math.abs(value - Math.SQRT2 * Math.LN2) < 1e-14);
  assert.equal(rogersSatchell([{ ...last, high: 200, low: 100 }], { now, period: 1 }), 0);
});

test('defaults to exactly 20 hourly bars, ignoring stale, forming and future data', () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ ...flat, start: now - (i + 1) * hour }));
  assert.equal(
    rogersSatchell(
      [
        ...rows,
        { ...last, start: now - 21 * hour },
        { ...last, start: now },
        { ...last, start: now + hour },
      ],
      { now: now + hour - 1 },
    ),
    0,
  );
  assert.throws(() => rogersSatchell(rows.slice(1), { now }), /missing/i);
});

test('accepts identical duplicates but rejects gaps and conflicting duplicates', () => {
  const value = rogersSatchell([last, flat], options);
  assert.equal(rogersSatchell([last, flat, last], options), value);
  assert.throws(
    () => rogersSatchell([last, last, { ...flat, start: now - 3 * hour }], options),
    /missing/i,
  );
  assert.throws(() => rogersSatchell([last, flat, { ...last, low: 30 }], options), /conflict/i);
});

test('checks prices, alignment and window parameters', () => {
  for (const patch of [
    { high: 150 },
    { low: 110 },
    { open: NaN },
    { close: Infinity },
    { low: 0 },
    { low: -1 },
  ]) {
    assert.throws(() => rogersSatchell([flat, { ...last, ...patch }], options), /OHLC/);
  }
  assert.throws(
    () => rogersSatchell([flat, { ...last, start: last.start + 1 }], options),
    /align/i,
  );
  for (const period of [0, -1, 1.5, Infinity, NaN]) {
    assert.throws(() => rogersSatchell([], { now, period }), /period/i);
  }
  assert.throws(() => rogersSatchell([], { now, interval: '10m' }), /interval/i);
  assert.throws(() => rogersSatchell([], { now: NaN }), /time/i);
});
