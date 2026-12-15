import type { Candle, Pool, PoolSeries, StrategySpec, Trade } from "../_1_contract"
import type { PriceHistory } from "./_3_formula_context"
import { bucketHistory } from "./_3_formula_context"
import { Impact } from "./_4_fill"

export const lexical = (a: string,b: string) => a<b?-1:a>b?1:0
export type State = {
  pool: Pool
  impact?: Impact
  entryAt?: number
  position?: Trade
  exitAt?: { impact?:Impact; time: number; reason: NonNullable<Trade["exitReason"]> }
}
type Event<S=State> = {candle:Candle;state:S}
export type Timeline = {
  history: PriceHistory
  events: ()=>Iterable<[number,Event[]]>
  selected: number
  uncovered: number
  missing?: string[]
  observations: number
  holdAt?: (time:number)=>number
}

function selection(spec:StrategySpec,pools:readonly Pool[]) {
  const universe=spec.universe
  const filter=universe.poolAddresses?.length?new Set(universe.poolAddresses):undefined
  const addresses=new Set<string>()
  const selected:Pool[]=[]
  for(const pool of [...pools].sort((a,b)=>lexical(a.address,b.address))){
    if(addresses.has(pool.address))throw new Error("Duplicate pool "+pool.address)
    addresses.add(pool.address)
    if((universe.includeDead||pool.status!=="dead")&&(!filter||filter.has(pool.address))
      &&(!universe.dexes?.length||universe.dexes.includes(pool.dex))
      &&(universe.launchedAfter===undefined||pool.createdAt>=universe.launchedAfter)
      &&(universe.launchedBefore===undefined||pool.createdAt<universe.launchedBefore))selected.push(pool)
  }
  return {selected,missing:universe.poolAddresses?.filter(address=>!addresses.has(address))}
}

function inWindow(c:Candle,pool:Pool,spec:StrategySpec) {
  return !(c.time<spec.start||c.time+spec.interval>spec.end||c.time+spec.interval<=pool.createdAt)
}

function validateCandle(c:Candle,interval:number,address:string) {
  const positive=(n:number)=>Number.isFinite(n)&&n>0
  if(!Number.isSafeInteger(c.time)||c.time%interval!==0||![c.open,c.high,c.low,c.close].every(positive)
    ||c.high<Math.max(c.open,c.close)||c.low>Math.min(c.open,c.close)||!Number.isFinite(c.volumeUsd)||c.volumeUsd<0
    ||(c.liquidityUsd!==undefined&&(!Number.isFinite(c.liquidityUsd)||c.liquidityUsd<0)))
    throw new Error("Invalid candle for "+address+" at "+c.time)
}

export function seriesTimeline(spec:StrategySpec,input:readonly PoolSeries[]):Timeline {
  const {selected,missing}=selection(spec,input.map(row=>row.pool))
  const candlesByPool=new Map(input.map(row=>[row.pool.address,row.candles]))
  const buckets=new Map<number,Event<State&{candlesByTime:Map<number,Candle>}>[]>()
  let uncovered=0,observations=0
  for(const pool of selected){
    const state={pool,candlesByTime:new Map<number,Candle>(),impact:spec.autoSlippage?new Impact():undefined}
    for(const candle of candlesByPool.get(pool.address)!){
      if(!inWindow(candle,pool,spec))continue
      validateCandle(candle,spec.interval,pool.address)
      if(state.candlesByTime.has(candle.time))throw new Error("Duplicate candle for "+pool.address+" at "+candle.time)
      state.candlesByTime.set(candle.time,candle)
      let bucket=buckets.get(candle.time)
      if(!bucket){bucket=[];buckets.set(candle.time,bucket)}
      bucket.push({state,candle})
      observations++
    }
    if(!state.candlesByTime.size)uncovered++
  }
  return {history:bucketHistory(buckets),observations,uncovered,missing,selected:selected.length,
    *events(){for(const time of [...buckets.keys()].sort((a,b)=>a-b))yield [time,buckets.get(time)!]}}
}

const WIDTH=9
type Block={values:Float64Array;used:number}

function append(block:Block,index:number,c:Candle) {
  if(block.used===block.values.length){
    const values=new Float64Array(block.values.length*2)
    values.set(block.values)
    block.values=values
  }
  let i=block.used
  const v=block.values
  v[i++]=index
  v[i++]=c.open
  v[i++]=c.high
  v[i++]=c.low
  v[i++]=c.close
  v[i++]=c.volumeUsd
  v[i++]=c.liquidityUsd??NaN
  v[i++]=c.quoteOpen??NaN
  v[i++]=c.entryEligible===false?-1:c.entryEligible===true?1:0
  block.used=i
}

function unpack(block:Block,i:number,time:number):Candle {
  const v=block.values,liquidityUsd=v[i+6],quoteOpen=v[i+7],eligible=v[i+8]
  return {time,open:v[i+1],high:v[i+2],low:v[i+3],close:v[i+4],volumeUsd:v[i+5],
    liquidityUsd:Number.isNaN(liquidityUsd)?undefined:liquidityUsd,
    quoteOpen:Number.isNaN(quoteOpen)?undefined:quoteOpen,entryEligible:eligible===0?undefined:eligible>0}
}

export function* packedTimeline(spec:StrategySpec,pools:readonly Pool[],load:(pool:Pool)=>readonly Candle[]):Generator<number,Timeline> {
  const {selected,missing}=selection(spec,pools)
  const states:State[]=selected.map(pool=>({pool,impact:spec.autoSlippage?new Impact():undefined}))
  const ids=new Map(selected.map((pool,i)=>[pool.address,i]))
  const blocks=new Map<number,Block>(),holdChanges=new Map<number,number>()
  let uncovered=0,observations=0
  for(const [index,pool] of selected.entries()){
    if(index%64===0)yield Math.floor(50*index/selected.length)
    const candles=[...load(pool)].filter(c=>inWindow(c,pool,spec)).sort((a,b)=>a.time-b.time)
    if(!candles.length){uncovered++;continue}
    const open=candles[0].open
    let previousRatio=1,previousTime=-1
    for(const c of candles){
      validateCandle(c,spec.interval,pool.address)
      if(previousTime===c.time)throw new Error("Duplicate candle for "+pool.address+" at "+c.time)
      previousTime=c.time
      let block=blocks.get(c.time)
      if(!block){block={values:new Float64Array(WIDTH*8),used:0};blocks.set(c.time,block)}
      append(block,index,c)
      const ratio=c.close/open
      const at=c.time+spec.interval
      holdChanges.set(at,(holdChanges.get(at)??0)+(ratio-previousRatio))
      previousRatio=ratio
      observations++
    }
  }
  // Only the current hour is expanded into candle objects.
  const times=[...blocks.keys()].sort((a,b)=>a-b)
  let benchmark=spec.initialCashUsd
  const benchmarkAt=new Map<number,number>([[spec.start,benchmark]])
  for(const time of times){
    const at=time+spec.interval
    benchmark+=holdChanges.get(at)!*spec.initialCashUsd/selected.length
    benchmarkAt.set(at,benchmark)
  }
  benchmarkAt.set(spec.end,benchmark)
  const history:PriceHistory={
    pool:address=>{const index=ids.get(address);return index===undefined?undefined:selected[index]},
    bar:(address,time)=>{
      const index=ids.get(address),block=blocks.get(time)
      if(!block||index===undefined)return
      let lo=0,hi=block.used/WIDTH-1
      while(lo<=hi){
        const mid=Math.floor((lo+hi)/2),offset=mid*WIDTH
        const current=block.values[offset]
        if(current===index)return unpack(block,offset,time)
        if(current<index)lo=mid+1
        else hi=mid-1
      }
    },
    eligible:time=>{
      const block=blocks.get(time),addresses:string[]=[]
      if(block)for(let i=0;i<block.used;i+=WIDTH)
        if(block.values[i+8]!==-1)addresses.push(selected[block.values[i]].address)
      return addresses
    },
  }
  return {history,observations,uncovered,missing,selected:selected.length,holdAt:time=>benchmarkAt.get(time)!,
    *events(){
      for(const time of times){
        const block=blocks.get(time)!,batch:Event[]=[]
        for(let i=0;i<block.used;i+=WIDTH)batch.push({state:states[block.values[i]],candle:unpack(block,i,time)})
        yield [time,batch]
      }
    }}
}
