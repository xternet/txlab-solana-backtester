import type { Candle,Pool,Trade } from '../_1_contract';
import { DATA,POSITION,createFormulaEvaluator } from './_2_formula';

type PoolHistory = {pool:Pool;candlesByTime:Map<number,Candle>};
type Bucket = {candle:Candle;state:PoolHistory}[];
type Position = {id:string;entry_price:number;bars_held:number;peak_since_entry:number;pnl_pct:number};

export type PriceHistory = {
  bar: (pool:string,time:number)=>Candle|undefined;
  pool: (address:string)=>Pool|undefined;
  eligible: (time:number)=>readonly string[];
}

export function bucketHistory(buckets:Map<number,Bucket>):PriceHistory {
  const markets=new Map<string,PoolHistory>();
  for (const events of buckets.values()) for (const {state} of events) markets.set(state.pool.address,state);
  return {
    bar:(address,time)=>markets.get(address)?.candlesByTime.get(time),
    pool:address=>markets.get(address)?.pool,
    eligible:time=>buckets.get(time)?.filter(e=>e.candle.entryEligible!==false).map(e=>e.state.pool.address)??[],
  };
}

export function strategyFormulaContext(history:PriceHistory,interval:number,missingLiquidity:()=>void) {
  const active=new Map<string,Map<number,Position>>();
  const peaks=new WeakMap<Trade,number>();
  const engine=createFormulaEvaluator({interval,pools:history.eligible,read:(name,address,time,asOf)=>{
    const candle=history.bar(address,time);
    if (!candle) return undefined;
    if ((POSITION as readonly string[]).includes(name)) {
      const history=active.get(address), prior=history?.get(time), current=history?.get(asOf);
      if (!prior || !current || prior.id!==current.id) return undefined;
      return prior[name as Exclude<keyof Position,'id'>];
    }
    if (!(DATA as readonly string[]).includes(name)) throw new Error('Unknown strategy formula field');
    switch (name) {
      case 'volume':return candle.volumeUsd;
      case 'liquidity':if (candle.liquidityUsd===undefined) missingLiquidity();return candle.liquidityUsd;
      case 'age':return Math.max(0,(time+interval-history.pool(address)!.createdAt)/86400);
      case 'time':return time;
      case 'hour':return new Date(time*1000).getUTCHours();
      case 'weekday':return new Date(time*1000).getUTCDay();
      case 'open':case 'high':case 'low':case 'close':return candle[name];
      default:throw new Error('Unknown strategy formula field');
    }
  }});
  return {...engine,mark(trade:Trade,candle:Candle) {
    let history=active.get(trade.pool);
    if (!history) {history=new Map();active.set(trade.pool,history);}
    const top=Math.max(peaks.get(trade) ?? trade.entry.priceUsd,candle.high);
    peaks.set(trade,top);
    history.set(candle.time,{id:trade.id,entry_price:trade.entry.priceUsd,
      bars_held:Math.ceil((candle.time+interval-trade.entry.time)/interval),peak_since_entry:top,
      pnl_pct:100*(candle.close/trade.entry.priceUsd-1)});
  }};
}
