import {test,expect} from 'bun:test'
import {markets,runSample,sampleStrategy} from '../ui/src/routes/backtester/_40_sample/_1_provider'
import {combined} from '../ui/src/routes/backtester/_80_periods'
test('combined preserves independent fills and joins cash P&L once at the split',()=>{
 const split=sampleStrategy.end-6*86400
 const assets=markets.map(m=>m.pool.address)
 const a=runSample({...sampleStrategy,end:split},assets)
 const b=runSample({...sampleStrategy,start:split},assets)
 const {result:r,series}=combined(a.result,b.result,a.series,b.series)
 expect(r.equity.filter(e=>e.time===split)).toHaveLength(1)
 expect(r.equity.at(-1)?.equityUsd).toBeCloseTo(a.result.finalEquityUsd+b.result.pnlUsd,8)
 expect(r.trades).toEqual([...a.result.trades,...b.result.trades])
 expect(r.execution.fills).toBe(a.result.execution.fills+b.result.execution.fills)
 expect(new Set(r.trades.map(t=>t.id)).size).toBe(r.trades.length)
 for(const s of series)expect(new Set(s.candles.map(c=>c.time)).size).toBe(s.candles.length)
 expect(r.maxDrawdownPct).toBeCloseTo(Math.max(...r.equity.map((p,i)=>100*(1-p.equityUsd/Math.max(...r.equity.slice(0,i+1).map(q=>q.equityUsd))))),8)
})
