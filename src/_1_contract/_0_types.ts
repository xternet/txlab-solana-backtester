import type { Interval, ReplayResult } from "txlab-kit/replay-contract"

export type Rule = {
  field: "closeUsd" | "returnPct" | "volumeUsd" | "liquidityUsd"
  op: ">" | ">=" | "<" | "<="
  value: number
  lookbackBars?: number
}
export type Universe = {
  poolAddresses?: string[]
  dexes?: string[]
  launchedAfter?: number
  launchedBefore?: number
  includeDead: boolean
  minVolumeUsd?: number
  minLiquidityUsd?: number
}
export type StrategySpec = {
  universe: Universe
  entry: Rule[]
  entryFormula?: string
  exitFormula?: string
  exit: { rules?: Rule[]; takeProfitPct?: number; stopLossPct?: number; maxHoldBars?: number }
  sizeUsd: number
  sizePct?: number
  maxPositions?: number
  initialCashUsd: number
  feeBps: number
  slippageBps: number
  autoSlippage?: boolean
  precision?: "precise" | "ultra"
  start: number
  end: number
  interval: Interval
}
export type Pool = {
  address: string; dex: string; baseMint: string; quoteMint: string; label: string
  createdAt: number
  status: "active" | "illiquid" | "dead" | "unknown"
}
export type Candle = {
  time: number; open: number; high: number; low: number; close: number; volumeUsd: number
  entryEligible?: boolean // Universe membership at the next open, evaluated at this close.
  liquidityUsd?: number; quoteOpen?: number
}
export type PoolSeries = { pool: Pool; candles: Candle[]; observations?: number }
export type Fill = {
  id: string; pool: string; side: "buy" | "sell"; time: number
  priceUsd: number; referencePriceUsd: number; quantity: number
  feeUsd: number; cashDeltaUsd: number
}
export type Trade = {
  id: string; pool: string; entry: Fill; exit: Fill | null
  exitReason: "stopLoss" | "takeProfit" | "timeStop" | "signal" | null
  pnlUsd: number; pnlPct: number
  mark?: { time: number; priceUsd: number }
}
export type Result = {
  start: number; end: number; interval: Interval
  initialCashUsd: number; finalEquityUsd: number; pnlUsd: number; pnlPct: number
  maxDrawdownPct: number; equity: { time: number; equityUsd: number; drawdownPct: number }[]
  trades: Trade[]
  exposure?: { time: number; exposurePct: number }[]
  benchmark?: number[]
  warnings: string[]
  execution: {
    feesUsd: number; slippageUsd: number; fills: number
    expiredEntries: number; unfilledExits: number; delayedExits: number; cashRejectedEntries: number; positionRejectedEntries?: number
  }
  attribution: "Data by CoinGecko API"
  replay?: {
    correctedPnlUsd: number | null
    verifiedCoveragePct: number | null
    measuredFills: number
    counts: { verified: number; estimated: number; unsupported: number }
    fills: Record<string, ReplayResult>
  }
}
