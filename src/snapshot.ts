import { readMarket } from './adapters.js'
import { exchanges, symbols, type Exchange, type SymbolName, type Quote } from './markets.js'

export interface Selection {
  exchanges?: Exchange[]
  symbol?: SymbolName
}
export interface Snapshot {
  timestamp: string
  symbol: SymbolName
  quotes: Quote[]
  errors: { exchange: Exchange; error: string }[]
}

export function selection(names?: string, asset = 'BTC'): Required<Selection> {
  const ids = names === undefined || names === 'all' ? exchanges : (names.split(',') as Exchange[])
  const symbol = asset.toUpperCase() as SymbolName
  if (!symbols.includes(symbol) || !ids.length || ids.some((id) => !exchanges.includes(id))) {
    throw new RangeError('Unsupported exchange or symbol')
  }
  return { exchanges: [...new Set(ids)], symbol }
}

export async function snapshot(options: Selection = {}): Promise<Snapshot> {
  const { exchanges: ids, symbol } = selection(options.exchanges?.join(','), options.symbol)
  const results = await Promise.allSettled(ids.map((id) => readMarket(id, symbol)))
  const quotes: Quote[] = []
  const errors: Snapshot['errors'] = []
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') quotes.push(result.value)
    else errors.push({ exchange: ids[i], error: 'Public mark unavailable' })
  })
  return { timestamp: new Date().toISOString(), symbol, quotes, errors }
}
