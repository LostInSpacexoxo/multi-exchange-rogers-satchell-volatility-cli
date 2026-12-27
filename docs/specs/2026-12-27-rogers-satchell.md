# Closed-candle Rogers–Satchell volatility v0.1.0

## Goal

Provide a keyless ESM library and CLI to compare Rogers–Satchell volatility for BTC and ETH across Gate.io, KuCoin, Coinbase, Hyperliquid, Kraken, HTX, Binance, Bybit, OKX and Bitget.

## Decisions

- Call the ten published Siebly REST clients directly. Use public spot candles and Hyperliquid perpetual candles. Show the actual market and quote for each venue.
- Default to BTC, hourly UTC candles and a 20-candle rolling window. Support 1m, 5m, 15m and 1h with 1–200 candles in one request per market (plus SDK metadata requests). Use the square root of the mean of the per-candle log products. No prior close, recursive seed or annualization is needed.
- Freeze a single cutoff before requests. Require the exact last closed bucket and contiguous history for every result. Sort, deduplicate identical rows and reject conflicts or gaps in the window. Keep failures visible and return a nonzero CLI status on partial results.
- Ship compiled JavaScript, declarations, a command, MIT license and usage examples. Keep live access opt-in for tests.

## Acceptance criteria

All ten clients return comparable estimates for valid fixture data regardless of row order or shape. Open and unconfirmed candles cannot enter a window. Invalid prices, short histories and failed requests produce actionable per-venue errors. The published package can be installed and used outside the checkout.

## Test plan

Check the estimator against hand-computed cases. Mock HTTP below the real SDKs and check request options, response mapping, cutoff boundaries, gaps and CLI output. Run typecheck, lint, build, offline tests and isolated tarball verification. Provide a RUN_LIVE_TESTS=1 public endpoint smoke test with per-venue results including Coinbase. The standing production API prohibition precludes executing that test here.
