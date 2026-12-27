export const intervals = { '1m': 60_000, '5m': 300_000, '15m': 900_000, '1h': 3_600_000 } as const;
export type Interval = keyof typeof intervals;

export interface Candle {
  /** UTC opening timestamp in Unix milliseconds. */
  start: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface WindowOptions {
  period?: number;
  interval?: Interval;
  /** Observation time in Unix milliseconds. */
  now?: number;
}

export function candleWindow({ period = 20, interval = '1h', now = Date.now() }: WindowOptions) {
  if (!Number.isInteger(period) || period < 1 || period > 200) {
    throw new RangeError('period must be an integer from 1 to 200');
  }
  if (!Object.hasOwn(intervals, interval)) {
    throw new RangeError('interval must be 1m, 5m, 15m or 1h');
  }
  if (!Number.isSafeInteger(now) || !Number.isFinite(new Date(now).getTime())) {
    throw new RangeError('Invalid observation time');
  }
  const step = intervals[interval];
  const end = Math.floor(now / step) * step;
  return { interval, period, step, start: end - period * step, end };
}

function contribution({ open, high, low, close }: Candle) {
  if (
    ![open, high, low, close].every((p) => Number.isFinite(p) && p > 0) ||
    high < Math.max(open, close) ||
    low > Math.min(open, close)
  ) {
    throw new RangeError('Invalid OHLC prices');
  }
  return (
    Math.log(high / open) * Math.log(high / close) + Math.log(low / open) * Math.log(low / close)
  );
}

/** Per-candle volatility as a fraction, over the most recent full window. */
export function rogersSatchell(candles: readonly Candle[], options: WindowOptions = {}): number {
  const { start, end, step, period } = candleWindow(options);
  const buckets = new Map<number, Candle>();
  for (const row of candles) {
    if (row.start < start || row.start >= end) continue;
    if (!Number.isSafeInteger(row.start) || row.start % step !== 0) {
      throw new RangeError('Expected an aligned candle timestamp');
    }
    const prev = buckets.get(row.start);
    if (
      prev &&
      (prev.open !== row.open ||
        prev.close !== row.close ||
        prev.high !== row.high ||
        prev.low !== row.low)
    ) {
      throw new Error('Conflicting candles at ' + new Date(row.start).toISOString());
    }
    buckets.set(row.start, row);
  }

  let sum = 0;
  for (let time = start; time < end; time += step) {
    const candle = buckets.get(time);
    if (!candle) throw new Error('Missing candle at ' + new Date(time).toISOString());
    sum += contribution(candle);
  }
  return Math.sqrt(sum / period);
}
