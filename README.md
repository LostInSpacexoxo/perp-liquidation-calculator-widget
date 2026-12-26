# perp-liquidation-calculator-widget · 0.1.0

Install from GitHub in a Node 20+ project and start the local demo.

```sh
npm install github:LostInSpacexoxo/perp-liquidation-calculator-widget
npx perp-liq-widget serve --port 3000
```

Open [the demo](http://127.0.0.1:3000/) for public market snapshots or [the offline demo](http://127.0.0.1:3000/?offline=1) for sample data. The calculator estimates liquidation, margin and PnL for a single linear perpetual. It never needs a wallet or API credentials.

From a source checkout, run `npm install` and `node dist/cli.js --help`. The Git install and checkout use `prepare` to build the package. For a local npm tarball, run `npm pack` in the checkout, then `npm install ./perp-liquidation-calculator-widget-0.1.0.tgz` in the consuming project with the tarball there.

## Embed

Copy `public/widget.js` from the package to your site. The classic script registers a Shadow DOM element with its own styles, calculation code and sample data. It has no browser dependencies, telemetry or network activity by default.

```html
<script defer src="./widget.js"></script>
<perp-liquidation-calculator theme="dark"></perp-liquidation-calculator>
```

Use `theme="light"` for a light background. To load prices, set `endpoint="/api/snapshot"` when serving the component from the same origin as the snapshot server. The widget requests one market on load, selection changes and manual refresh. **Use mark** restores automatic entry pricing. **Restore** switches a manual maintenance percentage back to the tier schedule. Click the size unit to switch between dollar notional and asset units.

For an iframe, copy both files in `public/` together, or point the iframe at the local demo.

```html
<iframe title="Perp liquidation calculator" src="./index.html?theme=light&offline=1"
        width="100%" height="840" style="border:0"></iframe>
```

The layout stacks below 700 px. Allow scrolling on narrow screens. Opening `public/index.html` directly works offline. On localhost and 127.0.0.1 the demo tries the local API unless `offline=1` is set. A failed read displays **Offline · sample data**. The live badge describes the mark snapshot only. The footer identifies illustrative, SDK or manual margin data.

## CLI

```sh
npx perp-liq-widget exchanges
npx perp-liq-widget snapshot --symbol BTC
npx perp-liq-widget snapshot --exchange gateio,kraken,bybit --symbol ETH
npx perp-liq-widget calc --entry 150 --size 20 --leverage 5 --side short --mode cross --extra-margin 200 --mark 148 --target 140
npx perp-liq-widget calc --entry 60000 --notional 12000 --leverage 10 --mmr 0.005 --fee-bps 5 --target 63000 --json
```

The last command prints the following result.

```json
{
  "notional": 12000,
  "size": 0.2,
  "initialMargin": 1200,
  "maintenanceMargin": 60,
  "bankruptcyPrice": 54000,
  "liquidationPrice": 54298.64253393664,
  "distanceUsd": 5701.35746606336,
  "distancePct": 9.502262443438934,
  "targetPnl": 587.7
}
```

`calc` works offline and prints a table unless given `--json`. Supply either `--size` in base units or `--notional` at entry. Defaults are long, isolated, mark equal to entry, zero extra margin, zero fees and 0.5% maintenance. **The CLI and ESM use decimal maintenance rates** (`0.005`), while the widget displays percentages (`0.5`). Fees are in basis points per fill. The widget starts at 5 bps.

## ESM and HTTP

```js
import { calculate, snapshot } from 'perp-liquidation-calculator-widget'

const { quotes, errors } = await snapshot({ exchanges: ['hyperliquid'], symbol: 'SOL' })
if (!quotes.length) throw new Error(errors[0].error)
const { markPrice, tiers, tierSource } = quotes[0]
console.log(tierSource, calculate({
  entry: markPrice, size: 10, leverage: 5, tiers, feeBps: 5,
  side: 'short', mode: 'cross', extraMargin: 100, target: markPrice * 0.95
}))
```

`serve` binds to 127.0.0.1. `GET /api/snapshot?exchange=okx,bitget&symbol=ETH` returns the same JSON as the CLI. Omit the exchange filter to select all ten. The default symbol is BTC. Supported symbols are BTC, ETH and SOL. `exchanges --json` prints each venue's contract identifiers.

A snapshot contains an ISO retrieval `timestamp`, `symbol`, `quotes` and per-exchange `errors`. A missing mark yields an error for that venue. If all marks fail the server returns 502 and the CLI exits nonzero. A quote includes the venue, instrument, mark, funding rate, maximum leverage, tiers and `tierSource`. Funding rates are fractions on venue-specific intervals and can be null. The top-level live `maxLeverage` is null when unavailable. The library also exports `sample(exchange, symbol)`, `tierAt`, `markets`, `exchanges`, `symbols` and `createWidgetServer`.

## SDKs and data coverage

The Node layer uses the Siebly SDKs for typed public market methods, venue-specific request formats and response handling. All SDK broker, referral and channel defaults remain intact. Only public reads are used. No private signatures, account calls or order submissions are needed.

| Venue | npm | GitHub | Public inputs used |
| --- | --- | --- | --- |
| Gate.io | [gateio-api](https://www.npmjs.com/package/gateio-api) | [sieblyio/gateio-api](https://github.com/sieblyio/gateio-api) | Futures contract and risk tiers |
| KuCoin | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [sieblyio/kucoin-api](https://github.com/sieblyio/kucoin-api) | Futures contract, base maintenance and leverage |
| Coinbase | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [sieblyio/coinbase-api](https://github.com/sieblyio/coinbase-api) | [Global Derivatives](https://docs.cdp.coinbase.com/coinbase-app/advanced-trade-apis/guides/derivatives/technical) ticker and instrument leverage |
| Hyperliquid | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [sieblyio/hyperliquid-api](https://github.com/sieblyio/hyperliquid-api) | Perpetual asset contexts and margin tables |
| Kraken | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [sieblyio/kraken-api](https://github.com/sieblyio/kraken-api) | Derivatives ticker, relative funding and [instrument margin levels](https://docs.kraken.com/api-reference/instrument-details/get-instruments) |
| HTX | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [sieblyio/htx-api](https://github.com/sieblyio/htx-api) | Latest one-minute mark candle close, funding and isolated leverage options |
| Binance | [binance](https://www.npmjs.com/package/binance) | [sieblyio/binance](https://github.com/sieblyio/binance) | USD-M premium index and last funding |
| Bybit | [bybit-api](https://www.npmjs.com/package/bybit-api) | [sieblyio/bybit-api](https://github.com/sieblyio/bybit-api) | Linear tickers and risk limits |
| OKX | [okx-api](https://www.npmjs.com/package/okx-api) | [sieblyio/okx-api](https://github.com/sieblyio/okx-api) | Swap mark, funding, contract value and isolated position tiers |
| Bitget | [bitget-api](https://www.npmjs.com/package/bitget-api) | [sieblyio/bitget-api](https://github.com/sieblyio/bitget-api) | USDT futures ticker and position tiers |

`tierSource: "illustrative"` flags bundled estimates. This includes Binance (the SDK leverage-bracket call requires authentication), Coinbase and HTX (leverage alone does not determine maintenance), and failed or unusable tier reads. An SDK schedule can contain just the base tier. The last available rate extends above the highest known floor. OKX contract thresholds are converted at snapshot mark. These estimates do not establish maximum permitted order sizes.

**Hyperliquid disclosure** — `@siebly/hyperliquid-api` documents the referral code `SIEBLY` and a 0.1% builder-fee approval limit for trading. This calculator only reads metadata and market contexts. It never requests approval or places trades.

## How the estimate works

For base size `q`, entry `E`, direction `s` (+1 long, −1 short), leverage `L` and fee fraction `f = feeBps / 10000`:

- Initial margin is `q × E / L`. Collateral adds extra wallet margin only in cross mode.
- Equity at price `P` is `collateral + s × q × (P − E)`. Bankruptcy solves for zero equity.
- Liquidation solves `equity(P) = maintenance(q × P) + f × q × P`. The fee reserve covers closing. Entry costs are assumed already paid.
- Each tier's `mmr` applies to the slice above its inclusive `floor` up to the next floor. This follows the continuous [margin tier model](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/margin-tiers). Hyperliquid rates use half the reciprocal of the tier's maximum leverage. A manual rate replaces the whole schedule.
- Maintenance is displayed at mark. Distance is `s × (mark − liquidation)` per base unit and as a percentage of mark. Negative distance means the threshold has been crossed. Zero price denotes no positive threshold.
- Target PnL subtracts taker fees at entry and target. It assumes the position survives to target.

Treat USD and stablecoin quotes at par. Funding accrual, collateral haircuts, other positions, mark changes, liquidation fees, execution slippage and exchange-specific rules can materially change the outcome. Review the venue's own risk figures before trading.

## Development

```sh
npm ci
npm run typecheck
npm run lint
npm run build
npm test
npm run verify:package
```

The offline suite uses local fixtures and real SDK clients on loopback. It checks attribution headers emitted by public methods. Signed-only attribution is outside the public request path. Package verification installs the tarball in a temporary project and checks its contents, executable and imports.

`npm run test:live` deliberately fails without opt-in. `RUN_LIVE_TESTS=1 npm run test:live` contacts all ten public services, requires a valid BTC mark from each and calculates liquidation for each result. Availability depends on network access, region and venue status.

[MIT license](LICENSE)
