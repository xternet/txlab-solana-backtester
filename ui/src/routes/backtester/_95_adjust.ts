import type {Fill,PoolSeries} from '../../../../src';
import type {NativeFillReceipt} from '../../../../src/_1_contract/_1_native_fill';
import {repriceTrades,type TradeReprice} from '../../../../src/_4_replay/_11_trade_reprice';
import {reportSummary} from '../../../../src/_5_demo/_7_report';
import type {ReportData} from './_80_periods';

export type Mode='second'|'svm';
export type Progress=(step:string)=>void;
export type Apply=(fill:Fill,mode:Mode,progress:Progress)=>Promise<void>;
export type Change={fill:Fill;original:Fill;proof?:NativeFillReceipt;delta:number};
export const dollars=(n:number)=>(n<0?'−':'+')+'$'+Math.abs(n).toFixed(4);

async function read(r:Response){
 const data=await r.json();
 if(!r.ok)throw Error(data.message);
 return data;
}
async function readReplay(response:Response,progress:Progress){
 if(!response.ok||!response.body||!response.headers.get('content-type')?.includes('application/x-ndjson'))return read(response);
 const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
 let buffer='';
 while(true){
   const {done,value}=await reader.read();
   if(done)throw Error('Replay interrupted. Results unchanged.');
   const lines=(buffer+value).split('\n');
   buffer=lines.pop()!;
   for(const line of lines){
     const event=JSON.parse(line);
     if(event.error)throw Error(event.error);
     if(event.result)return event.result;
     progress(event.step);
   }
 }
}
export async function adjust(data:ReportData,id:string,mode:Mode,url:string,progress:Progress):Promise<ReportData>{
 const base=data.baseline??data.result;
 const trade=base.trades.find(t=>t.entry.id===id||t.exit?.id===id);
 if(!trade)throw Error('This trade is no longer available.');
 const changes={...data.changes};
 const buy=trade.entry.id===id;
 if(buy&&trade.exit&&changes[trade.exit.id])throw Error('This sell has already been replayed. Start a new backtest to change its buy quantity.');
 const original=buy?trade.entry:trade.exit!;
 const row=data.inputs.candles.find(s=>s.pool.address===trade.pool)!;
 const mint=row.pool.baseMint,interval=base.interval;
 let inputs=data.inputs;
 const current=buy?original:data.result.trades.find(t=>t.id===trade.id)!.exit!;
 const measured=await readReplay(await fetch(url+'?mode=fill',{method:'POST',headers:{'content-type':'application/json',accept:'application/x-ndjson'},
   body:JSON.stringify({fill:current,mint,interval,mode})}),progress);
 if(mode==='svm'&&!measured.proof&&measured.fallback!=='second')throw Error('SVM receipt missing.');
 progress(measured.fallback?'fallback':'report');
 const price=measured.price*current.priceUsd/current.referencePriceUsd;
 const value=measured.proof?measured.value:buy?-current.cashDeltaUsd-current.feeUsd:price*current.quantity;
 const quantity=measured.proof?measured.quantity:buy?value/price:current.quantity;
 const feeUsd=measured.proof?measured.feeUsd:value*inputs.strategy.feeBps/10000;
 const fill={...original,quantity,feeUsd,time:measured.time,priceUsd:value/quantity,
   referencePriceUsd:measured.price,cashDeltaUsd:(buy?-value:value)-feeUsd};
 changes[id]={original,fill,proof:measured.proof,delta:0};
 if(!row.candles.length){
   const q=new URLSearchParams({mode:'pool',interval:String(interval),pool:trade.pool,mint,start:String(base.start),end:String(base.end)});
   const candles=await read(await fetch(url+'?'+q));
   inputs={...inputs,candles:inputs.candles.map((s:PoolSeries)=>s===row?{...row,candles}:s)};
 }
 const patches:TradeReprice[]=[];
 for(const t of base.trades){
   const b=changes[t.entry.id],s=t.exit&&changes[t.exit.id];
   if(!b&&!s)continue;
   const entry=b?b.fill:t.entry;
   let exit=t.exit;
   if(s)exit=s.fill;
   else if(b&&exit){
     const scale=entry.quantity/exit.quantity;
     exit={...exit,quantity:entry.quantity,feeUsd:exit.feeUsd*scale,cashDeltaUsd:exit.cashDeltaUsd*scale};
   }
   patches.push({tradeId:t.id,entry,exit,sellDecimals:s?.proof?.inputDecimals});
 }
 const result=repriceTrades(base,inputs.candles,patches);
 if(changes[id])changes[id].delta=result.pnlUsd-data.result.pnlUsd;
 return {...data,inputs,changes,baseline:patches.length?base:undefined,result,summary:reportSummary(result),
   replayChecks:undefined,replayMessage:patches.length?'Fixed signals · '+dollars(result.pnlUsd-base.pnlUsd):undefined};
}
