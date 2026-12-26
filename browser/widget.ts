import { calculate, tierAt } from '../src/math.js'
import { sample, type Quote, type Exchange, type SymbolName } from '../src/markets.js'
import { template, icon, priceBar, money } from './view.js'

class PerpLiquidationCalculator extends HTMLElement {
  static observedAttributes = ['theme', 'endpoint']
  private root = this.attachShadow({ mode: 'open' })
  private quote = sample('binance', 'BTC')
  private request?: AbortController
  private mounted = false
  private long = true
  private cross = false
  private usd = true
  private followMark = true
  private autoRate = true
  private autoTarget = true

  private el(id: string) {
    return this.root.getElementById(id) as HTMLElement
  }
  private field(id: string) {
    return this.el(id) as HTMLInputElement
  }
  private num(id: string) {
    const value = this.field(id).value
    return value === '' ? NaN : Number(value)
  }
  private set(id: string, value: number) {
    this.field(id).value = String(Number(value.toFixed(8)))
  }
  private text(id: string, value: string) {
    this.el(id).textContent = value
  }
  constructor() {
    super()
    this.root.innerHTML = template
    this.field('exchange').value = 'binance'
    this.field('symbol').value = 'BTC'
    this.root.addEventListener('input', (event) => {
      const id = (event.target as HTMLElement).id
      if (id === 'exchange' || id === 'symbol') return
      if (id === 'entry') this.followMark = false
      if (id === 'target') this.autoTarget = false
      if (id === 'mmr') this.autoRate = false
      this.render()
    })
    for (const id of ['exchange', 'symbol']) {
      this.el(id).onchange = () => {
        this.followMark = this.autoRate = this.autoTarget = true
        this.load()
      }
    }
    for (const id of ['long', 'short', 'cross', 'isolated', 'auto', 'mark']) {
      this.el(id).onclick = () => {
        if (id === 'long' || id === 'short') this.long = id === 'long'
        if (id === 'cross' || id === 'isolated') this.cross = id === 'cross'
        if (id === 'auto') this.autoRate = true
        if (id === 'mark') this.followMark = true
        this.render()
      }
    }
    this.el('unit').onclick = () => {
      const entry = this.num('entry')
      if (!(entry > 0)) return
      this.set('amount', this.num('amount') * (this.usd ? 1 / entry : entry))
      this.usd = !this.usd
      this.render()
    }
    this.el('theme').onclick = () =>
      this.setAttribute('theme', this.getAttribute('theme') === 'light' ? 'dark' : 'light')
    this.el('refresh').onclick = () => this.load(true)
    this.el('reset').onclick = () => {
      this.followMark = this.autoRate = this.autoTarget = this.long = this.usd = true
      this.cross = false
      for (const [id, value] of Object.entries({ amount: 10000, leverage: 10, extra: 0, fee: 5 }))
        this.set(id, value)
      this.render()
    }
  }
  connectedCallback() {
    this.mounted = true
    this.themeIcon()
    this.load()
  }
  disconnectedCallback() {
    this.mounted = false
    this.request?.abort()
  }
  attributeChangedCallback(name: string) {
    // During element upgrade, existing attributes fire before connectedCallback.
    if (!this.mounted) return
    if (name === 'theme') this.themeIcon()
    else this.load()
  }
  private themeIcon() {
    this.el('theme').innerHTML = icon(
      this.getAttribute('theme') === 'light'
        ? 'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z'
        : 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
      18,
    )
  }
  private async load(refresh = false) {
    this.request?.abort()
    const request = new AbortController()
    this.request = request
    const exchange = this.field('exchange').value as Exchange
    const symbol = this.field('symbol').value as SymbolName
    const endpoint = this.getAttribute('endpoint')
    this.el('refresh').hidden = !endpoint
    this.el('status').dataset.live = 'false'
    if (!refresh) this.quote = sample(exchange, symbol)
    this.text('status', endpoint ? 'Updating…' : 'Sample data')
    this.render()
    if (!endpoint) return
    const timer = setTimeout(() => request.abort(), 12000)
    try {
      const url = new URL(endpoint, document.baseURI)
      url.search = new URLSearchParams({ exchange, symbol }).toString()
      const response = await fetch(url, {
        signal: request.signal,
        credentials: 'omit',
        cache: 'no-store',
      })
      if (!response.ok) throw new Error()
      const data: Quote = (await response.json()).quotes[0]
      if (this.request !== request || !this.isConnected) return
      if (
        data.exchange !== exchange ||
        data.symbol !== symbol ||
        !Number.isFinite(data.markPrice) ||
        data.markPrice <= 0 ||
        !data.tiers?.length
      )
        throw new Error()
      this.quote = data
      this.el('status').dataset.live = 'true'
      this.text('status', 'Live snapshot')
    } catch {
      if (this.request !== request || !this.isConnected) return
      this.quote = sample(exchange, symbol)
      this.text('status', 'Offline · sample data')
    } finally {
      clearTimeout(timer)
    }
    this.render()
  }
  private slider(limit: number) {
    const slider = this.field('leverage')
    slider.max = String(limit)
    if (this.num('leverage') > limit) this.set('leverage', limit)
    const value = this.num('leverage')
    this.text('leverageValue', `${value}×`)
    slider.style.setProperty('--progress', `${((value - 1) / Math.max(1, limit - 1)) * 100}%`)
    const ticks = this.el('ticks')
    if (ticks.dataset.limit === slider.max) return
    ticks.dataset.limit = slider.max
    ticks.replaceChildren()
    const count = Math.min(limit - 1, 5)
    for (let i = 0; i <= count; i++) {
      const n = i ? Math.round((limit * i) / count) : 1
      const button = document.createElement('button')
      button.textContent = `${n}×`
      button.onclick = () => {
        this.set('leverage', n)
        this.render()
      }
      ticks.append(button)
    }
  }

  private render() {
    const { markPrice: mark, symbol, exchange, tiers, tierSource, maxLeverage } = this.quote
    this.el('exchangeIcon').innerHTML =
      exchange === 'binance'
        ? '<svg viewBox="0 0 24 24" fill="#f3ba2f"><path d="M12 0 5 7l3 3 4-4 4 4 3-3ZM0 12l3-3 3 3-3 3Zm9 0 3-3 3 3-3 3Zm9 0 3-3 3 3-3 3ZM5 17l3-3 4 4 4-4 3 3-7 7Z"/></svg>'
        : exchange[0].toUpperCase()
    this.el('exchangeIcon').style.background =
      exchange === 'binance' ? 'transparent' : 'var(--edge)'
    this.el('symbolIcon').style.cssText =
      `color:white;background:${{ BTC: '#f7931a', ETH: '#627eea', SOL: '#7055c7' }[symbol]}`
    this.text('symbolIcon', { BTC: '₿', ETH: '♦', SOL: '≋' }[symbol])
    this.text('currency', this.usd ? 'USD' : symbol)
    for (const [id, pressed] of Object.entries({
      long: this.long,
      short: !this.long,
      cross: this.cross,
      isolated: !this.cross,
    })) {
      this.el(id).setAttribute('aria-pressed', String(pressed))
    }
    this.el('wallet').hidden = !this.cross
    if (this.followMark) this.set('entry', mark)
    const entry = this.num('entry')
    if (this.autoTarget)
      this.set('target', Math.round(entry * (this.long ? 1.05 : 0.95) * 100) / 100)
    const amount = this.num('amount')
    const tier = tierAt(tiers, (this.usd ? amount / entry : amount) * mark)
    this.slider(Math.max(1, Math.floor(Math.min(tier.maxLeverage, maxLeverage ?? Infinity))))
    if (this.autoRate) this.set('mmr', tier.mmr * 100)
    this.text('auto', this.autoRate ? 'Auto' : 'Restore')
    this.text(
      'source',
      !this.autoRate
        ? 'Manual rate'
        : tierSource === 'sdk'
          ? 'SDK margin data'
          : 'Illustrative tiers',
    )
    const warning = this.el('warning')
    warning.hidden = true
    try {
      const data = calculate({
        entry,
        mark,
        leverage: this.num('leverage'),
        target: this.num('target'),
        side: this.long ? 'long' : 'short',
        mode: this.cross ? 'cross' : 'isolated',
        extraMargin: this.cross ? this.num('extra') : 0,
        ...(this.usd ? { notional: amount } : { size: amount }),
        tiers,
        mmr: this.autoRate ? undefined : this.num('mmr') / 100,
        feeBps: this.num('fee'),
      })
      this.text('liq', money(data.liquidationPrice))
      this.el('distance').hidden = false
      this.text('pct', `${data.distancePct.toFixed(2)}%`)
      this.text('distanceUsd', money(data.distanceUsd))
      this.text('initial', money(data.initialMargin))
      this.text('maintenance', money(data.maintenanceMargin))
      const pnl = data.targetPnl ?? 0
      this.el('pnl').style.color = pnl >= 0 ? 'var(--accent)' : 'var(--danger)'
      this.text('pnl', (pnl > 0 ? '+' : '') + money(pnl))
      this.el('bar').innerHTML = priceBar(
        entry,
        mark,
        data.liquidationPrice,
        data.bankruptcyPrice,
        this.long,
      )
      if (data.distanceUsd <= 0 || data.liquidationPrice === 0) {
        warning.hidden = false
        warning.textContent =
          data.distanceUsd <= 0
            ? 'Mark has reached the liquidation threshold.'
            : 'No positive liquidation price in this model.'
      }
    } catch (error) {
      warning.hidden = false
      warning.textContent = error instanceof Error ? error.message : 'Check inputs'
      for (const id of ['liq', 'initial', 'maintenance', 'pnl']) this.text(id, '—')
      this.el('distance').hidden = true
      this.el('bar').replaceChildren()
    }
  }
}
if (!customElements.get('perp-liquidation-calculator'))
  customElements.define('perp-liquidation-calculator', PerpLiquidationCalculator)
