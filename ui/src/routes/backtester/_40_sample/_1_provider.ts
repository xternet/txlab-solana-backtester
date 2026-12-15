import type { Pool,PoolSeries,StrategySpec } from '../../../../../src/_1_contract';
import { runBacktest as precise } from '../../../../../src/_3_engine/_1_run';
import { runBacktest } from './_3_timed_run';
import { reportSummary } from '../../../../../src/_5_demo/_7_report';

const day=86400;
export const cutoff=Date.UTC(2026,11,12)/1000;
export const windows=[
  {label:'All (1d)',interval:86400,start:cutoff-365*day,description:'All history'},
  {label:'1 month (1h)',interval:3600,start:cutoff-30*day,description:'Last 30 days'},
  {label:'1 day (5m)',interval:300,start:cutoff-day,description:'Last complete UTC day, from midnight'},
] as const;
export type Range=typeof windows[number];

function market(symbol:string,lifecycle:string,price:number,phase:number,days:number,retired=0) {
  const pool:Pool={address:'sample:pool:'+symbol,dex:'synthetic',baseMint:'sample:mint:'+symbol,
    quoteMint:'sample:mint:USD',label:symbol+' / USD',createdAt:cutoff-days*day,status:retired?'dead':'active'};
  return {pool,price,phase,lifecycle,liquidity:price*10000+20000,until:cutoff-retired*day};
}
export const markets=[
  market('EMBER','Mature',62,0,365),
  market('LUMA','Newly graduated',0.054,2,7),
  market('TIDE','Inactive',4.8,4,90,4),
];
export const historyStart=Math.min(...markets.map(m=>m.pool.createdAt));
export function sampleAvailable(start:number,end:number,addresses:readonly string[]) {
  return start>=historyStart&&end<=cutoff&&markets.some(m=>addresses.includes(m.pool.address)&&m.pool.createdAt<end&&m.until>start);
}
type Market=typeof markets[number];
type Row=[time:number,open:number,high:number,low:number,close:number,volumeUsd:number];

// A continuous price path with extrema at 100-second knots. All resolutions
// aggregate the same path and per-second USD flow, including fill inspection.
function knot(m:Market,time:number) {
  const x=(time-cutoff)/300;
  return m.price*(1+0.18*Math.sin(x/390+m.phase)+0.06*Math.sin(x/31+m.phase)
    +0.025*Math.cos(x/4+m.phase)+0.006*Math.sin(x*5+m.phase));
}
function priceAt(m:Market,time:number) {
  const start=Math.floor(time/100)*100;
  const fraction=(time-start)/100;
  const a=knot(m,start);
  if(!fraction)return a;
  const b=knot(m,start+100);
  // Keep the smaller moves inside the two knot prices so OHLC stays exact.
  const second=time-cutoff+m.phase;
  const noise=0.36*Math.sin(second/4)+0.21*Math.sin(second*1.73)+0.18*Math.cos(second/9);
  const weight=fraction+fraction*(1-fraction)*noise;
  return a+(b-a)*weight;
}
function flow(m:Market,time:number) {
  return Math.round(30+18*Math.sin(Math.floor((time-cutoff)/300)/7+m.phase));
}
export function sampleSeries(m:Market,interval:1|300|3600|86400,start:number,end:number) {
  if(start%interval||end%interval||end>cutoff||start>=end)throw new Error('Invalid sample window');
  const rows:Row[]=[];
  for(let t=Math.max(start,m.pool.createdAt);t+interval<=Math.min(end,m.until);t+=interval) {
    const open=priceAt(m,t),close=priceAt(m,t+interval);
    let high=Math.max(open,close),low=Math.min(open,close),volume=0;
    for(let at=t+100;at<t+interval;at+=100){
      const price=knot(m,at);
      high=Math.max(high,price);
      low=Math.min(low,price);
    }
    for(let at=t;at<t+interval;at+=300)volume+=flow(m,at)*Math.min(300,interval);
    rows.push([t,open,high,low,close,volume]);
  }
  return {origin:'synthetic',mint:m.pool.baseMint,pool:m.pool,interval,start,end,
    liquidityUsd:m.liquidity,eligibleFrom:m.pool.createdAt,eligibleUntil:m.until,evidence:null,rows} as const;
}
export function asPoolSeries(data:ReturnType<typeof sampleSeries>):PoolSeries {
  return {pool:data.pool,candles:data.rows.map(([time,open,high,low,close,volumeUsd])=>({time,open,high,low,close,volumeUsd,liquidityUsd:data.liquidityUsd}))};
}
export const sampleStrategy:StrategySpec={
  start:windows[1].start,end:cutoff,interval:3600,universe:{includeDead:true,poolAddresses:markets.map(m=>m.pool.address)},
  initialCashUsd:1000,sizeUsd:100,feeBps:30,slippageBps:50,entry:[],exit:{},
  entryFormula:'change(close, 3) > 1',exitFormula:'pnl_pct >= 6 or pnl_pct <= -4',
};

const rows=markets.map(m=>({
  ...m.pool,tokenName:m.pool.status==='dead'?undefined:m.lifecycle,
  reserveUsd:m.until===cutoff?m.liquidity:0,
  volume24hUsd:sampleSeries(m,86400,cutoff-day,cutoff).rows.reduce((sum,row)=>sum+row[5],0),
}));
export async function sampleCatalog(){
  return {rows,scope:'Synthetic sample',count:rows.length,partial:false,missing:0};
}

export function runSample(strategy:StrategySpec,addresses:string[],seconds?:number) {
  const {start,end,interval}=strategy;
  if(interval!==300&&interval!==3600&&interval!==86400)throw new Error('Unsupported sample interval.');
  const series=markets.filter(m=>addresses.includes(m.pool.address))
    .map(m=>asPoolSeries(sampleSeries(m,interval,start,end))).filter(s=>s.candles.length);
  if(!series.length)throw new Error('Select a token with candles in this range.');
  if(seconds!==undefined&&(!Number.isSafeInteger(seconds)||seconds<1))throw Error('Set a positive duration in whole seconds.')
  const timer=seconds===undefined?undefined:{seconds,price:(address:string,time:number)=>{
    const market=markets.find(m=>m.pool.address===address);
    if(!market||time<market.pool.createdAt||time>=market.until)throw Error('No price at the exit time')
    return priceAt(market,time)
  }};
  if(strategy.precision&&timer)throw Error('Turn off the sample timer or use Standard precision.');
  const output=strategy.precision?precise(strategy,series,{captureExposure:true,detail:(pool,start,step)=>{
    const market=markets.find(m=>m.pool.address===pool.address);
    if(!market)throw Error('Missing sample market.');
    return asPoolSeries(sampleSeries(market,step,start,start+(step===1?1:interval))).candles;
  }}):runBacktest(strategy,series,{captureExposure:true,timer});
  const summary=reportSummary(output);
  const {attribution,...result}=output;
  return {origin:'synthetic',result,summary,series,strategy};
}
