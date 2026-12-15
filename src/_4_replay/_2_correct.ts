import type { Fill, ReplayResult, Result } from "../_1_contract"
import { groupKey, type PlannedFill } from "./_1_plan"

function positiveDecimal(value: string) {
  const number = Number(value)
  if (!/^(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(value) || !Number.isFinite(number) || number <= 0) {
    throw new Error("Invalid measured replay amount")
  }
  return number
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : sorted[middle - 1] / 2 + sorted[middle] / 2
}

export function attachReplay(result: Result, plan: readonly PlannedFill[], outcomes: readonly ReplayResult[]): Result {
  const picks = new Map(plan.map(row => [row.fill.id, row]))
  const submitted = new Map(outcomes.map(row => [row.fillId, row]))
  const candleFills = new Map(result.trades.flatMap(trade => trade.exit ? [trade.entry, trade.exit] : [trade.entry])
    .map(fill => [fill.id, fill]))
  if (picks.size !== plan.length || submitted.size !== outcomes.length) throw new Error("Duplicate replay plan or result fill")
  for (const row of plan) {
    const fill = candleFills.get(row.fill.id)
    if (!fill || fill.cashDeltaUsd !== row.fill.cashDeltaUsd || fill.quantity !== row.fill.quantity || fill.priceUsd !== row.fill.priceUsd) {
      throw new Error("Replay plan does not match the strategy fill " + row.fill.id)
    }
  }
  const measures = new Map<string, number>()
  const byGroup = new Map<string, { verified: number[]; estimated: number[] }>()
  for (const result of outcomes) {
    const pick = picks.get(result.fillId)
    if (!pick?.request) throw new Error("Replay result was not requested for " + result.fillId)
    if (result.status === "verified" && !result.actualOut) throw new Error("Verified replay output is missing")
    if (result.actualOut === undefined) continue
    if (!result.receipt?.trim() || (result.status === "verified" ? result.backend !== "svm-replay"
      : result.status !== "estimated" || result.backend !== "alchemy-sim")) {
      throw new Error("Invalid replay backend or receipt for " + result.fillId)
    }
    const ratio = positiveDecimal(result.actualOut) / positiveDecimal(pick.request.expectedOut)
    if (!Number.isFinite(ratio) || ratio <= 0) throw new Error("Invalid output ratio for " + result.fillId)
    measures.set(result.fillId, ratio)
    const key = groupKey(pick.fill)
    let group = byGroup.get(key)
    if (!group) byGroup.set(key, group = { verified: [], estimated: [] })
    group[result.status].push(ratio)
  }
  const calibration = new Map([...byGroup].map(([key, group]) => [key, median(group.verified.length ? group.verified : group.estimated)]))
  const counts = { verified: 0, estimated: 0, unsupported: 0 }
  const fills: Record<string, ReplayResult> = {}
  const ratioFor = (fill: Fill) => {
    const direct = measures.get(fill.id)
    const group = calibration.get(groupKey(fill))
    const source = submitted.get(fill.id)
    const reason = picks.get(fill.id)?.reason
    const extrapolation = group !== undefined ? "Same-pool/same-side correction estimated." : "No comparable measurement. Candle assumption retained."
    const row: ReplayResult = source?.actualOut !== undefined ? source : {
      fillId: fill.id, status: source?.status === "unsupported" ? "unsupported" : "estimated",
      ...(source?.backend === undefined ? {} : { backend: source.backend }),
      reason: [source?.reason, reason, extrapolation].filter(Boolean).join(" "),
    }
    counts[row.status]++
    fills[fill.id] = row
    if (direct !== undefined) return direct
    if (group !== undefined) return group
    return 1
  }
  let correctedPnlUsd = result.pnlUsd
  for (const trade of result.trades) {
    const buyRatio = ratioFor(trade.entry)
    if (!trade.exit && !trade.mark) throw new Error("Missing open trade mark " + trade.id)
    const exitValue = trade.exit ? trade.exit.cashDeltaUsd : trade.entry.quantity * trade.mark!.priceUsd
    const sellRatio = trade.exit ? ratioFor(trade.exit) : 1
    correctedPnlUsd += exitValue * (buyRatio * sellRatio - 1)
  }
  if (!Number.isFinite(correctedPnlUsd)) throw new Error("Corrected PnL overflow")
  return { ...result, replay: {
    correctedPnlUsd: measures.size ? correctedPnlUsd : null,
    verifiedCoveragePct: candleFills.size ? 100 * counts.verified / candleFills.size : null,
    measuredFills: measures.size,
    counts, fills,
  } }
}
