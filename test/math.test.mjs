import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate, tierAt } from '../dist/math.js'

const base = { entry: 100, notional: 1000, leverage: 10, mmr: 0.01 }
function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`)
}
for (const side of ['long', 'short']) {
  const sign = side === 'long' ? 1 : -1
  for (const mode of ['isolated', 'cross']) {
    test(`${side} ${mode} solves fee-adjusted maintenance and bankruptcy`, () => {
      const result = calculate({
        ...base,
        side,
        mode,
        extraMargin: 50,
        mark: 103,
        feeBps: 10,
        target: 120,
      })
      const collateral = mode === 'cross' ? 150 : 100
      assert.equal(result.initialMargin, 100)
      near(result.maintenanceMargin, 10.3)
      near(result.bankruptcyPrice, 100 - (sign * collateral) / 10)
      near(
        collateral + sign * 10 * (result.liquidationPrice - 100),
        10 * result.liquidationPrice * 0.011,
      )
      near(result.distanceUsd, sign * (103 - result.liquidationPrice))
      near(result.distancePct, (100 * result.distanceUsd) / 103)
      near(result.targetPnl, sign * 200 - 2.2)
      const free = calculate({ ...base, side, mode, extraMargin: 50 })
      assert.ok(sign * (result.liquidationPrice - free.liquidationPrice) > 0)
    })
  }
}
test('continuous tiers apply at mark and can change before liquidation', () => {
  const tiers = [
    { floor: 0, mmr: 0.01, maxLeverage: 50 },
    { floor: 1000, mmr: 0.02, maxLeverage: 25 },
  ]
  assert.equal(tierAt(tiers, 999).mmr, 0.01)
  assert.equal(tierAt(tiers, 1000).mmr, 0.02)
  const long = calculate({ ...base, mmr: undefined, tiers, mark: 110 })
  near(long.maintenanceMargin, 12)
  near(long.liquidationPrice, 90 / 0.99)
  const short = calculate({ ...base, mmr: undefined, tiers, side: 'short', mark: 99 })
  near(short.liquidationPrice, 111 / 1.02)
  near(calculate({ ...base, tiers, side: 'short' }).liquidationPrice, 110 / 1.01)
})
test('fully collateralized longs, zero rates, breached marks and size input', () => {
  assert.equal(calculate({ ...base, leverage: 1 }).liquidationPrice, 0)
  assert.equal(calculate({ ...base, mode: 'cross', extraMargin: 2000 }).bankruptcyPrice, 0)
  assert.equal(calculate({ ...base, mmr: 0 }).liquidationPrice, 90)
  assert.ok(calculate({ ...base, mark: 85 }).distanceUsd < 0)
  assert.equal(calculate({ ...base, notional: undefined, size: 10 }).notional, 1000)
  assert.equal(calculate(base).targetPnl, null)
})
test('reject ambiguous, nonfinite and invalid positions and schedules', () => {
  for (const patch of [
    { notional: 0 },
    { notional: undefined },
    { size: 1 },
    { leverage: 0.5 },
    { feeBps: -1 },
    { entry: Infinity },
    { mark: 0 },
    { target: -1 },
    { mmr: -0.1 },
    { feeBps: 9900 },
    { extraMargin: NaN },
    { side: 'buy' },
    { mode: 'other' },
    { entry: 1e-320 },
    { mmr: undefined, tiers: [] },
    { mmr: undefined, tiers: [{ floor: 10, mmr: 0.1, maxLeverage: 2 }] },
  ]) {
    assert.throws(() => calculate({ ...base, ...patch }), RangeError)
  }
})
