#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { compare, venues, type Asset, type Venue, type Interval } from './index.js';

const help = `Usage: rs-vol [options]

Compare Rogers–Satchell volatility across closed candles.

  --asset BTC|ETH           Base asset (default BTC)
  --interval 1m|5m|15m|1h   Candle length (default 1h)
  --period N                Closed candles, 1–200 (default 20)
  --venues LIST             Comma-separated venues (default all)
  --json                    Print fractions and Unix millisecond timestamps
  -h, --help                Show this help
  -v, --version             Show the version

Venues: ${venues.join(', ')}`;

async function main() {
  const { values } = parseArgs({
    options: {
      asset: { type: 'string' },
      interval: { type: 'string' },
      period: { type: 'string' },
      venues: { type: 'string' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });
  if (values.help) return console.log(help);
  if (values.version) return console.log('0.1.0');

  const report = await compare({
    asset: values.asset?.toUpperCase() as Asset | undefined,
    interval: values.interval as Interval | undefined,
    period: values.period === undefined ? undefined : Number(values.period),
    venues: values.venues?.split(',').map((v) => v.trim().toLowerCase() as Venue),
  });

  if (report.results.some((r) => 'error' in r)) process.exitCode = 1;
  if (values.json) return console.log(JSON.stringify(report, null, 2));

  console.log(
    `${report.asset}  ${report.period} × ${report.interval}  close ${new Date(report.end).toISOString()}`,
  );
  console.log('Venue         Symbol      Market  RS volatility');
  for (const row of report.results) {
    const market = row.venue === 'hyperliquid' ? 'perp' : 'spot';
    const value = 'error' in row ? 'ERROR ' + row.error : (row.volatility * 100).toFixed(4) + '%';
    console.log(row.venue.padEnd(13), row.symbol.padEnd(11), market.padEnd(7), value);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 2;
});
