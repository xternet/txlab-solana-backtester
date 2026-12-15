import {expect, test} from 'bun:test'
import type {PoolSeries, StrategySpec} from '../src'
import {runBacktest, runBatchedBacktest, batchSteps} from '../src/_3_engine'
import {buyHold} from '../ui/src/routes/backtester/_62_benchmark'

for(const step of [3600,86400] as const){
function market(address:string,prices:(number|null)[]):PoolSeries {
  return {
    pool:{address,baseMint:address,quoteMint:'USDC',label:address,dex:'test',createdAt:step,status:'active'},
    candles:prices.flatMap((close,i)=>close===null?[]:[{
      time:(i+1)*step,open:close,high:close,low:close,close,volumeUsd:10_000+i*100,
      entryEligible:!(address==='A'&&i===2)
    }])
  }
}

test(step+'s batches preserve cross-market rules, cash, fills, and held positions',()=>{
  const series=[
    market('B',[2,4,7,9,null,3,7,2,7]),
    market('A',[3,5,8,2,8,10,6,9,10]),
    market('C',[null,null,null,null,null,null,null,null,null])
  ]
  const start=step,end=11*step
  const spec:StrategySpec={interval:step,start,end,sizeUsd:100,sizePct:100,initialCashUsd:100,maxPositions:1,
    feeBps:30,slippageBps:100,autoSlippage:true,universe:{includeDead:true},entry:[],exit:{},
    entryFormula:'rank(change(close, 1)) == 1 or close > max(lag(high, 1), 2)',
    exitFormula:'bars_held >= 2 or pnl_pct > lag(pnl_pct, 1)'}
  const expected=runBacktest(spec,series,{captureExposure:true})
  const loaded:string[]=[]
  const {result,observations}=runBatchedBacktest(spec,series.map(s=>s.pool),pool=>{
    loaded.push(pool.address)
    return series.find(s=>s.pool.address===pool.address)!.candles
  })
  const steps=batchSteps(spec,series.map(s=>s.pool),pool=>series.find(s=>s.pool.address===pool.address)!.candles)
  const progress:number[]=[]
  let next=steps.next()
  while(!next.done){progress.push(next.value);next=steps.next()}
  expect(progress).toEqual([...progress].sort((a,b)=>a-b))
  expect(progress.length).toBeGreaterThan(1)
  expect(next.value).toEqual({result,observations})
  const {benchmark,...trading}=result
  expect(trading).toEqual(expected)
  expect(expected.trades.length).toBeGreaterThan(1)
  expect(loaded).toEqual(['A','B','C'])
  expect(observations).toBe(17)
  const legacy=buyHold(series,result.equity,result.initialCashUsd,result.interval)
  benchmark!.forEach((value,i)=>expect(value).toBeCloseTo(legacy[i],10))
})
}
