import assert from 'node:assert/strict'
if (process.env.RUN_LIVE_TESTS !== '1') {
  console.error('Live tests require RUN_LIVE_TESTS=1')
  process.exit(1)
}
const { snapshot, calculate, exchanges } = await import('../dist/index.js')
const { quotes, errors } = await snapshot()
for (const quote of quotes) {
  const result = calculate({
    entry: quote.markPrice,
    notional: 1000,
    leverage: 5,
    tiers: quote.tiers,
  })
  assert.ok(result.liquidationPrice > 0 && result.distancePct > 0)
  console.log(quote.exchange, quote.markPrice, result.liquidationPrice)
}
assert.deepEqual(errors, [])
assert.equal(quotes.length, 10)
assert.deepEqual(
  quotes.map((q) => q.exchange),
  exchanges,
)
