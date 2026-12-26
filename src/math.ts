export interface Tier {
  /** Inclusive lower bound in quote currency. */
  floor: number
  mmr: number
  maxLeverage: number
}

export interface Position {
  entry: number
  leverage: number
  notional?: number
  size?: number
  mark?: number
  side?: 'long' | 'short'
  mode?: 'isolated' | 'cross'
  extraMargin?: number
  /** Decimal fraction. A manual rate replaces the tier schedule. */
  mmr?: number
  tiers?: Tier[]
  feeBps?: number
  target?: number
}

export function tierAt(tiers: Tier[], value: number) {
  let index = 0
  while (index + 1 < tiers.length && value >= tiers[index + 1].floor) index++
  return tiers[index]
}

function check(valid: boolean, message: string) {
  if (!valid) throw new RangeError(message)
}
function positive(value: number) {
  return Number.isFinite(value) && value > 0
}

export function calculate(position: Position) {
  const {
    entry,
    mark = entry,
    leverage,
    side = 'long',
    mode = 'isolated',
    extraMargin = 0,
    feeBps = 0,
    target,
  } = position
  check(side === 'long' || side === 'short', 'Expected long or short')
  check(mode === 'isolated' || mode === 'cross', 'Expected isolated or cross')
  check(
    positive(entry) && positive(mark) && (target === undefined || positive(target)),
    'Prices must be positive',
  )
  check(
    (position.size === undefined) !== (position.notional === undefined),
    'Enter either size or notional',
  )
  const size = position.size ?? (position.notional ?? 0) / entry
  const notional = position.notional ?? size * entry
  check(positive(notional) && positive(size) && positive(size * mark), 'Invalid position size')
  check(positive(leverage) && leverage >= 1, 'Leverage must be at least 1×')
  check(Number.isFinite(extraMargin) && extraMargin >= 0, 'Extra margin must be nonnegative')
  const fee = feeBps / 10000
  check(Number.isFinite(fee) && fee >= 0, 'Invalid fee')
  const tiers =
    position.mmr === undefined && position.tiers
      ? position.tiers
      : [{ floor: 0, mmr: position.mmr ?? 0.005, maxLeverage: leverage }]
  check(tiers[0]?.floor === 0, 'Tiers must start at zero')
  const direction = side === 'long' ? 1 : -1
  const initialMargin = notional / leverage
  const collateral = initialMargin + (mode === 'cross' ? extraMargin : 0)
  const bankruptcyValue = notional - direction * collateral
  const bankruptcyPrice = Math.max(0, bankruptcyValue / size)

  // Each higher rate applies only to the slice above its floor. Solve the
  // equity equation in quote value, retaining the root in the active slice.
  let deduction = 0
  let maintenanceMargin = 0
  let liquidationPrice = 0
  for (const [index, tier] of tiers.entries()) {
    const { mmr, floor } = tier
    const prev = tiers[index - 1]
    check(Number.isFinite(floor) && (!prev || floor > prev.floor), 'Invalid tier floors')
    check(
      Number.isFinite(mmr) && mmr >= (prev?.mmr ?? 0) && mmr + fee < 1,
      'Check maintenance rates and fee',
    )
    if (prev) deduction += floor * (mmr - prev.mmr)
    if (size * mark >= floor) maintenanceMargin = size * mark * mmr - deduction
    const root = (bankruptcyValue - direction * deduction) / (1 - direction * (mmr + fee))
    if (root >= floor) liquidationPrice = root / size
  }
  const distanceUsd = direction * (mark - liquidationPrice)
  const targetPnl =
    target === undefined ? null : size * (direction * (target - entry) - fee * (target + entry))
  const result = {
    notional,
    size,
    initialMargin,
    maintenanceMargin,
    bankruptcyPrice,
    liquidationPrice,
    distanceUsd,
    distancePct: (distanceUsd / mark) * 100,
    targetPnl,
  }
  check(
    Object.values(result).every((v) => v === null || Number.isFinite(v)),
    'Values out of range',
  )
  return result
}
