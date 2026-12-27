import { compare } from '../dist/index.js';

if (process.env.RUN_LIVE_TESTS !== '1') {
  console.log('SKIP live reads (set RUN_LIVE_TESTS=1 to enable)');
} else {
  const report = await compare();
  console.log('UTC close', new Date(report.end).toISOString());
  for (const row of report.results) {
    if ('error' in row || !Number.isFinite(row.volatility) || row.volatility < 0) {
      console.log('FAIL', row.venue, row.symbol, row.error ?? 'Invalid volatility');
      process.exitCode = 1;
    } else {
      console.log('PASS', row.venue, row.symbol, row.volatility);
    }
  }
}
