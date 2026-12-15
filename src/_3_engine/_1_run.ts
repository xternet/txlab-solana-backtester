import { precisionModel, type Detail } from "./_5_precision"
import { fill } from "./_4_fill"
import type { Candle, Fill, Pool, PoolSeries, Result, StrategySpec, Trade } from "../_1_contract"
import { entrySignal, exitSignal, validateStrategy } from "./_0_rules"
import { compileFormula } from "./_2_formula"
import { strategyFormulaContext } from "./_3_formula_context"
import { exitBranches } from "./_2_formula/_2_exit"

import { packedTimeline, seriesTimeline, type Timeline, type State, lexical } from "./_6_timeline"

type Options = { detail?: Detail; captureExposure?: boolean }

export function runBacktest(spec: StrategySpec, input: readonly PoolSeries[], options?: Options): Result {
  validateStrategy(spec)
  return complete(simulate(spec, seriesTimeline(spec,input), options))
}

function complete<T>(steps:Generator<number,T>):T {
  let item=steps.next()
  while(!item.done)item=steps.next()
  return item.value
}

export function runBatchedBacktest(spec: StrategySpec, pools: readonly Pool[], load: (pool:Pool)=>readonly Candle[]) {
  return complete(batchSteps(spec,pools,load))
}

export function* batchSteps(spec: StrategySpec, pools: readonly Pool[], load: (pool:Pool)=>readonly Candle[]) {
  validateStrategy(spec)
  const timeline=yield* packedTimeline(spec,pools,load)
  const result=yield* simulate(spec,timeline,{captureExposure:true})
  return {result,observations:timeline.observations}
}

function* simulate(spec: StrategySpec, timeline: Timeline, options?: Options): Generator<number,Result> {
  const { history, events:hourlyEvents, selected, uncovered, missing, holdAt } = timeline
  const { initialCashUsd, start, end, interval } = spec
  const warnings: string[] = []
  const trades: Trade[] = []
  const positions = new Set<Trade>()
  const equity: Result["equity"] = []
  const exposure: Result["exposure"] = options?.captureExposure ? [] : undefined
  const benchmark: number[] | undefined = holdAt ? [] : undefined
  let cash = initialCashUsd
  let peak = cash
  let maxDrawdownPct = 0
  let missingLiquidity = false
  let pendingEntries = 0
  let noVolume = 0
  const buy = spec.entryFormula === undefined ? undefined : compileFormula(spec.entryFormula,"entry")
  const sell = spec.exitFormula === undefined ? undefined : exitBranches(compileFormula(spec.exitFormula,"exit"))
  const model = precisionModel(spec,options?.detail,sell)
  const formula = buy || sell ? strategyFormulaContext(history,interval,() => { missingLiquidity = true }) : undefined
  const execution: Result["execution"] = {
    feesUsd: 0, slippageUsd: 0, fills: 0, expiredEntries: 0, unfilledExits: 0,
    delayedExits: 0, cashRejectedEntries: 0,
  }
  const accountForFill = (order: Fill) => {
    execution.fills++
    execution.feesUsd += order.feeUsd
    execution.slippageUsd += Math.abs(order.priceUsd - order.referencePriceUsd) * order.quantity
    cash += order.cashDeltaUsd
    if (!Number.isFinite(execution.feesUsd + execution.slippageUsd)) throw new Error("Execution cost overflow at " + order.time)
  }
  const equityValue = (atOpen: boolean) => {
    let value = cash
    for (const trade of positions) {
      if (!trade.mark && !atOpen) throw new Error("Missing open position mark " + trade.id)
      value += trade.entry.quantity * (trade.mark?.priceUsd ?? trade.entry.priceUsd)
    }
    return value
  }
  const markEquity = (time: number) => {
    const value = equityValue(false)
    if (!Number.isFinite(value)) throw new Error("Equity overflow at " + time)
    peak = Math.max(peak, value)
    const drawdownPct = 100 * (1 - value / peak)
    maxDrawdownPct = Math.max(maxDrawdownPct, drawdownPct)
    equity.push({ time, equityUsd: value, drawdownPct })
    if (exposure) exposure.push({time, exposurePct:value>0 ? 100*(value-cash)/value : 0})
    if (holdAt) benchmark!.push(holdAt(time))
  }
  markEquity(start)
  let percent=49
  for (const [time,events] of hourlyEvents()) {
    if(holdAt){
      const next=50+Math.floor(50*(time-start)/(end-start))
      if(next>percent){percent=next;yield percent}
    }
    if(holdAt)formula?.releaseRanks()
    type Event = {state:State;bar:Candle;candle:Candle;sell:boolean}
    const queue:Event[]=[]
    function scheduleStop(state:State,bar:Candle) {
      if (!model || !state.position || state.exitAt) return
      const stop=model.stop(state.pool,bar,state.position)
      if (!stop) return
      state.exitAt=stop
      execution.unfilledExits++
      if (stop.next) queue.push({state,bar,candle:stop.next,sell:true})
    }
    for (const {candle:bar,state} of events) {
      const selling=!!state.position && !!state.exitAt && state.impact?.last.volumeUsd!==0
      if (selling || state.entryAt!==undefined) {
        const candle=model && (selling || state.entryAt===time)?model.open(state.pool,bar):bar
        queue.push({state,bar,candle,sell:selling})
      } else scheduleStop(state,bar)
    }
    const compare=(a:Event,b:Event)=>a.candle.time-b.candle.time || Number(b.sell)-Number(a.sell) || lexical(a.state.pool.address,b.state.pool.address)
    queue.sort(compare)
    for (let i=0;i<queue.length;i++) {
      const {state,candle,bar,sell:closing}=queue[i]
      if (closing) {
        if (!state.exitAt || !state.position) throw new Error("Missing exit signal")
        const trade = state.position
        const order = fill(spec, state.exitAt.impact ?? state.impact, state.pool, candle, "sell", -trade.entry.cashDeltaUsd, trade)
        accountForFill(order)
        trade.exit = order
        trade.exitReason = state.exitAt.reason
        trade.pnlUsd = order.cashDeltaUsd + trade.entry.cashDeltaUsd
        trade.pnlPct = 100 * trade.pnlUsd / -trade.entry.cashDeltaUsd
        delete trade.mark
        execution.unfilledExits--
        if (candle.time > state.exitAt.time) execution.delayedExits++
        positions.delete(trade)
        delete state.position
        delete state.exitAt
        continue
      }
      const prior=queue.length
      if (state.entryAt === undefined) continue
      if (state.entryAt < time) execution.expiredEntries++
      const size = spec.sizePct === undefined ? spec.sizeUsd : (state.impact || model ? equity[equity.length-1].equityUsd : equityValue(true))*spec.sizePct/100
      const room = spec.maxPositions === undefined || positions.size < spec.maxPositions
      if (state.entryAt === time && !state.position) {
        if (!room) execution.positionRejectedEntries = (execution.positionRejectedEntries ?? 0) + 1
        else if (cash < size || size <= 0) execution.cashRejectedEntries++
      }
      if (state.entryAt === time && !state.position && cash >= size && room && size > 0) {
        const order = fill(spec, state.impact, state.pool, candle, "buy", size)
        accountForFill(order)
        const trade: Trade = {
          id: state.pool.address + ":" + order.time, pool: state.pool.address, entry: order,
          exit: null, exitReason: null, pnlUsd: 0, pnlPct: 0,
        }
        state.position = trade
        positions.add(trade)
        trades.push(trade)
        scheduleStop(state,bar)
      }
      delete state.entryAt
      pendingEntries--
      if (queue.length!==prior) queue.sort(compare)
    }
    if (formula && sell) for (const {candle,state} of events) if (state.position) formula.mark(state.position,candle)
    for (const { candle, state } of events) {
      state.impact?.observe(candle, interval)
      const completedAt = time + interval
      const context = { candle, closeAt: (t: number) => history.bar(state.pool.address,t)?.close, missingLiquidity: () => { missingLiquidity = true } }
      if (state.position) {
        const trade = state.position
        trade.mark = { time: completedAt, priceUsd: candle.close }
        trade.pnlUsd = trade.entry.quantity * candle.close + trade.entry.cashDeltaUsd
        trade.pnlPct = 100 * trade.pnlUsd / -trade.entry.cashDeltaUsd
        const reason = sell && formula ? sell.find(branch=>formula.test(branch.node,state.pool.address,time))?.reason : exitSignal(spec, context, trade)
        if (reason && !state.exitAt && completedAt + interval <= end) {
          state.exitAt = { time: completedAt, reason }
          execution.unfilledExits++
        }
      } else if (completedAt + interval <= end && candle.entryEligible !== false && entrySignal(spec, context,buy && formula ? () => formula.test(buy,state.pool.address,time) : undefined)) {
        if (state.impact && !candle.volumeUsd) { noVolume++; continue }
        state.entryAt = completedAt
        pendingEntries++
      }
    }
    markEquity(time + interval)
  }
  if (equity[equity.length - 1].time < end) markEquity(end)
  const stale = [...positions].filter(trade => trade.mark && end - trade.mark.time >= interval).length
  if (noVolume) warnings.push(noVolume + " entries skipped because Auto slippage had no signal volume.")
  if (!selected) warnings.push("No pools matched the universe.")
  if (missing?.length) warnings.push("Pool addresses absent from this catalog: " + missing.join(", "))
  if (uncovered) warnings.push(uncovered + " selected pool(s) had no complete candles in the requested window.")
  if (missingLiquidity) warnings.push("Historical liquidity was unavailable on some candles. Affected conditions did not match.")
  execution.expiredEntries += pendingEntries
  if (execution.positionRejectedEntries) warnings.push(execution.positionRejectedEntries + " entries reached the open-position limit.")
  if (execution.expiredEntries) warnings.push(execution.expiredEntries + " entry signal(s) expired at a missing next candle.")
  if (execution.unfilledExits) warnings.push(execution.unfilledExits + " exit(s) could not fill within the window.")
  if (execution.delayedExits) warnings.push(execution.delayedExits + " exit(s) delayed until the next observed candle.")
  if (stale) warnings.push(stale + " open position(s) have stale final marks. The last observed price was not a liquidation.")
  const finalEquityUsd = equity[equity.length - 1].equityUsd
  const pnlUsd = finalEquityUsd - initialCashUsd
  return {
    start, end, interval, initialCashUsd, finalEquityUsd, pnlUsd, pnlPct: 100 * pnlUsd / initialCashUsd,
    maxDrawdownPct, equity, trades, ...(exposure?{exposure}:{}), ...(benchmark?{benchmark}:{}), warnings, execution, attribution: "Data by CoinGecko API",
  }
}
