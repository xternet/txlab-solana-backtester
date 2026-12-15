import { INTERVALS, type Candle, type Rule, type StrategySpec, type Trade } from "../_1_contract"

function requireNumber(value: number, name: string, test: (x: number) => boolean) {
  if (!Number.isFinite(value) || !test(value)) throw new Error("Invalid " + name)
}
const positive = (n: number) => n > 0
const nonnegative = (n: number) => n >= 0
const positiveInt = (n: number) => Number.isSafeInteger(n) && n > 0

function validateRules(rules: Rule[]) {
  if (!Array.isArray(rules)) throw new Error("Rules must be an array")
  for (const rule of rules) {
    if (!rule || !["closeUsd", "returnPct", "volumeUsd", "liquidityUsd"].includes(rule.field)
      || ![">", ">=", "<", "<="].includes(rule.op)) throw new Error("Invalid rule field or operator")
    requireNumber(rule.value, "rule value", () => true)
    if (rule.field === "returnPct") {
      if (rule.lookbackBars === undefined || !positiveInt(rule.lookbackBars)) throw new Error("Invalid returnPct lookbackBars")
    } else if (rule.lookbackBars !== undefined) throw new Error("lookbackBars applies only to returnPct")
  }
}

export function validateStrategy(spec: StrategySpec) {
  if (!spec || !spec.universe || !spec.exit || typeof spec.universe.includeDead !== "boolean") {
    throw new Error("Strategy needs universe, exit, and includeDead")
  }
  const { universe: u, exit } = spec
  if (!INTERVALS.includes(spec.interval) || !Number.isSafeInteger(spec.start) || !Number.isSafeInteger(spec.end)
    || spec.start < 0 || spec.end <= spec.start) throw new Error("Invalid strategy window or interval")
  requireNumber(spec.initialCashUsd, "initialCashUsd", positive)
  requireNumber(spec.sizeUsd, "sizeUsd", n => positive(n) && (spec.sizePct !== undefined || n <= spec.initialCashUsd))
  if (spec.sizePct !== undefined) requireNumber(spec.sizePct, "sizePct", n => positive(n) && n <= 100)
  if (spec.maxPositions !== undefined) requireNumber(spec.maxPositions, "maxPositions", n => positiveInt(n) && n <= 100)
  requireNumber(spec.feeBps, "feeBps", n => nonnegative(n) && n < 10000)
  if (spec.precision!==undefined && (!["precise","ultra"].includes(spec.precision) || spec.interval<300)) throw new Error("Invalid execution precision")
  if (spec.autoSlippage !== undefined && typeof spec.autoSlippage !== "boolean") throw new Error("Invalid autoSlippage")
  requireNumber(spec.slippageBps, "slippageBps", n => nonnegative(n) && n < 10000)
  for (const list of [u.poolAddresses, u.dexes]) {
    if (list !== undefined && (!Array.isArray(list) || list.some(x => typeof x !== "string" || !x.trim()))) {
      throw new Error("Invalid universe selectors")
    }
  }
  if (u.launchedAfter !== undefined) requireNumber(u.launchedAfter, "launchedAfter", Number.isSafeInteger)
  if (u.launchedBefore !== undefined) requireNumber(u.launchedBefore, "launchedBefore", Number.isSafeInteger)
  if (u.launchedAfter !== undefined && u.launchedBefore !== undefined && u.launchedAfter >= u.launchedBefore) throw new Error("Invalid launch window")
  if (u.minLiquidityUsd !== undefined) requireNumber(u.minLiquidityUsd, "minLiquidityUsd", nonnegative)
  if (u.minVolumeUsd !== undefined) requireNumber(u.minVolumeUsd, "minVolumeUsd", nonnegative)
  validateRules(spec.entry)
  if (exit.rules !== undefined) validateRules(exit.rules)
  if (exit.takeProfitPct !== undefined) requireNumber(exit.takeProfitPct, "takeProfitPct", positive)
  if (exit.stopLossPct !== undefined) requireNumber(exit.stopLossPct, "stopLossPct", n => positive(n) && n <= 100)
  if (exit.maxHoldBars !== undefined) requireNumber(exit.maxHoldBars, "maxHoldBars", positiveInt)
}

type Context = {
  candle: Candle
  closeAt: (time: number) => number | undefined
  missingLiquidity: () => void
}

function compare(value: number, rule: Rule): boolean {
  switch (rule.op) {
    case ">": return value > rule.value
    case ">=": return value >= rule.value
    case "<": return value < rule.value
    case "<=": return value <= rule.value
  }
}

function matches(rule: Rule, { candle, closeAt, missingLiquidity }: Context, interval: number) {
  switch (rule.field) {
    case "closeUsd": return compare(candle.close, rule)
    case "volumeUsd": return compare(candle.volumeUsd, rule)
    case "liquidityUsd":
      if (candle.liquidityUsd === undefined) {
        missingLiquidity()
        return false
      }
      return compare(candle.liquidityUsd, rule)
    case "returnPct": {
      if (rule.lookbackBars === undefined) throw new Error("Invalid returnPct lookbackBars")
      const prior = closeAt(candle.time - rule.lookbackBars * interval)
      return prior !== undefined && compare(100 * (candle.close / prior - 1), rule)
    }
  }
}

export function entrySignal(spec: StrategySpec, ctx: Context, formula?: () => boolean): boolean {
  const { candle } = ctx
  if (spec.universe.minVolumeUsd !== undefined && candle.volumeUsd < spec.universe.minVolumeUsd) return false
  if (spec.universe.minLiquidityUsd !== undefined) {
    if (candle.liquidityUsd === undefined) {
      ctx.missingLiquidity()
      return false
    }
    if (candle.liquidityUsd < spec.universe.minLiquidityUsd) return false
  }
  if (formula) return formula()
  return spec.entry.every(rule => matches(rule, ctx, spec.interval))
}

export function exitSignal(spec: StrategySpec, ctx: Context, trade: Trade): Trade["exitReason"] {
  const { exit, interval } = spec
  const pnl = 100 * (ctx.candle.close / trade.entry.priceUsd - 1)
  if (exit.stopLossPct !== undefined && pnl <= -exit.stopLossPct) return "stopLoss"
  if (exit.takeProfitPct !== undefined && pnl >= exit.takeProfitPct) return "takeProfit"
  if (exit.maxHoldBars !== undefined && (ctx.candle.time + interval - trade.entry.time) / interval >= exit.maxHoldBars) return "timeStop"
  if (exit.rules?.length && exit.rules.every(rule => matches(rule, ctx, interval))) return "signal"
  return null
}
