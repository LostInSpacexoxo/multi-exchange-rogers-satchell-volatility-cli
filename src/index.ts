import { candleWindow, rogersSatchell, type Interval } from './indicator.js';
import { fetchCandles, markets, venues, type Asset, type Venue } from './venues.js';

export {
  rogersSatchell,
  intervals,
  type Candle,
  type Interval,
  type WindowOptions,
} from './indicator.js';
export { venues, type Asset, type Venue } from './venues.js';

export interface CompareOptions {
  asset?: Asset;
  venues?: readonly Venue[];
  period?: number;
  interval?: Interval;
}

export type Result = { venue: Venue; symbol: string } & (
  { volatility: number } | { error: string }
);

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'status' in error) return 'HTTP ' + error.status;
  return 'Public candle request failed';
}

/** Snapshot all markets at one clock reading. Each venue can fail separately. */
export async function compare({
  asset = 'BTC',
  venues: selected = venues,
  period,
  interval,
}: CompareOptions = {}) {
  if (asset !== 'BTC' && asset !== 'ETH') throw new Error('asset must be BTC or ETH');
  if (
    !selected.length ||
    selected.some((v) => !venues.includes(v)) ||
    new Set(selected).size !== selected.length
  ) {
    throw new Error('Choose unique venues from ' + venues.join(','));
  }
  const now = Date.now();
  const window = candleWindow({ period, interval, now });
  const symbols = markets(asset);
  const results = await Promise.all(
    selected.map(async (venue): Promise<Result> => {
      const symbol = symbols[venue];
      try {
        const rows = await fetchCandles(venue, symbol, window);
        return { venue, symbol, volatility: rogersSatchell(rows, { period, interval, now }) };
      } catch (error) {
        return { venue, symbol, error: describeError(error) };
      }
    }),
  );
  return {
    asset,
    interval: window.interval,
    period: window.period,
    start: window.start,
    end: window.end,
    results,
  };
}
