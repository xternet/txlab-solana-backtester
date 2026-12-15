import type { Candle, Fill, Pool, StrategySpec, Trade } from "../_1_contract"

// Each pool updates only after processing opens. Delayed orders keep the signal close.
export class Impact {
  private ranges: number[] = []
  last!: Candle
  observe(candle: Candle, interval: number) {
    if (this.last && this.last.time + interval !== candle.time) this.ranges.length = 0
    this.ranges.push(Math.log(candle.high / candle.low) ** 2)
    if (this.ranges.length > 6) this.ranges.shift()
    this.last = candle
  }
  rate(usd: number) {
    if (!this.last.volumeUsd) throw new Error("No volume for slippage quote at " + this.last.time)
    const variance = this.ranges.reduce((a,b) => a+b,0) / (this.ranges.length * 4 * Math.LN2)
    const rate = .5 * Math.sqrt(variance * usd / this.last.volumeUsd)
    if (!Number.isFinite(rate)) throw new Error("Invalid slippage at " + this.last.time)
    return rate
  }
}

export function fill(spec: StrategySpec, impact: Impact | undefined, pool: Pool, candle: Pick<Candle,'open'|'time'>, side: Fill["side"], sizeUsd: number, position?: Trade): Fill {
  const rate = impact ? impact.rate(position ? position.entry.quantity * impact.last.close : sizeUsd) : spec.slippageBps / 10000
  const priceUsd = candle.open * (side === "buy" ? 1 + rate : Math.max(0, 1 - rate))
  const feeRate = spec.feeBps / 10000
  const buyNotional = sizeUsd / (1 + feeRate)
  const quantity = side === "buy" ? buyNotional / priceUsd : position?.entry.quantity
  if (quantity === undefined || quantity <= 0 || !Number.isFinite(quantity) || !Number.isFinite(priceUsd) || (side === "buy" && priceUsd <= 0)) {
    throw new Error("Invalid fill economics for " + pool.address + " at " + candle.time)
  }
  const notional = side === "buy" ? buyNotional : quantity * priceUsd
  const feeUsd = notional * feeRate
  const cashDeltaUsd = side === "buy" ? -sizeUsd : notional - feeUsd
  if (!Number.isFinite(cashDeltaUsd)) throw new Error("Invalid fill cash flow for " + pool.address + " at " + candle.time)
  return {
    id: pool.address + ":" + candle.time + ":" + side, pool: pool.address, side, time: candle.time,
    priceUsd, referencePriceUsd: candle.open, quantity, feeUsd, cashDeltaUsd,
  }
}
