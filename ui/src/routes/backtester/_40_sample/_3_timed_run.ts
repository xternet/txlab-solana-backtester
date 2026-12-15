import { fill, Impact } from "../../../../../src/_3_engine/_4_fill"
// Synthetic-only variant of the portfolio loop. The live engine has no intrabar price source.
import type { Candle, Fill, Pool, PoolSeries, Result, StrategySpec, Trade, Universe } from "../../../../../src/_1_contract"
import { entrySignal, exitSignal, validateStrategy } from "../../../../../src/_3_engine/_0_rules"
import { compileFormula } from "../../../../../src/_3_engine/_2_formula"
import { bucketHistory, strategyFormulaContext } from "../../../../../src/_3_engine/_3_formula_context"
import { exitBranches } from "../../../../../src/_3_engine/_2_formula/_2_exit"

const lexical = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0
type State = {
  pool: Pool
  candlesByTime: Map<number, Candle>
  impact?: Impact
  entryAt?: number
  position?: Trade
  exitAt?: { time: number; reason: NonNullable<Trade["exitReason"]> }
}

function qualifies(pool: Pool, universe: Universe) {
  return (universe.includeDead || pool.status !== "dead")
    && (!universe.poolAddresses?.length || universe.poolAddresses.includes(pool.address))
    && (!universe.dexes?.length || universe.dexes.includes(pool.dex))
    && (universe.launchedAfter === undefined || pool.createdAt >= universe.launchedAfter)
    && (universe.launchedBefore === undefined || pool.createdAt < universe.launchedBefore)
}

function validateCandle(c: Candle, interval: number, address: string) {
  const positive = (n: number) => Number.isFinite(n) && n > 0
  if (!Number.isSafeInteger(c.time) || c.time % interval !== 0 || ![c.open, c.high, c.low, c.close].every(positive)
    || c.high < Math.max(c.open, c.close) || c.low > Math.min(c.open, c.close) || !Number.isFinite(c.volumeUsd) || c.volumeUsd < 0
    || (c.liquidityUsd !== undefined && (!Number.isFinite(c.liquidityUsd) || c.liquidityUsd < 0))) {
    throw new Error("Invalid candle for " + address + " at " + c.time)
  }
}

function timestampBuckets(spec: StrategySpec, input: readonly PoolSeries[]) {
  const buckets = new Map<number, { candle: Candle; state: State }[]>()
  const addresses = new Set<string>()
  let selected = 0
  let uncovered = 0
  for (const { pool, candles } of [...input].sort((a, b) => lexical(a.pool.address, b.pool.address))) {
    if (addresses.has(pool.address)) throw new Error("Duplicate pool " + pool.address)
    addresses.add(pool.address)
    if (!qualifies(pool, spec.universe)) continue
    selected++
    const state: State = { pool, candlesByTime: new Map(), impact: spec.autoSlippage ? new Impact() : undefined }
    for (const candle of candles) {
      if (candle.time < spec.start || candle.time + spec.interval > spec.end || candle.time + spec.interval <= pool.createdAt) continue
      validateCandle(candle, spec.interval, pool.address)
      if (state.candlesByTime.has(candle.time)) throw new Error("Duplicate candle for " + pool.address + " at " + candle.time)
      state.candlesByTime.set(candle.time, candle)
      let bucket = buckets.get(candle.time)
      if (!bucket) buckets.set(candle.time, bucket = [])
      bucket.push({ candle, state })
    }
    if (!state.candlesByTime.size) uncovered++
  }
  const missing = spec.universe.poolAddresses?.filter(address => !addresses.has(address))
  return { buckets, selected, uncovered, missing }
}

export function runBacktest(spec: StrategySpec, input: readonly PoolSeries[], options?: { captureExposure?: boolean; timer?: {seconds:number; price:(address:string,time:number)=>number} }): Result {
  validateStrategy(spec)
  const { buckets, selected, uncovered, missing } = timestampBuckets(spec, input)
  const { initialCashUsd, start, end, interval } = spec
  const warnings: string[] = []
  const trades: Trade[] = []
  const positions = new Set<Trade>()
  const equity: Result["equity"] = []
  const exposure: Result["exposure"] = options?.captureExposure ? [] : undefined
  let cash = initialCashUsd
  let peak = cash
  let maxDrawdownPct = 0
  let missingLiquidity = false
  let pendingEntries = 0
  let noVolume = 0
  const buy = spec.entryFormula === undefined ? undefined : compileFormula(spec.entryFormula,"entry")
  const sell = spec.exitFormula === undefined ? undefined : exitBranches(compileFormula(spec.exitFormula,"exit"))
  const formula = buy || sell ? strategyFormulaContext(bucketHistory(buckets),interval,() => { missingLiquidity = true }) : undefined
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
  }
  markEquity(start)
  for (const time of [...buckets.keys()].sort((a, b) => a - b)) {
    const events = buckets.get(time)
    if (!events) throw new Error("Missing candle bucket at " + time)
    function close(state:State,candle:Pick<Candle,'open'|'time'>,reason:NonNullable<Trade['exitReason']>){
      if(!state.position)throw Error('Missing open position')
      const trade = state.position
      const order = fill(spec, state.impact, state.pool, candle, "sell", -trade.entry.cashDeltaUsd, trade)
      accountForFill(order)
      trade.exit = order
      trade.exitReason = reason
      trade.pnlUsd = order.cashDeltaUsd + trade.entry.cashDeltaUsd
      trade.pnlPct = 100 * trade.pnlUsd / -trade.entry.cashDeltaUsd
      delete trade.mark
      positions.delete(trade)
      delete state.position
    }
    const timer=options?.timer
    for(const {state,candle} of events){
      if(!state.position)continue
      if(state.impact?.last.volumeUsd===0){
        if(!state.exitAt && timer && state.position.entry.time+timer.seconds<time+interval){
          state.exitAt={time:state.position.entry.time+timer.seconds,reason:'timeStop'}
          execution.unfilledExits++
        }
        continue
      }
      if(state.exitAt){
        if(time>state.exitAt.time)execution.delayedExits++
        close(state,candle,state.exitAt.reason)
        execution.unfilledExits--
        delete state.exitAt
      }else if(timer && state.position.entry.time+timer.seconds===time)close(state,candle,'timeStop')
    }
    for (const { candle, state } of events) {
      if (state.entryAt === undefined) continue
      if (state.entryAt < time) execution.expiredEntries++
      const size = spec.sizePct === undefined ? spec.sizeUsd : (state.impact ? equity[equity.length-1].equityUsd : equityValue(true))*spec.sizePct/100
      const room = spec.maxPositions === undefined || positions.size < spec.maxPositions
      if (state.entryAt === time && !state.position) {
        if (!room) execution.positionRejectedEntries = (execution.positionRejectedEntries ?? 0) + 1
        else if (cash < size || size <= 0) execution.cashRejectedEntries++
      }
      if (state.entryAt === time && !state.position && cash >= size && room && size > 0) {
        const order = fill(spec, state.impact, state.pool, candle, "buy", size)
        accountForFill(order)
        const trade: Trade = {
          id: state.pool.address + ":" + time, pool: state.pool.address, entry: order,
          exit: null, exitReason: null, pnlUsd: 0, pnlPct: 0,
        }
        state.position = trade
        positions.add(trade)
        trades.push(trade)
      }
      delete state.entryAt
      pendingEntries--
    }
    if(timer)for(const {state} of events){
      if(!state.position)continue
      const due=state.position.entry.time+timer.seconds
      if(!state.exitAt && due>time && due<time+interval)close(state,{time:due,open:timer.price(state.pool.address,due)},'timeStop')
    }
    if (formula && sell) for (const {candle,state} of events) if (state.position) formula.mark(state.position,candle)
    for (const { candle, state } of events) {
      state.impact?.observe(candle, interval)
      const completedAt = time + interval
      const context = { candle, closeAt: (t: number) => state.candlesByTime.get(t)?.close, missingLiquidity: () => { missingLiquidity = true } }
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
      } else if (completedAt + interval <= end && entrySignal(spec, context,buy && formula ? () => formula.test(buy,state.pool.address,time) : undefined)) {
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
    maxDrawdownPct, equity, trades, ...(exposure?{exposure}:{}), warnings, execution, attribution: "Data by CoinGecko API",
  }
}
