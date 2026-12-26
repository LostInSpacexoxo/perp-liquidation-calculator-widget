import type { Tier } from './math.js'

export const symbols = ['BTC', 'ETH', 'SOL'] as const
export type SymbolName = (typeof symbols)[number]
export const markets = {
  gateio: { name: 'Gate.io', BTC: 'BTC_USDT', ETH: 'ETH_USDT', SOL: 'SOL_USDT' },
  kucoin: { name: 'KuCoin', BTC: 'XBTUSDTM', ETH: 'ETHUSDTM', SOL: 'SOLUSDTM' },
  coinbase: {
    name: 'Coinbase',
    BTC: 'BTC_USDC-PERPETUAL',
    ETH: 'ETH_USDC-PERPETUAL',
    SOL: 'SOL_USDC-PERPETUAL',
  },
  hyperliquid: { name: 'Hyperliquid', BTC: 'BTC', ETH: 'ETH', SOL: 'SOL' },
  kraken: { name: 'Kraken', BTC: 'PF_XBTUSD', ETH: 'PF_ETHUSD', SOL: 'PF_SOLUSD' },
  htx: { name: 'HTX', BTC: 'BTC-USDT', ETH: 'ETH-USDT', SOL: 'SOL-USDT' },
  binance: { name: 'Binance', BTC: 'BTCUSDT', ETH: 'ETHUSDT', SOL: 'SOLUSDT' },
  bybit: { name: 'Bybit', BTC: 'BTCUSDT', ETH: 'ETHUSDT', SOL: 'SOLUSDT' },
  okx: { name: 'OKX', BTC: 'BTC-USDT-SWAP', ETH: 'ETH-USDT-SWAP', SOL: 'SOL-USDT-SWAP' },
  bitget: { name: 'Bitget', BTC: 'BTCUSDT', ETH: 'ETHUSDT', SOL: 'SOLUSDT' },
}
export type Exchange = keyof typeof markets
export const exchanges = Object.keys(markets) as Exchange[]

export interface Quote {
  exchange: Exchange
  symbol: SymbolName
  instrument: string
  markPrice: number
  fundingRate: number | null
  tiers: Tier[]
  tierSource: 'sdk' | 'illustrative'
  maxLeverage: number | null
}

// Sample rates and breakpoints for offline scenarios only.
export function sample(exchange: Exchange, symbol: SymbolName): Quote {
  const [basisPoints, maxLeverage] = {
    gateio: [50, 100],
    kucoin: [50, 100],
    coinbase: [250, 20],
    hyperliquid: [125, 40],
    kraken: [100, 50],
    htx: [50, 100],
    binance: [40, 125],
    bybit: [50, 100],
    okx: [40, 100],
    bitget: [50, 100],
  }[exchange]
  const mmr = (basisPoints / 10000) * (symbol === 'SOL' ? 1.5 : 1)
  return {
    exchange,
    symbol,
    instrument: markets[exchange][symbol],
    markPrice: { BTC: 67432.8, ETH: 3521.46, SOL: 148.63 }[symbol],
    fundingRate: 0.0001,
    tierSource: 'illustrative',
    maxLeverage,
    tiers: [
      { floor: 0, mmr, maxLeverage },
      { floor: 50000, mmr: mmr * 1.5, maxLeverage: Math.floor(maxLeverage / 2) },
      { floor: 250000, mmr: mmr * 2.5, maxLeverage: Math.floor(maxLeverage / 4) },
    ],
  }
}
