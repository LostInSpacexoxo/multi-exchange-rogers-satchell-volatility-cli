import { RestClient as Gate } from 'gateio-api';
import { SpotClient as KuCoin } from 'kucoin-api';
import { CBAdvancedTradeClient as Coinbase } from 'coinbase-api';
import { RestClient as Hyperliquid } from '@siebly/hyperliquid-api';
import { SpotClient as Kraken } from '@siebly/kraken-api';
import { SpotClient as HTX } from '@siebly/htx-api';
import { MainClient as Binance } from 'binance';
import { RestClientV5 as Bybit } from 'bybit-api';
import { RestClient as OKX } from 'okx-api';
import { RestClientV3 as Bitget } from 'bitget-api';
import type { Candle, candleWindow } from './indicator.js';

export const venues = [
  'gateio',
  'kucoin',
  'coinbase',
  'hyperliquid',
  'kraken',
  'htx',
  'binance',
  'bybit',
  'okx',
  'bitget',
] as const;
export type Venue = (typeof venues)[number];
export type Asset = 'BTC' | 'ETH';

export function markets(asset: Asset): Record<Venue, string> {
  const pair = asset + 'USDT';
  return {
    gateio: asset + '_USDT',
    kucoin: asset + '-USDT',
    coinbase: asset + '-USD',
    hyperliquid: asset,
    kraken: asset === 'BTC' ? 'XBTUSD' : 'ETHUSD',
    htx: pair.toLowerCase(),
    binance: pair,
    bybit: pair,
    okx: asset + '-USDT',
    bitget: pair,
  };
}

const network = { timeout: 12_000 };
type Field = string | number;

function candle(start: number, open: Field, high: Field, low: Field, close: Field): Candle {
  return { start, open: Number(open), high: Number(high), low: Number(low), close: Number(close) };
}

function milliseconds([time, open, high, low, close]: readonly Field[]) {
  if (time == null || open == null || high == null || low == null || close == null) {
    throw new Error('Incomplete OHLC data');
  }
  return candle(Number(time), open, high, low, close);
}

export async function fetchCandles(
  venue: Venue,
  symbol: string,
  { interval, period, start, end, step }: ReturnType<typeof candleWindow>,
): Promise<Candle[]> {
  // Pad both sides for exclusive start times and a possible still-forming last row.
  const limit = period + 2;
  const from = (start - step) / 1000;
  const to = end / 1000;
  const minutes = ({ '1m': 1, '5m': 5, '15m': 15, '1h': 60 } as const)[interval];
  const bar = interval === '1h' ? '1H' : interval;
  switch (venue) {
    case 'gateio': {
      const rows = await new Gate({}, network).getSpotCandles({
        currency_pair: symbol,
        interval,
        limit,
      });
      return rows
        .filter((row) => String(row[7]) === 'true')
        .map(([t, , c, h, l, o]) => candle(Number(t) * 1000, o, h, l, c));
    }
    case 'kucoin': {
      const type = minutes === 60 ? '1hour' : (`${minutes}min` as const);
      const { data } = await new KuCoin({}, network).getKlines({
        symbol,
        type,
        startAt: from,
        endAt: to,
      });
      return data.map(([t, o, c, h, l]) => candle(Number(t) * 1000, o, h, l, c));
    }
    case 'coinbase': {
      const granularity = (
        {
          '1m': 'ONE_MINUTE',
          '5m': 'FIVE_MINUTE',
          '15m': 'FIFTEEN_MINUTE',
          '1h': 'ONE_HOUR',
        } as const
      )[interval];
      const { candles } = await new Coinbase({}, network).getPublicProductCandles({
        product_id: symbol,
        granularity,
        start: String(from),
        end: String(to),
        limit,
      });
      return candles.map((r) => candle(Number(r.start) * 1000, r.open, r.high, r.low, r.close));
    }
    case 'hyperliquid': {
      const rows = await new Hyperliquid({}, network).getCandles({
        coin: symbol,
        interval,
        startTime: start - step,
        endTime: end,
      });
      return rows.map((r) => candle(r.t, r.o, r.h, r.l, r.c));
    }
    case 'kraken': {
      const { result } = await new Kraken({}, network).getCandles({
        pair: symbol,
        interval: minutes,
        since: from,
      });
      // Kraken canonicalizes pair names and includes a numeric "last" cursor.
      const rows = Object.values(result).find((value) => typeof value !== 'number');
      if (!rows) throw new Error('No Kraken candles');
      return rows.map(([t, o, h, l, c]) => candle(t * 1000, o, h, l, c));
    }
    case 'htx': {
      const { data } = await new HTX({}, network).getKlines({
        symbol,
        period: minutes + 'min',
        size: limit,
      });
      return data.map((r) => candle(r.id * 1000, r.open, r.high, r.low, r.close));
    }
    case 'binance':
      return (await new Binance({}, network).getKlines({ symbol, interval, limit })).map(
        milliseconds,
      );
    case 'bybit': {
      const { result, retCode } = await new Bybit({}, network).getKline({
        category: 'spot',
        symbol,
        interval: String(minutes) as `${typeof minutes}`,
        limit,
      });
      if (retCode !== 0) throw new Error('Bybit error ' + retCode);
      return result.list.map(milliseconds);
    }
    case 'okx': {
      const rows = await new OKX({}, network).getCandles({
        instId: symbol,
        bar,
        limit: String(limit),
      });
      return rows.filter((row) => row[8] === '1').map(milliseconds);
    }
    case 'bitget': {
      const { data } = await new Bitget({}, network).getCandles({
        category: 'SPOT',
        symbol,
        interval: bar,
        limit: String(limit),
      });
      return data.map(milliseconds);
    }
  }
}
