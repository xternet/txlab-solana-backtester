import type { Fill, PoolSeries, Result } from '../_1_contract'

export type TradeReprice = { tradeId: string; entry: Fill; exit: Fill | null; sellDecimals?: number }

const slippage = (fill: Fill) => Math.abs(fill.priceUsd - fill.referencePriceUsd) * fill.quantity
function aligned(fill: Fill, base: Fill, interval: number) {
  const values = [fill.priceUsd, fill.referencePriceUsd, fill.quantity, fill.feeUsd, fill.cashDeltaUsd]
  return fill.id === base.id && fill.pool === base.pool && fill.side === base.side &&
    Number.isSafeInteger(fill.time) && fill.time >= base.time &&
    Math.floor(fill.time / interval) === Math.floor(base.time / interval) &&
    values.every(Number.isFinite) && (fill.priceUsd > 0 || (fill.side === "sell" && fill.priceUsd === 0)) && fill.referencePriceUsd > 0 &&
    fill.quantity > 0 && fill.feeUsd >= 0 &&
    Math.abs(fill.cashDeltaUsd - (fill.priceUsd * fill.quantity * (fill.side === 'buy' ? -1 : 1) - fill.feeUsd)) < 1e-8
}

// Revalue the observed decision path. The untouched trades retain their modeled fills.
export function repriceTrades(result: Result, series: readonly PoolSeries[], adjustments: readonly TradeReprice[]): Result {
  if (!adjustments.length) return result
  const byTrade = new Map(adjustments.map(patch => [patch.tradeId, patch]))
  if (byTrade.size !== adjustments.length) throw Error('Duplicate replayed trade')
  const history = new Map(series.map(({pool, candles}) => [pool.address, candles]))
  const execution = {...result.execution}
  const scoped = result.trades.flatMap(trade => {
    const patch = byTrade.get(trade.id)
    if (!patch) return []
    const { entry, exit } = patch
    const candles = history.get(trade.pool)
    // The verified swap spends an integer number of mint atoms. The model may hold fractional dust.
    const precision = patch.sellDecimals
    const sellable = precision === undefined ? entry.quantity : Number(entry.quantity.toFixed(12).split('.').map(
      (part, i) => i === 0 ? part : part.slice(0, precision)).join('.'))
    if (!candles?.length || !aligned(entry, trade.entry, result.interval) ||
        (exit ? !trade.exit || !aligned(exit, trade.exit, result.interval) ||
          sellable !== exit.quantity || entry.time>=exit.time : trade.exit || !trade.mark))
      throw Error('Replay legs do not match trade ' + trade.id)
    execution.feesUsd += entry.feeUsd - trade.entry.feeUsd
    execution.slippageUsd += slippage(entry) - slippage(trade.entry)
    if(exit && trade.exit){
      execution.feesUsd += exit.feeUsd - trade.exit.feeUsd
      execution.slippageUsd += slippage(exit) - slippage(trade.exit)
    }
    return [{ trade, patch, candles, cursor: 0 }]
  })
  if (scoped.length !== byTrade.size) throw Error('Replay trade is missing from this report')
  let peak = result.initialCashUsd, maxDrawdownPct = 0
  const exposure: Result['exposure'] = result.exposure ? [] : undefined
  const equity = result.equity.map((row, i) => {
    let cashDelta = 0, positionDelta = 0
    for (const state of scoped) {
      const { trade, patch, candles } = state
      // An equity mark at the exact fill timestamp still represents the preceding close.
      if (row.time <= patch.entry.time) continue
      cashDelta += patch.entry.cashDeltaUsd - trade.entry.cashDeltaUsd
      if (patch.exit && row.time > patch.exit.time) {
        cashDelta += patch.exit.cashDeltaUsd - trade.exit!.cashDeltaUsd
        continue
      }
      while (state.cursor < candles.length && candles[state.cursor].time + result.interval <= row.time) state.cursor++
      const mark = candles[state.cursor-1]
      if (!mark || mark.time + result.interval <= patch.entry.time) throw Error('Replay mark is missing for ' + trade.id)
      positionDelta += (patch.entry.quantity - trade.entry.quantity) * mark.close
    }
    const equityUsd = row.equityUsd + cashDelta + positionDelta
    if (!Number.isFinite(equityUsd)) throw Error('Replay equity is invalid')
    peak = Math.max(peak, equityUsd)
    const drawdownPct = 100 * (1 - equityUsd / peak)
    maxDrawdownPct = Math.max(maxDrawdownPct, drawdownPct)
    if (exposure) {
      const openValue = row.equityUsd * result.exposure![i].exposurePct / 100 + positionDelta
      exposure.push({time: row.time, exposurePct: equityUsd > 0 ? 100 * openValue / equityUsd : 0})
    }
    return { time: row.time, equityUsd, drawdownPct }
  })
  const trades = result.trades.map(trade => {
    const patch = byTrade.get(trade.id)
    if (!patch) return trade
    const pnlUsd = patch.entry.cashDeltaUsd + (patch.exit ? patch.exit.cashDeltaUsd : patch.entry.quantity * trade.mark!.priceUsd)
    return {...trade, entry: patch.entry, exit: patch.exit, pnlUsd, pnlPct: 100 * pnlUsd / -patch.entry.cashDeltaUsd}
  })
  const finalEquityUsd = equity[equity.length-1].equityUsd
  const pnlUsd = finalEquityUsd - result.initialCashUsd
  return {...result, trades, equity, exposure, execution, finalEquityUsd, pnlUsd, maxDrawdownPct,
    pnlPct: 100 * pnlUsd / result.initialCashUsd}
}
