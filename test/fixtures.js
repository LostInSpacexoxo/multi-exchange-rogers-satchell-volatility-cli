import nock from 'nock';

// A fixed clock and real SDK transports, also usable via node --import for a CLI demo.
nock.disableNetConnect();
const end = Date.parse('2026-01-02T00:00:00Z');
Date.now = () => end + 10000;
const hour = 3600000;
const start = end - 3 * hour;
const times = [end, end - hour, end - 2 * hour, start];
const values = [
  ['100', '999', '1', '120'], // still forming
  ['100', '103', '99', '102'],
  ['98', '101', '96', '100'],
  ['90', '120', '80', '98'], // padding
];
const rows = times.map((t, i) => [String(t), ...values[i]]);
const get = (host, path, query, body) =>
  nock('https://' + host)
    .get(path)
    .query(query)
    .reply(200, body);

get(
  'api.gateio.ws',
  '/api/v4/spot/candlesticks',
  { currency_pair: 'BTC_USDT', interval: '1h', limit: 4 },
  rows.map(([t, o, h, l, c]) => [String(t / 1000), '0', c, h, l, o, '0', String(+t !== end)]),
);
get(
  'api.kucoin.com',
  '/api/v1/market/candles',
  { symbol: 'BTC-USDT', type: '1hour', startAt: start / 1000, endAt: end / 1000 },
  { code: '200000', data: rows.map(([t, o, h, l, c]) => [String(t / 1000), o, c, h, l, '0', '0']) },
);
get(
  'api.coinbase.com',
  '/api/v3/brokerage/market/products/BTC-USD/candles',
  { granularity: 'ONE_HOUR', start: start / 1000, end: end / 1000, limit: 4 },
  {
    candles: rows.map(([t, open, high, low, close]) => ({
      start: String(t / 1000),
      low,
      high,
      open,
      close,
      volume: '0',
    })),
  },
);

const hyper = nock('https://api.hyperliquid.xyz');
hyper
  .post('/info', { type: 'allPerpMetas' })
  .reply(200, [{ universe: [{ name: 'BTC', szDecimals: 5 }] }]);
hyper.post('/info', { type: 'spotMeta' }).reply(200, { tokens: [], universe: [] });
hyper.post('/info', { type: 'perpDexs' }).reply(200, [null]);
hyper
  .post('/info', {
    type: 'candleSnapshot',
    req: { coin: 'BTC', interval: '1h', startTime: start, endTime: end },
  })
  .reply(
    200,
    rows.map(([t, o, h, l, c]) => ({
      t: +t,
      T: +t + hour - 1,
      s: 'BTC',
      i: '1h',
      o,
      h,
      l,
      c,
      v: '0',
      n: 1,
    })),
  );

get(
  'api.kraken.com',
  '/0/public/OHLC',
  { pair: 'XBTUSD', interval: 60, since: start / 1000 },
  {
    error: [],
    result: {
      last: end / 1000,
      XXBTZUSD: rows.map(([t, o, h, l, c]) => [t / 1000, o, h, l, c, '0', '0', 1]).reverse(),
    },
  },
);
get(
  'api-aws.huobi.pro',
  '/market/history/kline',
  { symbol: 'btcusdt', period: '60min', size: 4 },
  {
    status: 'ok',
    data: rows.map(([t, o, h, l, c]) => ({ id: t / 1000, open: +o, high: +h, low: +l, close: +c })),
  },
);
get(
  'api.binance.com',
  '/api/v3/klines',
  { symbol: 'BTCUSDT', interval: '1h', limit: 4 },
  rows
    .map(([t, ...prices]) => [+t, ...prices, '0', +t + hour - 1, '0', 1, '0', '0', '0'])
    .reverse(),
);
get(
  'api.bybit.com',
  '/v5/market/kline',
  { category: 'spot', symbol: 'BTCUSDT', interval: '60', limit: 4 },
  { retCode: 0, retMsg: 'OK', result: { list: rows.map((row) => [...row, '0', '0']) } },
);
get(
  'www.okx.com',
  '/api/v5/market/candles',
  { instId: 'BTC-USDT', bar: '1H', limit: 4 },
  {
    code: '0',
    msg: '',
    data: rows.map((row) => [...row, '0', '0', '0', +row[0] === end ? '0' : '1']),
  },
);
get(
  'api.bitget.com',
  '/api/v3/market/candles',
  { category: 'SPOT', symbol: 'BTCUSDT', interval: '1H', limit: 4 },
  { code: '00000', msg: 'success', data: rows.map((row) => [...row, '0', '0']) },
);
