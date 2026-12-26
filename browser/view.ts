import { markets, exchanges, symbols } from '../src/markets.js'
import css from './style.css'

export function icon(path: string, size = 16) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`
}
const down = icon('m6 9 6 6 6-6', 14)
const options = (id: string, label: string, items: string) => `
  <label>${label}<span class="field"><span id="${id}Icon" class="coin" aria-hidden="true"></span>
  <select id="${id}">${items}</select><span class="chevron">${down}</span></span></label>`
function field(id: string, label: string, unit: string, value = '', action = '') {
  return `<div><div class="row"><label for="${id}">${label}</label>${action}</div>
    <div class="field"><input type="number" step="any" min="0" inputmode="decimal" id="${id}" value="${value}"><span class="unit">${unit}</span></div></div>`
}
const mode = (id: string, a: string, b: string) => `
<div class="toggle" role="group" aria-label="${id}"><button id="${a.toLowerCase()}" aria-pressed="true">${a}</button><button id="${b.toLowerCase()}" aria-pressed="false">${b}</button></div>`
export const template = `<style>${css}</style>
<div class="card">
<header>
  <div class="inline"><div class="logo">${icon('M4 19V12M10 19V7M16 19V11M22 19V3', 21)}</div><h1>Perp liquidation calculator</h1></div>
  <div class="actions"><span id="status" class="source" role="status">Sample data</span>
    <button id="refresh" title="Refresh snapshot" aria-label="Refresh snapshot">${icon('M20 5v6h-6M4 19v-6h6M20 11a8 8 0 0 0-15-3M4 13a8 8 0 0 0 15 3')}</button>
    <button id="theme" title="Switch theme" aria-label="Switch theme"></button>
  </div>
</header>
<main>
<section class="setup">
  <div class="row"><h2>Position setup</h2><button id="reset">${icon('M3 5v6h6M3 11a9 9 0 1 1 3 8', 15)}Reset</button></div>
  <div class="grid">
    ${options('exchange', 'Exchange', exchanges.map((id) => `<option value="${id}">${markets[id].name}</option>`).join(''))}
    ${options('symbol', 'Asset', symbols.map((id) => `<option value="${id}">${id}</option>`).join(''))}
  </div>
  <div class="grid">
    <div><span class="label">Direction</span>
      <div class="toggle" role="group" aria-label="Direction">
        <button id="long" aria-pressed="true">${icon('M5 19 19 5M6 5h13v13')}Long</button>
        <button id="short" aria-pressed="false">${icon('M5 5 19 19M6 19h13V6')}Short</button>
      </div>
    </div>
    <div><span class="label">Margin mode</span>${mode('Margin mode', 'Isolated', 'Cross')}</div>
  </div>
  <div class="grid">
    ${field('entry', 'Entry price', 'USD', '', '<button class="mini" id="mark">Use mark</button>')}
    ${field('amount', 'Position size', `<button id="unit" title="Switch between notional and asset units" aria-label="Switch size unit"><span id="currency">USD</span>${icon('M4 8h16l-4-4M20 16H4l4 4', 14)}</button>`, '10000')}
  </div>
  <div id="wallet" hidden>${field('extra', 'Extra wallet margin', 'USD', '0')}</div>
  <div>
    <div class="row"><label for="leverage">Leverage</label><output id="leverageValue" for="leverage"></output></div>
    <input id="leverage" min="1" max="125" value="10" step="1" type="range">
    <div class="row" id="ticks"></div>
  </div>
  <div class="grid">
    ${field('mmr', 'Maintenance', '%', '', '<button class="mini" id="auto" title="Use automatic tier">Auto</button>')}
    ${field('fee', 'Taker fee', 'bps', '5')}
  </div>
</section>
<section class="results">
  <div aria-live="polite">
    <h2 class="estimate inline">${icon('M12 3 2 20h20L12 3ZM12 10v4m0 3v.1', 17)}Estimated liquidation price</h2>
    <output id="liq"></output>
    <div id="distance" class="inline"><span id="pct"></span><span id="distanceUsd"></span><span>from mark</span></div>
    <p id="warning" role="alert" hidden></p>
  </div>
  <div id="bar"></div>
  <div class="stats">
    <div class="statline">Initial margin<b id="initial"></b></div>
    <div class="statline">Maintenance margin<b id="maintenance"></b></div>
  </div>
  <div class="grid target">
    ${field('target', 'Target price', 'USD')}
    <div><span class="label">Net PnL at target</span><output id="pnl"></output></div>
  </div>
</section>
</main>
<footer><details><summary>Calculation notes · <span id="source"></span></summary>
<p>Estimates for one linear perpetual. Dollar amounts treat USD and stablecoin quotes at par. Margin rates apply progressively at mark value unless you set a flat rate. Select Auto to restore the schedule. Cross adds only the extra wallet margin shown.</p>
<p>Liquidation reserves a closing fee. Bankruptcy excludes fees. Target PnL includes both taker fees and assumes the trade survives to target. Funding, slippage, other positions and venue-specific rules can change actual results.</p>
</details></footer>
</div>`

export const money = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })

export function priceBar(
  entry: number,
  mark: number,
  liq: number,
  bankruptcy: number,
  long: boolean,
) {
  const min = Math.min(entry, mark, liq, bankruptcy)
  const span = Math.max(entry, mark, liq, bankruptcy) - min || 1
  const x = (value: number) => 40 + ((value - min) / span) * 320
  const level = (label: string, value: number, color: string) =>
    `<div style="color:var(--${color})">${label}<b>${money(value)}</b></div>`
  const top = long
    ? [level('Liquidation', liq, 'danger'), level('Entry', entry, 'blue')]
    : [level('Entry', entry, 'blue'), level('Liquidation', liq, 'danger')]
  const bottom = long
    ? [level('Bankruptcy', bankruptcy, 'muted'), level('Mark', mark, 'accent')]
    : [level('Mark', mark, 'accent'), level('Bankruptcy', bankruptcy, 'muted')]
  const pin = (value: number, color: string, above: boolean, left: boolean) => {
    const y = above ? 4 : 62
    const px = x(value)
    return `<path d="M${left ? 42 : 358} ${y} L${px} ${above ? 19 : 47} V33" fill="none" stroke="var(--${color})" stroke-width="1.4"/>
    <circle cx="${px}" cy="33" r="${above ? 6 : 3}" fill="var(--${color})" stroke="var(--field)" stroke-width="1.5"/>`
  }
  return `<div class="levels">${top.join('')}</div>
  <svg viewBox="0 0 400 66" preserveAspectRatio="none" role="img" aria-label="Price levels from low to high">
    <rect x="0" y="30" width="400" height="6" rx="3" fill="var(--edge)"/>
    <rect x="${long ? 0 : x(liq)}" y="30" width="${long ? x(liq) : 400 - x(liq)}" height="6" rx="3" fill="var(--danger)"/>
    <rect x="${Math.min(x(liq), x(mark))}" y="30" width="${Math.abs(x(mark) - x(liq))}" height="6" fill="var(--accent)" opacity=".8"/>
    ${Array.from({ length: 41 }, (_, i) => `<path d="M${i * 10} 22v${i % 5 === 0 ? 22 : 14}" stroke="var(--field)" opacity=".6"/>`).join('')}
    ${pin(liq, 'danger', true, long)}${pin(entry, 'blue', true, !long)}${pin(bankruptcy, 'muted', false, long)}${pin(mark, 'accent', false, !long)}
  </svg>
  <div class="levels">${bottom.join('')}</div>`
}
