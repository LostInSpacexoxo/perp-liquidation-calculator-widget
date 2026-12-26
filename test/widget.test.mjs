import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'
import { sample } from '../dist/markets.js'

const bundle = await readFile('public/widget.js', 'utf8')
function setup(t, fetch, endpoint) {
  const dom = new JSDOM('<perp-liquidation-calculator></perp-liquidation-calculator>', {
    runScripts: 'outside-only',
    url: 'http://localhost/',
  })
  const { window } = dom
  t.after(() => window.close())
  if (endpoint)
    window.document.querySelector('perp-liquidation-calculator').setAttribute('endpoint', endpoint)
  window.fetch = fetch
  window.eval(bundle)
  window.eval(bundle)
  const host = window.document.querySelector('perp-liquidation-calculator')
  const el = (id) => host.shadowRoot.getElementById(id)
  function edit(id, value) {
    const field = el(id)
    field.value = value
    field.dispatchEvent(
      new window.Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }),
    )
  }
  return { host, el, edit }
}

test('self-contained classic script, Shadow DOM, theme and all market controls', (t) => {
  assert.doesNotMatch(bundle, /node:|require\(|from ["']|apiKey|apiSecret|https?:\/\//i)
  const { host, el, edit } = setup(t)
  assert.equal(el('exchange').options.length, 10)
  assert.equal(el('symbol').options.length, 3)
  assert.equal(el('bar').querySelectorAll('circle').length, 4)
  assert.equal(el('status').textContent, 'Sample data')
  el('theme').click()
  assert.equal(host.getAttribute('theme'), 'light')
  edit('exchange', 'hyperliquid')
  assert.equal(el('leverage').max, '40')
  edit('symbol', 'SOL')
  assert.equal(el('entry').value, '148.63')
  assert.equal(el('mmr').value, '1.875')
  edit('amount', '50001')
  assert.equal(el('mmr').value, '2.8125')
  edit('mmr', '0.5')
  edit('amount', '200')
  assert.equal(el('mmr').value, '0.5')
  el('auto').click()
  assert.equal(el('mmr').value, '1.875')
})
test('updates outputs, validates inputs, converts size and resets', (t) => {
  const { el, edit } = setup(t)
  const initial = el('liq').textContent
  el('short').click()
  assert.notEqual(el('liq').textContent, initial)
  const short = el('liq').textContent
  el('cross').click()
  assert.equal(el('wallet').hidden, false)
  edit('extra', '200')
  assert.notEqual(el('liq').textContent, short)
  edit('entry', '100')
  el('unit').click()
  assert.equal(el('amount').value, '100')
  edit('target', '90')
  edit('fee', '0')
  assert.equal(el('pnl').textContent, '+$1,000.00')
  edit('leverage', '5')
  assert.equal(el('initial').textContent, '$2,000.00')
  edit('entry', '')
  assert.equal(el('liq').textContent, '—')
  assert.equal(el('warning').hidden, false)
  el('reset').click()
  assert.equal(el('liq').textContent, initial)
})
const flush = () => new Promise((resolve) => setImmediate(resolve))
test('live refresh respects overrides, ignores stale data, and recovers offline', async (t) => {
  const pending = []
  const { el, host, edit } = setup(t, (url, opts) => {
    assert.equal(opts.credentials, 'omit')
    return new Promise((resolve) => pending.push({ url, resolve }))
  })
  host.setAttribute('endpoint', '/api/snapshot')
  edit('symbol', 'ETH')
  assert.equal(pending[1].url.search, '?exchange=binance&symbol=ETH')
  const quote = { ...sample('binance', 'ETH'), markPrice: 4000, tierSource: 'sdk' }
  const reply = (i, q) => pending[i].resolve({ ok: true, json: async () => ({ quotes: [q] }) })
  reply(1, quote)
  await flush()
  reply(0, sample('binance', 'BTC'))
  await flush()
  assert.equal(el('entry').value, '4000')
  assert.equal(el('status').textContent, 'Live snapshot')
  edit('entry', '4200')
  edit('mmr', '1')
  el('refresh').click()
  reply(2, { ...quote, markPrice: 4100 })
  await flush()
  assert.equal(el('entry').value, '4200')
  assert.equal(el('mmr').value, '1')
  el('mark').click()
  assert.equal(el('entry').value, '4100')
  el('refresh').click()
  pending[3].resolve({ ok: false })
  await flush()
  assert.equal(el('status').textContent, 'Offline · sample data')
  assert.equal(el('entry').value, '3521.46')
})

test('upgrading a connected element with an existing endpoint reads only once', async (t) => {
  let count = 0
  const { el } = setup(
    t,
    async () => {
      count++
      return { ok: true, json: async () => ({ quotes: [sample('binance', 'BTC')] }) }
    },
    '/api/snapshot',
  )
  await flush()
  assert.equal(el('status').textContent, 'Live snapshot')
  assert.equal(count, 1)
})
