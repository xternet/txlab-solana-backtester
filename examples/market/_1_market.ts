import {runBacktest, type CoinGeckoSource, type Pool, type StrategySpec} from '../../src'
import {recentHourlyCandles} from '../../src/_2_data/_2_candles'

export async function market(source:CoinGeckoSource,end:number) {
  const hours=48, start=end-hours*3600
  const pool:Pool={
    address:'Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE',dex:'orca',label:'SOL / USDC',
    baseMint:'So11111111111111111111111111111111111111112',
    quoteMint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    // This example begins observing the pool at the window boundary.
    createdAt:start,status:'unknown'
  }
  const candles=await recentHourlyCandles(source,pool,end,hours,false)
  if(candles.length!==hours)throw Error('Expected 48 completed hourly candles. No result computed.')
  const spec:StrategySpec={
    start,end,interval:3600,initialCashUsd:1000,sizeUsd:100,feeBps:30,slippageBps:100,
    universe:{includeDead:true},entry:[],entryFormula:'change(close, 3) > 1',exit:{maxHoldBars:3}
  }
  const result=runBacktest(spec,[{pool,candles}])
  return {attribution:result.attribution,execution:'modeled',pool:pool.address,market:pool.label,
    start,end,bars:candles.length,strategy:spec,trades:result.trades.length,feesUsd:result.execution.feesUsd,
    pnlUsd:result.pnlUsd,drawdownPct:result.maxDrawdownPct,warnings:result.warnings}
}
