import type { Candle, Pool, StrategySpec, Trade } from "../_1_contract"
import { createFormulaEvaluator } from "./_2_formula"
import { exitBranches } from "./_2_formula/_2_exit"
import { Impact } from "./_4_fill"

export type Detail = (pool:Pool, start:number, step:300|1, parent:Candle) => Candle[]
export class MissingDetail extends Error {}
type Branches = ReturnType<typeof exitBranches>

export function precisionModel(spec:StrategySpec, detail:Detail|undefined, sell:Branches|undefined) {
  if (!spec.precision) return
  if (!detail) throw new MissingDetail("Fine candle data required for this execution mode.")
  const branches=sell?.filter(b=>b.reason==="stopLoss"||b.reason==="takeProfit")
  function threshold(price:number,trade:Trade) {
    const pnl=100*(price/trade.entry.priceUsd-1)
    if (branches) {
      const check=createFormulaEvaluator({interval:300,pools:()=>[],read:name=>name==="pnl_pct"?pnl:undefined})
      return branches.find(b=>check.test(b.node,trade.pool,0))?.reason
    }
    if (spec.exit.stopLossPct!==undefined && pnl<=-spec.exit.stopLossPct) return "stopLoss"
    if (spec.exit.takeProfitPct!==undefined && pnl>=spec.exit.takeProfitPct) return "takeProfit"
  }
  function bars(pool:Pool,candle:Candle,step:300|1) {
    const end=candle.time+(step===300?spec.interval:300)
    const rows=(spec.interval===300 && step===300?[candle]:detail!(pool,candle.time,step,candle))
      .filter(c=>c.time>=candle.time && c.time+step<=end && c.volumeUsd>0).sort((a,b)=>a.time-b.time)
    if (!rows.length) throw new MissingDetail("No traded "+(step===1?"1s":"5m")+" candles for "+pool.label+" at "+new Date(candle.time*1000).toISOString()+". Choose another period or Standard.")
    return rows
  }
  function refine(pool:Pool,five:Candle) {
    return spec.precision==="ultra"?bars(pool,five,1)[0]:five
  }
  return {
    open(pool:Pool,bar:Candle) { return refine(pool,bars(pool,bar,300)[0]) },
    stop(pool:Pool,bar:Candle,trade:Trade) {
      // The parent range only rules out impossible crossings. Only completed five-minute closes trigger.
      if (spec.interval<=300 || (!threshold(bar.high,trade)&&!threshold(bar.low,trade))) return
      const rows=bars(pool,bar,300)
      const impact=spec.autoSlippage?new Impact():undefined
      for (let i=0;i<rows.length;i++) {
        const c=rows[i]
        impact?.observe(c,300)
        if (c.time+300<=trade.entry.time || c.time+300>=bar.time+spec.interval) continue
        const reason=threshold(c.close,trade)
        if (reason) return {reason,time:c.time+300,impact,next:rows[i+1]?refine(pool,rows[i+1]):undefined}
      }
    },
  }
}
