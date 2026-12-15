import { expect, test } from "bun:test"
import type { Candle, PoolSeries, StrategySpec } from "../_1_contract"
import { runBacktest } from "./_1_run"

function series(address: string, candles: [number, number, number][], status: PoolSeries["pool"]["status"] = "active"): PoolSeries {
  return {
    pool: { address, label: address, dex: "test", baseMint: address, quoteMint: "quote", createdAt: 0, status },
    candles: candles.map(([time, open, close]): Candle => ({
      time, open, close, high: Math.max(open, close), low: Math.min(open, close), volumeUsd: 99,
    })),
  }
}
function spec(overrides: Partial<StrategySpec> = {}): StrategySpec {
  return {
    universe: { includeDead: true }, entry: [{ field: "closeUsd", op: ">", value: 10 }],
    exit: { stopLossPct: 20 }, sizeUsd: 100, initialCashUsd: 100,
    feeBps: 100, slippageBps: 100, start: 60, end: 360, interval: 60, ...overrides,
  }
}

test("closed-bar entry/stop signal, adverse next opens, two-sided costs and drawdown", () => {
  const result = runBacktest(spec(), [series("A", [[60, 10, 11], [120, 20, 10], [180, 9, 50]])])
  const [trade] = result.trades
  expect(result.trades).toHaveLength(1)
  expect(trade.exitReason).toBe("stopLoss")
  expect(trade.entry.time).toBe(120)
  expect(trade.entry.priceUsd).toBeCloseTo(20.20)
  const quantity = (100 / 1.01) / 20.20
  expect(trade.entry.quantity).toBeCloseTo(quantity)
  expect(trade.exit?.time).toBe(180)
  expect(trade.exit?.priceUsd).toBeCloseTo(8.91)
  const proceeds = quantity * 8.91 * 0.99
  expect(result.finalEquityUsd).toBeCloseTo(proceeds)
  expect(result.pnlUsd).toBeCloseTo(proceeds - 100)
  expect(trade.pnlUsd).toBeCloseTo(result.pnlUsd)
  expect(result.maxDrawdownPct).toBeCloseTo(100 - proceeds)
  expect(result.execution.fills).toBe(2)
  expect(result.execution.feesUsd).toBeCloseTo((100 / 1.01 + quantity * 8.91) / 100, 10)
  expect(result.execution.slippageUsd).toBeCloseTo((20 * 0.01 + 9 * 0.01) * quantity, 10)
  expect(result.equity.map(point => point.time)).toEqual([60, 120, 180, 240, 360])
})

test("missing entry bar expires while exits wait, and an exact lookback never jumps a gap", () => {
  const bars = series("A", [[60, 8, 11], [180, 5, 5], [240, 5, 6], [300, 6, 6]])
  expect(runBacktest(spec(), [bars]).trades).toHaveLength(0)
  expect(runBacktest(spec(), [series("B", [[60, 11, 11]])]).warnings.join(" ")).toContain("expired")
  const rule = { field: "returnPct", op: "<", value: -10, lookbackBars: 1 } as const
  expect(runBacktest(spec({ entry: [rule] }), [bars]).trades).toHaveLength(0)
  const exits = runBacktest(spec(), [series("A", [[60, 8, 11], [120, 10, 5], [300, 3, 5]])])
  expect(exits.trades[0].exit?.time).toBe(300)
  expect(exits.warnings.join(" ")).toContain("delayed")
  expect(exits.execution.delayedExits).toBe(1)
  expect(exits.execution.unfilledExits).toBe(0)
})

test("stable cash priority, exit before entry, and terminal marks without liquidation", () => {
  const a = series("A", [[60, 11, 11], [120, 11, 5], [180, 8, 9]])
  const b = series("B", [[60, 10, 11], [120, 10, 11], [180, 10, 20]])
  const input = spec({ initialCashUsd: 150, feeBps: 0, slippageBps: 0 })
  const result = runBacktest(input, [b, a])
  expect(result).toEqual(runBacktest(input, [a, b]))
  expect(result.trades.map(t => [t.pool, t.entry.time, t.exit?.time])).toEqual([["A", 120, 180], ["B", 180, undefined]])
  expect(result.trades[1].mark).toEqual({ time: 240, priceUsd: 20 })
  expect(result.execution.cashRejectedEntries).toBe(1)
  expect(result.warnings.join(" ")).toContain("stale")
})

test("dead-pool policy is explicit and unavailable historical liquidity cannot match", () => {
  const dead = series("D", [[60, 11, 11], [120, 11, 11]], "dead")
  expect(runBacktest(spec(), [dead]).trades).toHaveLength(1)
  expect(runBacktest(spec({ universe: { includeDead: false } }), [dead]).trades).toHaveLength(0)
  const result = runBacktest(spec({ universe: { includeDead: true, minLiquidityUsd: 0 } }), [dead])
  expect(result.trades).toHaveLength(0)
  expect(result.warnings.join(" ")).toContain("Historical liquidity")
})

test("bars outside or overlapping the window cannot fill, and bad strategy values are rejected", () => {
  const a = series("A", [[60, 11, 11], [120, 11, 11], [180, 11, 100]])
  const result = runBacktest(spec({ end: 200 }), [a])
  expect(result.trades[0].mark).toEqual({ time: 180, priceUsd: 11 })
  expect(() => runBacktest(spec({ initialCashUsd: NaN }), [a])).toThrow("initialCashUsd")
  expect(() => runBacktest(spec({ entry: [{ field: "returnPct", op: ">", value: 1 }] }), [a])).toThrow("lookbackBars")
  expect(() => runBacktest(spec(), [{ ...a, candles: [...a.candles, a.candles[0]] }])).toThrow("Duplicate")
})

test("no observed candles and no triggered signals remain distinct", () => {
  const absent = runBacktest(spec(), [series("A", [])])
  expect(absent.warnings).toContain("1 selected pool(s) had no complete candles in the requested window.")
  const flat = runBacktest(spec(), [series("A", [[60, 9, 9], [120, 9, 9]])])
  expect(flat.trades).toEqual([])
  expect(flat.pnlUsd).toBe(0)
  expect(flat.warnings).toEqual([])
})

test("missing entry and exit candles are counted separately from executed fills", () => {
  const absentEntry = series("A", [[60, 11, 11]])
  const absentExit = series("B", [[60, 11, 11], [120, 11, 5]])
  const result = runBacktest(spec(), [absentEntry, absentExit])
  expect(result.execution).toMatchObject({
    fills: 1, expiredEntries: 1, unfilledExits: 1, delayedExits: 0, cashRejectedEntries: 0,
  })
  expect(result.trades[0].exit).toBeNull()
  expect(result.warnings.join(" ")).toContain("could not fill within the window")
  expect(runBacktest(spec({ end: 180 }), [absentExit]).execution.unfilledExits).toBe(0)
})

test("Auto locks both sides before the next open, even across a delayed sell", () => {
  const market = series("A", [[60,10,11],[120,20,10],[240,9,50]])
  const strategy = spec({autoSlippage:true})
  const result = runBacktest(strategy,[market])
  const buy = .5*Math.log(1.1)/Math.sqrt(4*Math.log(2))*Math.sqrt(100/99)
  const quantity = 100/1.01/(20*(1+buy))
  const sell = .5*Math.hypot(Math.log(1.1),Math.log(2))/Math.sqrt(8*Math.log(2))*Math.sqrt(quantity*10/99)
  expect(result.trades[0].entry.quantity).toBeCloseTo(quantity,10)
  expect(result.finalEquityUsd).toBeCloseTo(quantity*9*(1-sell)*.99,10)
  expect(result.execution.delayedExits).toBe(1)
  expect(result.execution.slippageUsd).toBeCloseTo(quantity*(20*buy+9*sell),10)
  market.candles[2].volumeUsd = .01
  market.candles[2].high = 5000
  expect(runBacktest(strategy,[market]).trades).toEqual(result.trades)
})

test("Auto ignores stale ranges and limits the lookback to six completed candles", () => {
  for (const gap of [true,false]) {
    const market = series("A",[[60,1,10], ...Array.from({length:6},(_,i):[number,number,number]=>[120+i*60,10,10]),[480,10,11],[540,10,10]])
    if (gap) market.candles.splice(2,5)
    market.candles[1].high=200
    const trade = runBacktest(spec({end:600,autoSlippage:true}),[market]).trades[0]
    expect(trade.entry.priceUsd).toBeCloseTo(10*(1+.5*Math.log(1.1)*Math.sqrt(100/(99*(gap?1:6)*4*Math.log(2)))),10)
  }
})

test("Auto skips unpriceable entries and retries pending sells without negative proceeds", () => {
  const market=series("A",[[60,10,11],[120,20,10],[180,10,22],[240,9,10]])
  market.candles[1].volumeUsd=0
  market.candles[2].volumeUsd=.001
  const strategy=spec({autoSlippage:true})
  const result=runBacktest(strategy,[market])
  expect(result.trades[0].exit?.time).toBe(240)
  expect(result.finalEquityUsd).toBe(0)
  market.candles[0].volumeUsd=0
  expect(runBacktest(strategy,[market]).trades[0]?.entry.time).not.toBe(120)
  expect(()=>runBacktest({...strategy,autoSlippage:"true"} as unknown as StrategySpec,[market])).toThrow()
})

test("precision keeps hourly signals and resolves both fills around an intrahour stop", () => {
  const market=series("A",[[3600,10,11],[7200,10,10],[10800,10,10]])
  market.candles[1].low=7
  const windows=series("A",[[7500,10,7],[8100,8,10]]).candles
  const base=spec({interval:3600,start:3600,end:14400,exitFormula:"pnl_pct <= -20 or pnl_pct >= 10"})
  expect(runBacktest(base,[market]).trades[0].exit).toBeNull()
  for (const precision of ["precise","ultra"] as const) {
    const delta=precision==="ultra"?7:0
    const result=runBacktest({...base,precision},[market],{detail:(pool,start,step)=>
      step===300?windows:[{...windows[0],time:start+7,open:start===7500?10:8}]})
    expect(result.trades[0].entry.time).toBe(7500+delta)
    expect(result.trades[0].exit?.time).toBe(8100+delta)
    expect(result.trades[0].exit?.priceUsd).toBeCloseTo(7.92)
    expect(result.trades[0].exitReason).toBe("stopLoss")
    expect(result.interval).toBe(3600)
  }
  expect(()=>runBacktest({...base,precision:"ultra"},[market])).toThrow()
  expect(()=>runBacktest({...base,precision:"precise"},[market],{detail:()=>[]})).toThrow()
})
