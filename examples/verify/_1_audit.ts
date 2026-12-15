import {strict as assert} from 'node:assert'
import {runBacktest, type PoolSeries, type StrategySpec} from '../../src'

// Three hourly bars, one completed signal and one round trip. USD prices are synthetic.
export function audit() {
  const hour=3600
  const pool={address:'example',dex:'synthetic',baseMint:'EXAMPLE',quoteMint:'USD',label:'Example / USD',
    createdAt:0,status:'dead' as const}
  const candles=[99,100,101].map((open,i)=>({
    time:(i+1)*hour, open, high:open, low:open, close:open, volumeUsd:1000
  }))
  const series:PoolSeries={pool,candles}
  const spec:StrategySpec={
    start:hour,end:4*hour,interval:3600,universe:{includeDead:true},
    initialCashUsd:100,sizeUsd:100,feeBps:30,slippageBps:100,
    entry:[{field:'closeUsd',op:'<',value:100}],exit:{maxHoldBars:1}
  }
  const gross=runBacktest({...spec,feeBps:0,slippageBps:0},[series])
  const net=runBacktest(spec,[series])
  const gap=runBacktest(spec,[{pool,candles:[candles[0],candles[2]]}])
  const activeOnly=runBacktest({...spec,universe:{includeDead:false}},[series])
  assert.equal(net.trades.length,1)
  const {entry,exit}=net.trades[0]
  assert(exit)
  assert.equal(entry.time,candles[1].time)
  assert.equal(exit.time,candles[2].time)
  const fee=spec.feeBps/10000, slip=spec.slippageBps/10000
  const ratio=candles[2].open/candles[1].open
  const proceeds=spec.sizeUsd*ratio*(1-slip)/(1+slip)*(1-fee)/(1+fee)
  assert(Math.abs(net.finalEquityUsd-proceeds)<1e-9)
  assert(Math.abs(gross.finalEquityUsd-spec.sizeUsd*ratio)<1e-9)
  assert.equal(activeOnly.trades.length,0)
  assert.equal(gap.trades.length,0)
  assert.equal(gap.execution.expiredEntries,1)
  return {ok:true,source:'synthetic',execution:'modeled',startingUsd:spec.initialCashUsd,
    grossUsd:gross.pnlUsd,netUsd:net.pnlUsd,finalUsd:net.finalEquityUsd,
    fills:[entry,exit],expiredOnGap:gap.execution.expiredEntries,tradesWhenInactiveExcluded:activeOnly.trades.length}
}
