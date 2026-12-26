#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { calculate, type Position } from './math.js'
import { markets } from './markets.js'
import { selection, snapshot } from './snapshot.js'
import { createWidgetServer } from './server.js'

const usage = `perp-liq-widget 0.1.0

  exchanges [--json]
  snapshot [--exchange all|binance,bybit] [--symbol BTC|ETH|SOL]
  calc --entry PRICE (--notional USD | --size UNITS) --leverage X
       [--side long|short] [--mode isolated|cross] [--extra-margin USD]
       [--mmr FRACTION] [--fee-bps BPS] [--mark PRICE] [--target PRICE] [--json]
  serve [--port 3000]

Defaults: long, isolated, mark = entry, MMR 0.005, fee and extra margin 0.`

function flags(args: string[], names: string[], json = false) {
  const options: Record<string, { type: 'string' | 'boolean' }> = {}
  for (const name of names) options[name] = { type: 'string' }
  if (json) options.json = { type: 'boolean' }
  const { values } = parseArgs({ args, options })
  return {
    json: values.json,
    string: (name: string) => values[name] as string | undefined,
    number: (name: string) => {
      const value = values[name] as string | undefined
      if (value === undefined) return undefined
      if (!value.trim() || !Number.isFinite(Number(value))) throw new Error(`Invalid --${name}`)
      return Number(value)
    },
  }
}

async function main([command, ...args]: string[]) {
  if (!command || ['-h', '--help', 'help'].includes(command) || args.includes('--help')) {
    console.log(usage)
    return
  }
  switch (command) {
    case 'exchanges': {
      const { json } = flags(args, [], true)
      if (json) console.log(JSON.stringify(markets, null, 2))
      else console.table(markets)
      break
    }
    case 'snapshot': {
      const { string } = flags(args, ['exchange', 'exchanges', 'symbol'])
      if (string('exchange') !== undefined && string('exchanges') !== undefined)
        throw new Error('Choose one exchange filter')
      const data = await snapshot(
        selection(string('exchange') ?? string('exchanges'), string('symbol')),
      )
      console.log(JSON.stringify(data, null, 2))
      if (!data.quotes.length) process.exitCode = 1
      break
    }
    case 'calc': {
      const { json, number, string } = flags(
        args,
        [
          'entry',
          'mark',
          'size',
          'notional',
          'leverage',
          'side',
          'mode',
          'extra-margin',
          'mmr',
          'fee-bps',
          'target',
        ],
        true,
      )
      const result = calculate({
        entry: number('entry') ?? NaN,
        notional: number('notional'),
        size: number('size'),
        leverage: number('leverage') ?? NaN,
        mark: number('mark'),
        target: number('target'),
        mmr: number('mmr'),
        feeBps: number('fee-bps'),
        extraMargin: number('extra-margin'),
        mode: string('mode') as Position['mode'],
        side: string('side') as Position['side'],
      })
      if (json) console.log(JSON.stringify(result, null, 2))
      else console.table(result)
      break
    }
    case 'serve': {
      const port = flags(args, ['port']).number('port') ?? 3000
      if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid port')
      const server = createWidgetServer()
      server.on('error', () => {
        console.error('Unable to listen on this port')
        process.exitCode = 1
      })
      server.listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`))
      break
    }
    default:
      throw new Error('Unknown command. Run perp-liq-widget --help')
  }
}

main(process.argv.slice(2)).catch((error) => {
  console.error(
    error.code?.startsWith('ERR_PARSE_ARGS')
      ? 'Invalid arguments. Run perp-liq-widget --help'
      : error.message,
  )
  process.exitCode = 1
})
