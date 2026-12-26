import { createServer } from 'node:http'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import test from 'node:test'
import { readMarket } from '../dist/adapters.js'
import { exchanges, markets, symbols } from '../dist/markets.js'

const markPrice = '62100.25',
  fundingRate = '-0.00023'
const pair = { markPrice, fundingRate }
const risk = { maintenanceMargin: 0.005, maxLeverage: 50 }
const okx = (data) => ({ code: '0', msg: '', data: [data] })
const fixtures = {
  gateio: {
    '/futures/usdt/contracts/BTC_USDT': { mark_price: markPrice, funding_rate: fundingRate },
    '/futures/usdt/risk_limit_tiers': [
      { maintenance_rate: '.005', leverage_max: '50', risk_limit: '100000' },
      { maintenance_rate: '.01', leverage_max: '20' },
    ],
  },
  kucoin: {
    '/api/v1/contracts/XBTUSDTM': {
      code: '200000',
      data: { markPrice, fundingFeeRate: fundingRate, maintainMargin: 0.005, maxLeverage: 50 },
    },
  },
  coinbase: {
    '/api/v2/public/ticker': {
      jsonrpc: '2.0',
      result: { mark_price: markPrice, current_funding: fundingRate },
    },
    '/api/v2/public/get_instrument': { jsonrpc: '2.0', result: { max_leverage: 50 } },
  },
  hyperliquid: {
    '/info': [
      {
        universe: [{ name: 'ETH' }, { name: 'BTC', maxLeverage: 50, marginTableId: 7 }],
        marginTables: [
          [
            7,
            {
              marginTiers: [
                { lowerBound: '0', maxLeverage: 50 },
                { lowerBound: '5000', maxLeverage: 20 },
              ],
            },
          ],
        ],
      },
      [{}, { markPx: markPrice, funding: fundingRate }],
    ],
  },
  kraken: {
    '/derivatives/api/v3/tickers/PF_XBTUSD': {
      result: 'success',
      ticker: { markPrice, relativeFundingRate: fundingRate },
    },
    '/derivatives/api/v3/instruments': {
      result: 'success',
      instruments: [
        { symbol: 'PF_XBTUSD', marginLevels: [{ initialMargin: 0.02, maintenanceMargin: 0.005 }] },
      ],
    },
  },
  htx: {
    '/index/market/history/linear_swap_mark_price_kline': {
      status: 'ok',
      data: [{ close: markPrice }],
    },
    '/linear-swap-api/v1/swap_funding_rate': { status: 'ok', data: { funding_rate: fundingRate } },
    '/linear-swap-api/v1/swap_adjustfactor': {
      status: 'ok',
      data: [{ list: [{ lever_rate: 50 }] }],
    },
  },
  binance: { '/fapi/v1/premiumIndex': { markPrice, lastFundingRate: fundingRate } },
  bybit: {
    '/v5/market/tickers': { retCode: 0, result: { list: [pair] } },
    '/v5/market/risk-limit': { retCode: 0, result: { list: [risk] } },
  },
  okx: {
    '/api/v5/public/mark-price': okx({ markPx: markPrice }),
    '/api/v5/public/funding-rate': okx({ fundingRate }),
    '/api/v5/public/position-tiers': okx({ mmr: '.005', maxLever: '50' }),
    '/api/v5/public/instruments': okx({ ctVal: '.01' }),
  },
  bitget: {
    '/api/v2/mix/market/ticker': { code: '00000', data: [pair] },
    '/api/v2/mix/market/query-position-lever': {
      code: '00000',
      data: [{ startUnit: '0', keepMarginRate: '.005', leverage: '50' }],
    },
  },
}

// Only public requests. Partner signatures emitted exclusively on private calls
// must never be requested to exercise an attribution code path.
const attribution = {
  gateio: ['x-gate-channel-id', 'gateapinode'],
  bybit: ['x-referer', 'bybitapinode'],
  bitget: ['x-channel-api-code', 'hbnni'],
  coinbase: ['user-agent', /^cbnode\//],
  kraken: ['useragent', '@siebly/kraken-api'],
  htx: ['user-agent', '@siebly/htx-api'],
  hyperliquid: ['user-agent', '@siebly/hyperliquid-api'],
}
assert.equal(exchanges.length, 10)
for (const exchange of exchanges) {
  test(`${exchange}: SDK public endpoints, attribution and normalized quote`, async (t) => {
    const requests = []
    const server = createServer(async (req, res) => {
      let body = ''
      for await (const chunk of req) body += chunk
      const path =
        req.url.split('?')[0] + (exchange === 'coinbase' ? `/${JSON.parse(body).method}` : '')
      requests.push({ path, body, url: req.url, headers: req.headers, method: req.method })
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify(fixtures[exchange][path] ?? {}))
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => server.close())
    const data = await readMarket(exchange, 'BTC', server.address().port)
    assert.deepEqual(requests.map((r) => r.path).sort(), Object.keys(fixtures[exchange]).sort())
    for (const { headers, body, method, url } of requests) {
      const attr = attribution[exchange]
      if (attr) {
        if (attr[1] instanceof RegExp) assert.match(headers[attr[0]], attr[1])
        else assert.equal(headers[attr[0]], attr[1])
      }
      assert.doesNotMatch(
        Object.keys(headers).join(' '),
        /authorization|api-?key|signature|api-sign/i,
      )
      assert.equal(method, ['coinbase', 'hyperliquid'].includes(exchange) ? 'POST' : 'GET')
      if (exchange === 'hyperliquid')
        assert.deepEqual(JSON.parse(body), { type: 'metaAndAssetCtxs' })
      if (exchange === 'coinbase')
        assert.equal(JSON.parse(body).params.instrument_name, data.instrument)
      if (['bybit', 'binance', 'bitget'].includes(exchange))
        assert.ok(url.includes('symbol=BTCUSDT'))
      if (exchange === 'htx') assert.ok(url.includes('contract_code=BTC-USDT'))
    }
    assert.equal(data.markPrice, Number(markPrice))
    assert.equal(data.fundingRate, Number(fundingRate))
    assert.equal(data.maxLeverage, exchange === 'binance' ? null : 50)
    assert.equal(
      data.tierSource,
      ['binance', 'htx', 'coinbase'].includes(exchange) ? 'illustrative' : 'sdk',
    )
    if (data.tierSource === 'sdk')
      assert.equal(data.tiers[0].mmr, exchange === 'hyperliquid' ? 0.01 : 0.005)
    if (exchange === 'gateio') assert.equal(data.tiers[1].floor, 100000)
    if (exchange === 'hyperliquid') assert.equal(data.tiers[1].mmr, 0.025)
    for (const symbol of symbols) assert.ok(markets[exchange][symbol])
  })
}
