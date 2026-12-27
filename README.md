# multi-exchange-rogers-satchell-volatility-cli

Compare drift-independent Rogers–Satchell volatility across ten markets at the same UTC candle close. The `rs-vol` CLI and ESM library read public OHLC data without credentials. There are no account or order operations.

## Install and run

Use Node.js 22.18 or newer with npm. From the project root, install the locked dependencies and build v0.1.0.

```sh
npm ci
npm run build
node dist/cli.js --help
```

These commands read current public market data.

```sh
node dist/cli.js
node dist/cli.js --asset ETH --interval 15m --period 24 --venues coinbase,kraken --json
```

To install the local release in a separate project, run the following from the checkout.

```sh
npm pack
mkdir rs-example
cd rs-example
npm init -y
npm install ../multi-exchange-rogers-satchell-volatility-cli-0.1.0.tgz
npx rs-vol --venues gateio,binance,okx
```

| Option | Default | Accepted values |
| --- | --- | --- |
| `--asset` | `BTC` | `BTC`, `ETH` |
| `--interval` | `1h` | `1m`, `5m`, `15m`, `1h` |
| `--period` | `20` | 1–200 closed candles |
| `--venues` | All ten | Comma-separated venue IDs from the table below |
| `--json` | Off | Print fractions and Unix millisecond timestamps |
| `--help`, `--version` | Off | Print usage or version and exit |

Exit status is 0 for success, 1 if any venue failed and 2 for invalid arguments. A venue error leaves the other results available.

## Reproduce an offline comparison

From the checkout after building, run the CLI with HTTP fixtures and a fixed clock. This is actual output from the command below. Each SDK receives the same synthetic prices in its own response format, so the percentages agree. These are test values.

```sh
node --import ./test/fixtures.js dist/cli.js --period 2
```

```text
BTC  2 × 1h  close 2026-01-02T00:00:00.000Z
Venue         Symbol      Market  RS volatility
gateio        BTC_USDT    spot    2.9412%
kucoin        BTC-USDT    spot    2.9412%
coinbase      BTC-USD     spot    2.9412%
hyperliquid   BTC         perp    2.9412%
kraken        XBTUSD      spot    2.9412%
htx           btcusdt     spot    2.9412%
binance       BTCUSDT     spot    2.9412%
bybit         BTCUSDT     spot    2.9412%
okx           BTC-USDT    spot    2.9412%
bitget        BTCUSDT     spot    2.9412%
```

## Calculation and alignment

For open O, high H, low L and close C, each candle contributes the following [Rogers–Satchell variance term](https://docs.quantreo.com/features-engineering/volatility/).

```text
v = ln(H/O) × ln(H/C) + ln(L/O) × ln(L/C)
volatility = sqrt(sum(v) / period)
```

The result measures volatility per candle. The table shows a percentage. JSON and the library return a fraction. There is no annualization, prior-close adjustment or recursive seed. Warm-up takes exactly one full window. Each new closed bucket replaces the oldest in the next calculation. Gaps between one close and the next open do not enter the formula.

The comparison reads the system clock once before fetching. It rounds down to the UTC interval boundary and uses that boundary as the exclusive end of the window. For example, at 10:37 UTC with hourly bars, the last included candle opens at 09:00 and closes at 10:00. Keep the system clock synchronized.

- Each adapter converts opening times to milliseconds. The estimator indexes rows by time and walks the required buckets in chronological order. Identical duplicates count once.
- [Coinbase public candles](https://docs.cdp.coinbase.com/api-reference/advanced-trade-api/rest-api/public/get-public-product-candles) use a padded range in seconds. The adapter uses each object's `start` field regardless of response order. Gate.io and OKX rows also need a closed flag.
- A missing bucket, conflicting duplicate, misaligned timestamp or invalid OHLC in the window fails that venue. No forward filling or shifting to an earlier close occurs. If a venue is slow to finalize a candle, retry after it publishes the close.

## ESM library

Run this example in the installed project or the built checkout.

```js
import { compare, rogersSatchell } from 'multi-exchange-rogers-satchell-volatility-cli';

const value = rogersSatchell([
  { start: 0, open: 98, high: 101, low: 96, close: 100 },
  { start: 3600000, open: 100, high: 103, low: 99, close: 102 },
], { period: 2, interval: '1h', now: 7200000 });
console.log(value); // 0.029412295787209754

const report = await compare({ asset: 'BTC', venues: ['coinbase', 'kraken'] });
console.log(report);
```

`rogersSatchell` takes numeric OHLC and Unix milliseconds for both `start` and `now`. Supply finalized candles and set `now` for historical data. It throws for invalid windows. `compare` takes the same asset, interval, period and venue choices as the CLI. Its report contains `asset`, `interval`, `period`, `start`, `end` and an ordered `results` array. Each entry has `venue`, `symbol` and either `volatility` or `error`.

## Markets and SDKs

This project uses the Siebly SDKs because they are easy to use. Typed REST clients expose venue-specific candle parameters, build the requests and handle signing for methods that require it. This tool uses public methods only and leaves SDK broker and referral settings intact.

The venues differ in quote currency and instrument. Hyperliquid uses the native perpetual contract. The other nine use spot pairs. The comparison applies no currency conversion.

| Venue ID | Market | npm | GitHub |
| --- | --- | --- | --- |
| gateio | USDT spot | [gateio-api](https://www.npmjs.com/package/gateio-api) | [source](https://github.com/sieblyio/gateio-api) |
| kucoin | USDT spot | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [source](https://github.com/sieblyio/kucoin-api) |
| coinbase | USD spot | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [source](https://github.com/sieblyio/coinbase-api) |
| hyperliquid | USD perpetual | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [source](https://github.com/sieblyio/hyperliquid-api) |
| kraken | USD spot | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [source](https://github.com/sieblyio/kraken-api) |
| htx | USDT spot | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [source](https://github.com/sieblyio/htx-api) |
| binance | USDT spot | [binance](https://www.npmjs.com/package/binance) | [source](https://github.com/sieblyio/binance) |
| bybit | USDT spot | [bybit-api](https://www.npmjs.com/package/bybit-api) | [source](https://github.com/sieblyio/bybit-api) |
| okx | USDT spot | [okx-api](https://www.npmjs.com/package/okx-api) | [source](https://github.com/sieblyio/okx-api) |
| bitget | USDT spot | [bitget-api](https://www.npmjs.com/package/bitget-api) | [source](https://github.com/sieblyio/bitget-api) |

## Checks

```sh
npm run typecheck
npm run build
npm run lint
npm test
npm run verify:package
```

Offline tests block network connections and mock HTTP below the real SDKs. Package verification requires npm and tar. It packs the release, scans its files for private paths and likely secrets, installs the tarball into a fresh consumer directory, checks dependencies and runs CLI and ESM smoke tests.

The live check skips by default. The following opt-in command contacts the ten public production venues, prints PASS or FAIL for each and exits nonzero on any failure. Network restrictions and delayed market data can affect results.

```sh
RUN_LIVE_TESTS=1 npm run test:live
```

[MIT license](LICENSE)
