import './fixtures.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import nock from 'nock';
import { compare, venues } from '../dist/index.js';

test('all ten SDKs align the same two candles despite different shapes and order', async () => {
  const report = await compare({ period: 2 });
  assert.equal(report.end, Date.parse('2026-01-02T00:00:00Z'));
  assert.equal(report.results.length, 10);
  assert.deepEqual(
    report.results.map((r) => r.venue),
    venues,
  );
  assert.deepEqual(
    report.results.filter((r) => r.error),
    [],
  );
  const expected = Math.sqrt(
    (Math.log(103 / 100) * Math.log(103 / 102) +
      Math.log(99 / 100) * Math.log(99 / 102) +
      Math.log(101 / 98) * Math.log(101 / 100) +
      Math.log(96 / 98) * Math.log(96 / 100)) /
      2,
  );
  for (const result of report.results) {
    assert.ok(Math.abs(result.volatility - expected) < 1e-14, result.venue);
  }
  assert.deepEqual(nock.pendingMocks(), []);
});

test('rejects invalid selections before network access', async () => {
  for (const selected of [[], ['unknown'], ['kraken', 'kraken']]) {
    await assert.rejects(compare({ venues: selected }), /venues/i);
  }
  await assert.rejects(compare({ asset: 'XYZ' }), /asset/i);
  await assert.rejects(compare({ period: 201 }), /period/i);
});

test('handles Coinbase unordered short-interval candles alongside a failed venue', async () => {
  const end = Date.parse('2026-01-02T00:00:00Z') / 1000;
  nock('https://api.coinbase.com')
    .get('/api/v3/brokerage/market/products/ETH-USD/candles')
    .query({ granularity: 'FIVE_MINUTE', start: end - 900, end, limit: 4 })
    .reply(200, {
      candles: [end - 600, end, end - 300].map((start) => ({
        start: String(start),
        open: '1',
        high: start === end ? '10' : '1',
        low: '1',
        close: '1',
      })),
    });
  nock('https://api.binance.com').get('/api/v3/klines').query(true).reply(503);
  const { results } = await compare({
    asset: 'ETH',
    venues: ['binance', 'coinbase'],
    interval: '5m',
    period: 2,
  });
  assert.ok(results[0].error);
  assert.equal(results[1].volatility, 0);
  assert.deepEqual(nock.pendingMocks(), []);
});

test('unconfirmed candles are missing even after their scheduled close', async () => {
  const t = Date.parse('2026-01-01T23:00:00Z');
  nock('https://www.okx.com')
    .get('/api/v5/market/candles')
    .query(true)
    .reply(200, {
      code: '0',
      msg: '',
      data: [[String(t), '1', '1', '1', '1', '0', '0', '0', '0']],
    });
  nock('https://api.gateio.ws')
    .get('/api/v4/spot/candlesticks')
    .query(true)
    .reply(200, [[String(t / 1000), '0', '1', '1', '1', '1', '0', false]]);
  const { results } = await compare({ venues: ['okx', 'gateio'], period: 1 });
  for (const result of results) assert.match(result.error, /Missing candle/);
});
