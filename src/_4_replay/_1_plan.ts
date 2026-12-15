import type { Fill, Interval, Pool, PoolSeries, ReplayRequest, Result } from "../_1_contract"

type Candidate = { id: string; result: Result }
type Caps = {
  topStrategies: number
  maxFills?: number
  includeNonProfitable?: boolean
  eligibleFill?: (fill: Fill) => boolean
}
export type Pick = { strategyId: string; fill: Fill; interval: Interval }
export type PlannedFill = Pick & ({ request: ReplayRequest; reason?: never } | { request?: never; reason: string })
export type SlotLookup = (time: number, interval: Interval) => number | undefined | Promise<number | undefined>

export type QuoteLookup = (pool: Pool, time: number, interval: Interval) => number | undefined | Promise<number | undefined>

const lexical = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0
export const groupKey = (fill: Fill) => fill.pool + ":" + fill.side

function orderedFills(result: Result, eligibleFill?: Caps["eligibleFill"]) {
  const seen = new Set<string>()
  const fills = result.trades.flatMap(trade => trade.exit ? [trade.entry, trade.exit] : [trade.entry])
    .filter(fill => eligibleFill === undefined || eligibleFill(fill))
    .sort((a, b) => a.time - b.time || lexical(a.id, b.id))
  const first: Fill[] = []
  const rest: Fill[] = []
  for (const fill of fills) {
    const key = groupKey(fill)
    if (seen.has(key)) rest.push(fill)
    else first.push(fill)
    seen.add(key)
  }
  return first.concat(rest)
}

export function selectReplayFills(candidates: readonly Candidate[], options: Caps): Pick[] {
  const { topStrategies, maxFills = Number.MAX_SAFE_INTEGER, includeNonProfitable = false, eligibleFill } = options
  if (![topStrategies, maxFills].every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error("Invalid replay selection caps")
  if (new Set(candidates.map(candidate => candidate.id)).size !== candidates.length) throw new Error("Duplicate strategy IDs")
  const ranked = candidates.filter(row => (includeNonProfitable || row.result.pnlPct > 0) && row.result.trades.length)
    .sort((a, b) => b.result.pnlPct - a.result.pnlPct || lexical(a.id, b.id)).slice(0, topStrategies)
    .map(row => ({ ...row, fills: orderedFills(row.result, eligibleFill) }))
  const picks: Pick[] = []
  for (let i = 0; picks.length < maxFills && ranked.some(row => i < row.fills.length); i++) {
    for (const row of ranked) {
      if (picks.length === maxFills) break
      if (row.fills[i]) picks.push({ strategyId: row.id, fill: row.fills[i], interval: row.result.interval })
    }
  }
  return picks
}

function decimal(n: number) {
  if (!Number.isFinite(n) || n <= 0) throw new Error("Invalid swap amount")
  const [mantissa, exponent] = n.toString().split("e")
  if (!exponent) return mantissa
  const [whole, fraction = ""] = mantissa.split(".")
  const digits = whole + fraction
  const point = whole.length + Number(exponent)
  if (point <= 0) return "0." + "0".repeat(-point) + digits
  if (point >= digits.length) return digits + "0".repeat(point - digits.length)
  return digits.slice(0, point) + "." + digits.slice(point)
}

export async function planReplay(picks: readonly Pick[], series: readonly PoolSeries[], locateSlot: SlotLookup,
  locateQuote?: QuoteLookup): Promise<PlannedFill[]> {
  const wanted = new Map<string, Set<number>>()
  for (const { fill } of picks) {
    const times = wanted.get(fill.pool)
    if (times) times.add(fill.time)
    else wanted.set(fill.pool, new Set([fill.time]))
  }
  const pools = new Map(series.map(row => [row.pool.address, row.pool]))
  const quoteOpens = new Map<string, number>()
  for (const row of series) {
    const times = wanted.get(row.pool.address)
    if (!times) continue
    for (const candle of row.candles) {
      if (times.has(candle.time) && candle.quoteOpen !== undefined && Number.isFinite(candle.quoteOpen) && candle.quoteOpen > 0) {
        quoteOpens.set(row.pool.address + ":" + candle.time, candle.quoteOpen)
      }
    }
  }
  const slots = new Map<string, number | undefined>()
  const plan: PlannedFill[] = []
  for (const pick of picks) {
    const { fill, interval } = pick
    const pool = pools.get(fill.pool)
    const quoteKey = fill.pool + ":" + fill.time
    let quoteOpen = quoteOpens.get(quoteKey)
    if (!pool || (quoteOpen === undefined && !locateQuote)) {
      plan.push({ ...pick, reason: "Historical pool or quote open not available." })
      continue
    }
    const timeKey = fill.time + ":" + interval
    if (!slots.has(timeKey)) slots.set(timeKey, await locateSlot(fill.time, interval))
    const slot = slots.get(timeKey)
    if (slot === undefined) {
      plan.push({ ...pick, reason: "No proven canonical slot at the candle open." })
      continue
    }
    if (!Number.isSafeInteger(slot) || slot < 0) throw new Error("Invalid resolved slot")
    if (quoteOpen === undefined && locateQuote) {
      quoteOpen = await locateQuote(pool, fill.time, interval)
      if (quoteOpen !== undefined && Number.isFinite(quoteOpen) && quoteOpen > 0) quoteOpens.set(quoteKey, quoteOpen)
    }
    if (quoteOpen === undefined || !Number.isFinite(quoteOpen) || quoteOpen <= 0) {
      plan.push({ ...pick, reason: "Historical quote open not available." })
      continue
    }
    const buy = fill.side === "buy"
    const quotePerUsd = quoteOpen / fill.referencePriceUsd
    plan.push({ ...pick, request: {
      fillId: fill.id, pool: pool.address, side: fill.side, time: fill.time, slot, interval,
      inputMint: buy ? pool.quoteMint : pool.baseMint, outputMint: buy ? pool.baseMint : pool.quoteMint,
      amountIn: decimal(buy ? -fill.cashDeltaUsd * quotePerUsd : fill.quantity),
      expectedOut: decimal(buy ? fill.quantity : fill.cashDeltaUsd * quotePerUsd),
    } })
  }
  return plan
}

// Match the stable, chronological row IDs in Trades before any display sorting.
export function replayIds(result: Result, selection: string) {
  const fills = result.trades.flatMap(t => t.exit ? [t.entry, t.exit] : [t.entry]).sort((a,b) => a.time - b.time)
  if (selection === "all") return new Set(fills.map(f => f.id))
  const ids = new Set<string>()
  for (const index of selection.split(",")) {
    const fill = fills[Number(index)]
    if (!/^\d+$/.test(index) || !fill || ids.has(fill.id)) throw new Error("Invalid replay selection")
    ids.add(fill.id)
  }
  return ids
}
