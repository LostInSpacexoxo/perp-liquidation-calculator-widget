import { RestClient as Gate } from 'gateio-api'
import { FuturesClient as KuCoin } from 'kucoin-api'
import { CBAdvancedTradeGlobalClient as Coinbase } from 'coinbase-api'
import { RestClient as Hyperliquid } from '@siebly/hyperliquid-api'
import { DerivativesClient as Kraken } from '@siebly/kraken-api'
import { FuturesClient as HTX } from '@siebly/htx-api'
import { USDMClient as Binance } from 'binance'
import { RestClientV5 as Bybit } from 'bybit-api'
import { RestClient as OKX } from 'okx-api'
import { RestClientV2 as Bitget } from 'bitget-api'
import { type Exchange, type SymbolName, type Quote, markets, sample } from './markets.js'
import type { Tier } from './math.js'

function numeric(value: unknown) {
  if (typeof value === 'number' || (typeof value === 'string' && value.trim())) {
    const n = Number(value)
    if (Number.isFinite(n)) return n
  }
  return null
}

function tier(floor: unknown, rate: unknown, leverage: unknown): Tier {
  return {
    floor: numeric(floor) ?? NaN,
    mmr: numeric(rate) ?? NaN,
    maxLeverage: numeric(leverage) ?? NaN,
  }
}

function valid(tiers: Tier[]) {
  return (
    tiers[0]?.floor === 0 &&
    tiers.every(
      ({ floor, mmr, maxLeverage }, i) =>
        Number.isFinite(floor) &&
        mmr > 0 &&
        mmr < 1 &&
        maxLeverage >= 1 &&
        (!i || (floor > tiers[i - 1].floor && mmr >= tiers[i - 1].mmr)),
    )
  )
}

// Test-only transport destination. No request parameters, credentials or headers are injected.
export async function readMarket(
  exchange: Exchange,
  symbol: SymbolName,
  loopbackPort?: number,
): Promise<Quote> {
  const options = loopbackPort === undefined ? {} : { baseUrl: `http://127.0.0.1:${loopbackPort}` }
  const network = { timeout: 8000 }
  const instrument = markets[exchange][symbol]
  function quote(mark: unknown, funding: unknown, tiers: Tier[] = [], max?: unknown): Quote {
    const markPrice = numeric(mark)
    if (!markPrice || markPrice < 0) throw new Error('Missing mark price')
    const live = valid(tiers)
    const limit = numeric(max)
    return {
      exchange,
      symbol,
      instrument,
      markPrice,
      fundingRate: numeric(funding),
      tiers: live ? tiers : sample(exchange, symbol).tiers,
      tierSource: live ? 'sdk' : 'illustrative',
      maxLeverage: live ? tiers[0].maxLeverage : limit && limit >= 1 ? limit : null,
    }
  }
  switch (exchange) {
    case 'gateio': {
      const api = new Gate(options, network)
      const params = { settle: 'usdt', contract: instrument } as const
      const [contract, levels] = await Promise.all([
        api.getFuturesContract(params),
        api.getRiskLimitTiers(params).catch(() => []),
      ])
      const tiers = levels.map((level, i) =>
        tier(i ? levels[i - 1].risk_limit : 0, level.maintenance_rate, level.leverage_max),
      )
      return quote(
        contract.mark_price,
        contract.funding_rate,
        valid(tiers) ? tiers : [tier(0, contract.maintenance_rate, contract.leverage_max)],
      )
    }
    case 'kucoin': {
      const { data } = await new KuCoin(options, network).getSymbol({ symbol: instrument })
      return quote(data.markPrice, data.fundingFeeRate, [
        tier(0, data.maintainMargin, data.maxLeverage),
      ])
    }
    case 'coinbase': {
      const api = new Coinbase(options, network)
      const params = { instrument_name: instrument }
      const [ticker, info] = await Promise.all([
        api.getTicker(params),
        api.getInstrument(params).catch(() => null),
      ])
      return quote(
        ticker.mark_price,
        ticker.current_funding ?? ticker.funding_8h,
        [],
        info?.max_leverage,
      )
    }
    case 'hyperliquid': {
      const [meta, contexts] = await new Hyperliquid(options, network).getPerpAssetContexts()
      const i = meta.universe.findIndex((asset) => asset.name === instrument && !asset.isDelisted)
      const asset = meta.universe[i]
      const table = meta.marginTables?.find(([id]) => id === asset.marginTableId)?.[1]
      const levels = table?.marginTiers ?? [{ lowerBound: '0', maxLeverage: asset.maxLeverage }]
      return quote(
        contexts[i].markPx,
        contexts[i].funding,
        levels.map((t) => tier(t.lowerBound, 0.5 / t.maxLeverage, t.maxLeverage)),
      )
    }
    case 'kraken': {
      const api = new Kraken(options, network)
      const [{ ticker }, info] = await Promise.all([
        api.getTicker({ symbol: instrument }),
        api.getInstruments().catch(() => null),
      ])
      const levels = info?.instruments.find((t) => t.symbol === instrument)?.marginLevels ?? []
      const tiers = levels.map((t, i) =>
        tier(i ? t.numNonContractUnits : 0, t.maintenanceMargin, 1 / t.initialMargin),
      )
      return quote(
        ticker.markPrice,
        ticker.relativeFundingRate,
        valid(tiers) ? tiers : tiers.slice(0, 1),
      )
    }
    case 'htx': {
      const api = new HTX(options, network)
      const params = { contract_code: instrument }
      const [marks, funding, adjust] = await Promise.all([
        api.getLinearSwapMarkKlines({ ...params, period: '1min', size: 1 }),
        api.getLinearSwapFundingRate(params).catch(() => null),
        api.getLinearSwapIsolatedAdjustFactor(params).catch(() => null),
      ])
      const levels = adjust?.data?.[0]?.list ?? []
      return quote(
        marks.data[0].close,
        funding?.data?.funding_rate,
        [],
        Math.max(...levels.map((t) => t.lever_rate)),
      )
    }
    case 'binance': {
      // The USD-M leverage bracket method is private.
      const data = await new Binance(options, network).getMarkPrice({ symbol: instrument })
      return quote(data.markPrice, data.lastFundingRate)
    }
    case 'bybit': {
      const api = new Bybit(options, network)
      const params = { category: 'linear', symbol: instrument } as const
      const [ticker, risk] = await Promise.all([
        api.getTickers(params),
        api.getRiskLimit(params).catch(() => null),
      ])
      const data = ticker.result.list[0]
      const levels = risk?.result?.list ?? []
      return quote(
        data.markPrice,
        data.fundingRate,
        levels.map((t, i) =>
          tier(i ? levels[i - 1].riskLimitValue : 0, t.maintenanceMargin, t.maxLeverage),
        ),
      )
    }
    case 'okx': {
      const api = new OKX(options, network)
      const params = { instType: 'SWAP', instId: instrument } as const
      const [marks, rates, levels, info] = await Promise.all([
        api.getMarkPrice(params),
        api.getFundingRate({ instId: instrument }).catch(() => []),
        api
          .getPositionTiers({ instType: 'SWAP', tdMode: 'isolated', instFamily: `${symbol}-USDT` })
          .catch(() => []),
        api.getInstruments(params).catch(() => []),
      ])
      const mark = marks[0].markPx
      // Convert contract counts to an approximate quote schedule at this mark.
      const unit = Number(info[0]?.ctVal) * Number(mark)
      return quote(
        mark,
        rates[0]?.fundingRate,
        levels.map((t, i) => tier(i ? Number(t.minSz) * unit : 0, t.mmr, t.maxLever)),
        info[0]?.lever,
      )
    }
    case 'bitget': {
      const api = new Bitget(options, network)
      const params = { symbol: instrument, productType: 'USDT-FUTURES' } as const
      const [ticker, risk] = await Promise.all([
        api.getFuturesTicker(params),
        api.getFuturesPositionTier(params).catch(() => null),
      ])
      const data = ticker.data[0]
      return quote(
        data.markPrice,
        data.fundingRate,
        risk?.data?.map((t) => tier(t.startUnit, t.keepMarginRate, t.leverage)),
      )
    }
  }
}
