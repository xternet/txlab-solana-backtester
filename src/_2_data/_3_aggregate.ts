import type { Candle, Interval } from "../_1_contract"

export function aggregateCandles(candles: readonly Candle[], window: { start: number; end: number }, interval: Interval) {
  const output: Candle[] = []
  let current: Candle | undefined
  let lastTime = -1
  for (const candle of candles) {
    if (candle.time <= lastTime) throw new Error("Dataset candles must be unique and ascending")
    lastTime = candle.time
    const time = Math.floor(candle.time / interval) * interval
    if (time < window.start || time + interval > window.end) continue
    if (!current || current.time !== time) {
      current = { ...candle, time }
      output.push(current)
    } else {
      current.high = Math.max(current.high, candle.high)
      current.low = Math.min(current.low, candle.low)
      current.close = candle.close
      current.volumeUsd += candle.volumeUsd
    }
    if (candle.time + 60 === time + interval && candle.liquidityUsd !== undefined) current.liquidityUsd = candle.liquidityUsd
    else delete current.liquidityUsd
  }
  return output
}
