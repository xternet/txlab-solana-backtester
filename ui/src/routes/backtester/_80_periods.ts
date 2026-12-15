import type {Change} from './_95_adjust';
import type {PoolSeries,Result,StrategySpec} from '../../../../src';
import {reportSummary} from '../../../../src/_5_demo/_7_report';

type Run=Omit<Result,'attribution'>;
export function combined(a:Run,b:Run,train:PoolSeries[],oos:PoolSeries[]){
 if(a.end!==b.start||a.interval!==b.interval||a.initialCashUsd!==b.initialCashUsd)
   throw Error('The runs need adjacent dates, equal starting cash and the same candle interval.');
 const pools=new Map(train.map(s=>[s.pool.address,s]));
 for(const s of oos){
   const prev=pools.get(s.pool.address);
   pools.set(s.pool.address,prev?{pool:s.pool,candles:prev.candles.concat(s.candles),
     observations:(prev.observations??prev.candles.length)+(s.observations??s.candles.length)}:s);
 }
 // Independent runs reset capital. Offset OOS equity by train P&L without rescaling actual fills.
 let peak=a.initialCashUsd,maxDrawdownPct=0;
 const equity=a.equity.concat(b.equity.slice(1)).map(point=>{
   const equityUsd=point.equityUsd+(point.time>a.end?a.pnlUsd:0);
   peak=Math.max(peak,equityUsd);
   const drawdownPct=100*(1-equityUsd/peak);
   maxDrawdownPct=Math.max(maxDrawdownPct,drawdownPct);
   return {time:point.time,equityUsd,drawdownPct};
 });
 const x=a.execution,y=b.execution;
 const execution={feesUsd:x.feesUsd+y.feesUsd,slippageUsd:x.slippageUsd+y.slippageUsd,fills:x.fills+y.fills,
   expiredEntries:x.expiredEntries+y.expiredEntries,unfilledExits:x.unfilledExits+y.unfilledExits,
   delayedExits:x.delayedExits+y.delayedExits,cashRejectedEntries:x.cashRejectedEntries+y.cashRejectedEntries,
   positionRejectedEntries:(x.positionRejectedEntries??0)+(y.positionRejectedEntries??0)};
 const pnlUsd=a.pnlUsd+b.pnlUsd;
 const bench=a.benchmark,bothBenchmark=bench&&b.benchmark?bench.concat(b.benchmark.slice(1).map(x=>x+bench.at(-1)!-a.initialCashUsd)):undefined;
 const result:Run={start:a.start,end:b.end,interval:a.interval,initialCashUsd:a.initialCashUsd,finalEquityUsd:a.initialCashUsd+pnlUsd,
   pnlUsd,pnlPct:100*pnlUsd/a.initialCashUsd,maxDrawdownPct,equity,execution,trades:a.trades.concat(b.trades),
   exposure:a.exposure&&b.exposure?a.exposure.slice(0,-1).concat(b.exposure):undefined,benchmark:bothBenchmark,warnings:a.warnings.concat(b.warnings)};
 return {result,series:[...pools.values()],summary:reportSummary(result)};
}

import type {FormDocument} from '../../../../src/_5_demo/_9_document';
export type ReportData={baseline?:Result;changes?:Record<string,Change>;fingerprint?:string;draft?:FormDocument;settingsKey?:string;panel?:Record<string,unknown>;catalog?:{scope:string};reserved?:{doc:FormDocument;end:number;outcome?:ReportData};result:Result;summary:ReturnType<typeof reportSummary>;inputs:{strategy:StrategySpec;filters:unknown;candles:PoolSeries[];lazyCandles?:boolean};replayMessage?:string;replayChecks?:{fillId:string;expectedOut:string;outputMint:string}[]};
export function bothReport(a:ReportData,b:ReportData):ReportData{
 const {result,series,summary}=combined(a.result,b.result,a.inputs.candles,b.inputs.candles);
 return {changes:{...a.changes,...b.changes},result:{...result,attribution:a.result.attribution},summary,catalog:a.catalog,
  inputs:{strategy:{...a.inputs.strategy,end:b.result.end},filters:a.inputs.filters,candles:series,lazyCandles:a.inputs.lazyCandles||b.inputs.lazyCandles}};
}
