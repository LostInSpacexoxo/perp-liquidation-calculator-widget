import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawnSync } from 'node:child_process'
import { createWidgetServer, sample } from '../dist/index.js'

test('static demo, exact routes, filter validation, error isolation', async (t) => {
  const calls = []
  const server = createWidgetServer(async (options) => {
    calls.push(options)
    if (options.symbol === 'SOL') throw new Error('internal detail')
    return { quotes: [sample(options.exchanges[0], options.symbol)], errors: [] }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const get = (url, options) => fetch(`http://127.0.0.1:${server.address().port}${url}`, options)
  for (const path of ['/', '/index.html']) {
    const res = await get(path)
    assert.match(res.headers.get('content-type'), /text\/html/)
    assert.match(await res.text(), /<perp-liquidation-calculator/)
  }
  const js = await get('/widget.js')
  assert.match(js.headers.get('content-type'), /javascript/)
  assert.match(await js.text(), /customElements.define/)
  assert.equal((await get('/package.json')).status, 404)
  assert.equal((await get('/api/snapshot', { method: 'POST' })).status, 405)
  for (const query of [
    'symbol=DOGE',
    'exchange=unknown',
    'exchange=',
    'key=',
    'symbol=ETH&symbol=BTC',
  ]) {
    assert.equal((await get(`/api/snapshot?${query}`)).status, 400)
  }
  assert.equal(calls.length, 0)
  const res = await get('/api/snapshot?exchange=okx,gateio,okx&symbol=eth')
  assert.equal(res.status, 200)
  assert.deepEqual(calls[0], { exchanges: ['okx', 'gateio'], symbol: 'ETH' })
  assert.equal((await res.json()).quotes[0].instrument, 'ETH-USDT-SWAP')
  await get('/api/snapshot')
  assert.equal(calls[1].exchanges.length, 10)
  const failed = await get('/api/snapshot?symbol=SOL')
  assert.equal(failed.status, 502)
  assert.doesNotMatch(await failed.text(), /internal detail/)
})

test('CLI output and strict options', () => {
  const run = (...args) =>
    spawnSync(process.execPath, ['dist/cli.js', ...args], { encoding: 'utf8' })
  const result = run(
    'calc',
    '--entry',
    '100',
    '--size',
    '10',
    '--leverage',
    '5',
    '--side',
    'short',
    '--json',
  )
  assert.equal(JSON.parse(result.stdout).bankruptcyPrice, 120)
  assert.equal(Object.keys(JSON.parse(run('exchanges', '--json').stdout)).length, 10)
  for (const args of [
    ['calc', '--api-key'],
    ['snapshot', '--exchange', 'bad'],
    ['serve', '--port', '-1'],
  ]) {
    assert.equal(run(...args).status, 1)
  }
})
