import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import test from 'node:test';

function cli(...args) {
  return spawnSync(process.execPath, ['--import', './test/fixtures.js', 'dist/cli.js', ...args], {
    encoding: 'utf8',
  });
}

test('prints all markets and a common close', () => {
  const run = cli('--period', '2');
  assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.match(run.stdout, /2026-01-02T00:00:00.000Z/);
  assert.match(run.stdout, /hyperliquid\s+BTC\s+perp/);
  assert.equal(run.stdout.match(/%/g).length, 10);
});

test('JSON contains fractional values and honors the venue selection', () => {
  const run = cli('--period', '2', '--venues', 'coinbase,kraken', '--json');
  assert.equal(run.status, 0, run.stderr + run.stdout);
  const { results } = JSON.parse(run.stdout);
  assert.deepEqual(
    results.map((r) => r.symbol),
    ['BTC-USD', 'XBTUSD'],
  );
  assert.ok(results[0].volatility > 0 && results[0].volatility < 0.1);
});

test('fails visibly on missing venue data or invalid arguments', () => {
  const failed = cli('--asset', 'ETH', '--venues', 'coinbase', '--json');
  assert.equal(failed.status, 1);
  assert.ok(JSON.parse(failed.stdout).results[0].error);
  const invalid = cli('--period', '2.5');
  assert.equal(invalid.status, 2);
  assert.match(invalid.stderr, /period/);
});

test('live script skips by default', () => {
  const run = spawnSync(process.execPath, ['--import', './test/fixtures.js', 'test/live.js'], {
    env: { ...process.env, RUN_LIVE_TESTS: '0' },
    encoding: 'utf8',
  });
  assert.equal(run.status, 0);
  assert.match(run.stdout, /^SKIP/);
});
