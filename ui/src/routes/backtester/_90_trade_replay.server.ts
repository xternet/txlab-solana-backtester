import {nativeRequest} from './_97_transaction.server';
import { tradingMarket } from '$lib/_4_trading_live.server';
import type { ReplayRequest } from '../../../../src/_1_contract';
import type { NativeFillReceipt } from '../../../../src/_1_contract/_1_native_fill';
import { FormInputError } from '../../../../src/_5_demo/_6_form';
import { ORCA_SOL_USDC, USDC, WSOL } from '../../../../src/_1_contract/_1_native_fill';
import { replayCandles } from './_73_precision.server';


function decimal(atoms:string,places:number){
  const text=atoms.padStart(places+1,'0');
  return places?text.slice(0,-places)+'.'+text.slice(-places):text;
}
function amount(n:number){
  if(!Number.isFinite(n)||n<=0)throw new FormInputError('Replay amount must be positive.');
  return n.toFixed(12);
}
async function receipt(input:ReplayRequest,signal:AbortSignal):Promise<NativeFillReceipt>{
  const data=await nativeRequest(input,signal) as NativeFillReceipt;
  const atoms=(value:unknown)=>typeof value==='string'&&/^(?:0|[1-9]\d{0,19})$/.test(value)&&BigInt(value)<(1n<<64n);
  const digest=(value:unknown)=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
  if(data.schema!=='txlab-native-fill/v1'||data.fillId!==input.fillId||data.slot!==input.slot||
    !Number.isSafeInteger(data.parentSlot)||data.parentSlot<0||data.parentSlot>=input.slot||
    data.inputMint!==input.inputMint||data.outputMint!==input.outputMint||
    ![data.inputDecimals,data.outputDecimals].every(n=>Number.isInteger(n)&&n>=0&&n<=18)||
    !atoms(data.inputAtoms)||data.inputAtoms==='0'||!atoms(data.outputAtoms)||data.outputAtoms==='0'||!atoms(data.feeLamports)||
    !digest(data.resultSha256)||!digest(data.transactionSha256))throw new FormInputError('The replay receipt does not match this fill.');
  const expected=input.amountIn.split('.');
  const expectedAtoms=BigInt(expected[0]+(expected[1]??'').slice(0,data.inputDecimals).padEnd(data.inputDecimals,'0'));
  if(BigInt(data.inputAtoms)!==expectedAtoms)throw new FormInputError('The credited replay used a different input amount.');
  return data;
}

import {json} from '@sveltejs/kit';
import {boundedBytes,parseBytes} from 'txlab-kit/wire';
import {fetchPoolQuoteOpen,type Fill,type Interval} from '../../../../src';
import {studio,candles,choice,type Market} from './_66_studio.server';
import {firstSlot} from './_94_slot.server';

let pending=false;
const cache=new Map<string,object>();
export function replayFill(request:Request){
 if(request.headers.get('accept')!=='application/x-ndjson')return executeFill(request);
 const encoder=new TextEncoder();
 let cancelled=false;
 const stream=new ReadableStream<Uint8Array>({
   async start(controller){
     const emit=(event:object)=>{if(!cancelled)controller.enqueue(encoder.encode(JSON.stringify(event)+'\n'))};
     const response=await executeFill(request,step=>emit({step}));
     const data=await response.json();
     emit(response.ok?{result:data}:{error:data.message});
     if(!cancelled)controller.close();
   },
   cancel(){cancelled=true}
 });
 return new Response(stream,{headers:{'content-type':'application/x-ndjson','cache-control':'no-store, no-transform'}});
}
async function executeFill(request:Request,progress?:(step:string)=>void){
 if(pending)return json({message:'Another fill is running. Please retry shortly.'},{status:429});
 pending=true;
 try{
  const body=parseBytes(await boundedBytes(request,4096)) as Record<string,unknown>;
  if(body.mode==='transaction')return json({message:'Only backtest fills are supported here.'},{status:403});
  const {fill,mint,interval,mode}=body as {fill:Fill;mint:string;interval:Interval;mode:string};
  const {time,side,quantity,cashDeltaUsd}=fill;
  const signal=request.signal;
  if(![300,3600,86400].includes(interval)||!Number.isSafeInteger(time)||!['buy','sell'].includes(side)||
    !['second','svm'].includes(mode)||!Number.isFinite(quantity)||quantity<=0||!Number.isFinite(cashDeltaUsd)||
    typeof fill.id!=='string'||fill.id.length>120)throw new FormInputError('Invalid fill.');
  const start=Math.floor(time/interval)*interval,end=start+interval;
  const pool=await studio((db,cutoff)=>{
    const m=db.query('SELECT * FROM markets WHERE pool=? AND mint=?').get(fill.pool,mint) as Market|null;
    if(!m||end>cutoff||!candles(db,m,{start,end,interval}).length)throw new FormInputError('This candle is outside the saved history.');
    return {...choice(m,end),address:m.pool};
  });
  const key=JSON.stringify([mode,interval,mint,fill]);
  const prior=cache.get(key);
  if(prior)return json(prior);
  const five=(await replayCandles(pool,start,end,300,signal)).sort((a,b)=>a.time-b.time).find(c=>c.time+300>time);
  if(!five)throw new FormInputError('No traded 5-minute candle in this window.');
  progress?.('second');
  const second=(await replayCandles(pool,Math.max(time,five.time),five.time+300,1,signal)).sort((a,b)=>a.time-b.time)[0];
  if(!second)throw new FormInputError('No traded second in this window.');
  const price=second.open;
  if(mode==='second')return json({price,time:second.time});
  // Only fall back after confirming a traded second inside the selected fill window.
  try{
    if(!['pumpswap','orca'].includes(pool.dex)&&pool.address!==ORCA_SOL_USDC)
      throw new FormInputError('Automatic SVM replay is unavailable for this pool.');
    progress?.('slot');
    const market=await tradingMarket();
    if(!market)throw new FormInputError('CoinGecko is unavailable.');
    const quote=await fetchPoolQuoteOpen(market,pool,second.time,1);
    if(!quote)throw new FormInputError('The historical quote conversion is missing.');
    const quoteUsd=price/quote,buy=side==='buy';
    const slot=await firstSlot(second.time,signal);
    let other=pool.quoteMint;
    if(!other){
      const raw=await market.get('/onchain/networks/solana/pools/'+pool.address,{},86400) as {data:{relationships:Record<string,{data:{id:string}}> } };
      const tokens=['base_token','quote_token'].map(k=>raw.data.relationships[k].data.id.replace(/^solana_/,''));
      if(!tokens.includes(mint)||tokens[0]===tokens[1])throw new FormInputError('Pool mints could not be verified.');
      other=tokens.find(x=>x!==mint)!;
    }
    let solUsd=mint===WSOL?price:other===WSOL?quoteUsd:undefined;
    if(!solUsd){
      const sol={...pool,address:ORCA_SOL_USDC,baseMint:WSOL,quoteMint:USDC,label:'SOL / USDC',createdAt:0};
      const start=Math.floor(second.time/300)*300;
      const marks=await replayCandles(sol,start,second.time+1,1,signal);
      solUsd=marks.sort((a,b)=>b.time-a.time)[0]?.open;
      if(!solUsd)throw new FormInputError('Historical SOL fee conversion unavailable.');
    }
    progress?.('svm');
    const proof=await receipt({fillId:fill.id,pool:pool.address,side,time:second.time,slot,interval:300,
      inputMint:buy?other:mint,outputMint:buy?mint:other,amountIn:amount(buy?-cashDeltaUsd/quoteUsd:quantity),
      expectedOut:amount(buy?quantity:quantity*quote)},signal);
    const input=Number(decimal(proof.inputAtoms,proof.inputDecimals)),output=Number(decimal(proof.outputAtoms,proof.outputDecimals));
    const result={price,time:second.time,proof,feeUsd:Number(proof.feeLamports)*1e-9*solUsd,
      quantity:buy?output:input,value:(buy?input:output)*quoteUsd};
    if(cache.size>=128)cache.delete(cache.keys().next().value!);
    cache.set(key,result);
    return json(result);
  }catch(issue){
    signal.throwIfAborted();
    console.warn('SVM replay unavailable, using 1s estimate',fill.id,second.time,issue instanceof Error?issue.message:issue);
    return json({price,time:second.time,fallback:'second'});
  }
 }catch(e){
  console.error('Selected fill replay failed',e instanceof Error?e.message:'Unknown error');
  return json({message:e instanceof FormInputError?e.message:'Could not verify historical data for this fill. Results unchanged.'},{status:422});
 }finally{pending=false}
}
