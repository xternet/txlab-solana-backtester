import { expect, test } from 'bun:test'
import { repriceTrades } from '../_11_trade_reprice'
import type { Fill, PoolSeries, Result } from '../../_1_contract'

function fill(side: Fill['side'], time: number, price: number, quantity: number, fee: number): Fill {
  return { id: 'pool:' + time + ':' + side, pool: 'pool', side, time, priceUsd: price,
    referencePriceUsd: 10, quantity, feeUsd: fee, cashDeltaUsd: price * quantity * (side === 'buy' ? -1 : 1) - fee }
}
const entry = fill('buy', 300, 10, 4, 1)
const exit = fill('sell', 900, 12, 4, 1)
const trade = { id: 'pool:300', pool: 'pool', entry, exit, exitReason: 'signal' as const, pnlUsd: 6, pnlPct: 600 / 41 }
const equity = [100, 100, 103, 107, 106].map((equityUsd, i) => ({ time: i * 300, equityUsd, drawdownPct: 0 }))
const baseline: Result = { start: 0, end: 1200, interval: 300, initialCashUsd: 100, finalEquityUsd: 106, pnlUsd: 6,
  pnlPct: 6, warnings: [], maxDrawdownPct: 100/107, equity, trades: [trade], attribution: 'Data by CoinGecko API',
  exposure: equity.map(({ time, equityUsd }, i) => ({ time, exposurePct: i === 2 || i === 3 ? 100*(equityUsd-59)/equityUsd : 0 })),
  execution: { feesUsd: 2, slippageUsd: 8, fills: 2, expiredEntries: 0, unfilledExits: 0, delayedExits: 0, cashRejectedEntries: 0 } }
const candles = [11, 12].map((close, i) => ({ time: 300+i*300, open: close, close, high: close, low: close, volumeUsd: 500 }))
const series = [{ pool: { address: 'pool' }, candles }] as PoolSeries[]
const replayEntry = { ...fill('buy', 301, 12, 3.5, 0.1), id: entry.id }
const replayExit = { ...fill('sell', 902, 9, 3.5, 0.2), id: exit.id }

test('a measured trade changes book value, exposure, costs and realized P&L without changing the model', () => {
  const result = repriceTrades(baseline, series, [{ tradeId: trade.id, entry: replayEntry, exit: replayExit }])
  const cash = 100 - 42 - .1
  const final = cash + 31.5 - .2
  for (const [index, value] of [100, 100, cash + 38.5, cash + 42, final].entries())
    expect(result.equity[index].equityUsd).toBeCloseTo(value)
  expect(result.exposure![2].exposurePct).toBeCloseTo(100 * 38.5 / (cash + 38.5))
  expect(result.maxDrawdownPct).toBeCloseTo(100 * (1 - final/100))
  expect(result.trades[0].pnlUsd).toBeCloseTo(final - 100)
  expect(result.pnlUsd).toBeCloseTo(final - 100)
  expect(result.execution.feesUsd).toBeCloseTo(.3)
  expect(result.execution.slippageUsd).toBeCloseTo(10.5)
  expect(baseline.trades[0]).toBe(trade)
  expect(baseline.finalEquityUsd).toBe(106)
})

test('incomplete or misaligned legs cannot update a production report', () => {
  expect(() => repriceTrades(baseline, series, [{tradeId: trade.id, entry: replayEntry, exit: {...replayExit, quantity: 4}}])).toThrow()
  expect(() => repriceTrades(baseline, series, [{tradeId: trade.id, entry: replayEntry, exit: {...replayExit, time: 1200}}])).toThrow()
  expect(() => repriceTrades(baseline, [], [{tradeId: trade.id, entry: replayEntry, exit: replayExit}])).toThrow()
})

test('open buys revalue the final mark',()=>{
  const open={...trade,exit:null,exitReason:null,mark:{time:900,priceUsd:12},pnlUsd:7}
  const run={...baseline,trades:[open],equity:equity.slice(0,4),end:900}
  const result=repriceTrades(run,series,[{tradeId:open.id,entry:replayEntry,exit:null}])
  expect(result.finalEquityUsd).toBeCloseTo(99.9)
  expect(result.trades[0].pnlUsd).toBeCloseTo(-.1)
})

test('a sell can spend only whole token atoms at the archived mint precision',()=>{
  const units=4.12345656
  const modeled={...trade,entry:fill('buy',300,10,units,1),exit:fill('sell',900,12,units,1)}
  const run={...baseline,trades:[modeled]}
  const patch={tradeId:trade.id,entry:modeled.entry,exit:fill('sell',900,12,4.123456,1),sellDecimals:6}
  expect(repriceTrades(run,series,[patch]).trades[0].exit?.quantity).toBe(4.123456)
  expect(()=>repriceTrades(run,series,[{...patch,exit:fill('sell',900,12,4.123455,1)}])).toThrow()
})
