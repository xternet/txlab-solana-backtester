import {env} from '$env/dynamic/private';
import {join} from 'node:path';
import {existsSync,readFileSync} from 'node:fs';
import {mkdir,rename,writeFile} from 'node:fs/promises';
import {tradingMarket} from '$lib/_4_trading_live.server';
import {studio,candles} from './_66_studio.server';
import {runBacktest,type Candle,type Pool,type PoolSeries,type StrategySpec} from '../../../../src';
import {requireAddress,SOLANA_POOLS} from '../../../../src/_2_data';
import {FormInputError} from '../../../../src/_5_demo/_6_form';
import {MissingDetail} from '../../../../src/_3_engine/_5_precision';

type Page={pool:Pool;step:300|1;start:number;end:number;file:string};
const day=86400;

function parse(raw:unknown,page:Page) {
  if(!Array.isArray(raw))throw new FormInputError('Missing CoinGecko price history.');
  const rows:Candle[]=[];
  const seen=new Set<number>();
  for(const row of raw){
    if(!Array.isArray(row)||row.length!==6||!row.every(Number.isFinite))throw new FormInputError('Invalid historical price data.');
    const [time,open,high,low,close,volumeUsd]=row;
    if(!Number.isSafeInteger(time)||time%page.step||time>=page.end||seen.has(time)||low<=0||high<Math.max(open,close)||low>Math.min(open,close)||volumeUsd<0)
      throw new FormInputError('Invalid historical candle for '+page.pool.label);
    seen.add(time);
    if(time>=page.start&&volumeUsd>0)rows.push({time,open,high,low,close,volumeUsd});
  }
  return rows;
}

async function download(page:Page){
  const source=await tradingMarket();
  if(!source)throw new FormInputError('CoinGecko history is unavailable.');
  const {pool,start,end,step,file}=page;
  const raw=await source.get(SOLANA_POOLS+'/'+requireAddress(pool.address)+'/ohlcv/'+(step===1?'second':'minute'),{
    aggregate:step===1?1:5,before_timestamp:end-1,limit:(end-start)/step,currency:'usd',
    token:requireAddress(pool.baseMint),include_empty_intervals:false,
  },Number.MAX_SAFE_INTEGER) as {data?:{attributes?:{ohlcv_list?:unknown}}};
  const rows=parse(raw?.data?.attributes?.ohlcv_list,page);
  if(!rows.length)throw new FormInputError('No '+(step===1?'1s':'5m')+' trading history for '+pool.label+' at '+new Date(start*1000).toISOString()+'. Try another period or Standard.');
  const tmp=file+'.'+crypto.randomUUID();
  await writeFile(tmp,JSON.stringify(rows));
  await rename(tmp,file);
}

// Plan first, using only Studio and completed cached pages. A provisional run with
// any missing page is never returned, replayed, or counted as a backtest result.
export async function preciseRun(spec:StrategySpec,series:PoolSeries[],request:Request){
  const dir=join(env.TXLAB_TRADING_STATE_DIR!,'fill-history-v1');
  const pages=new Map<string,Page>();
  const result=await studio(async db=>{
    const cached=new Map<string,Candle[]>();
    const local=new Map<string,Candle[]>();
    const provisional=new WeakSet<Candle>();
    try {
      return runBacktest(spec,series,{captureExposure:true,detail:(pool,start,step,parent)=>{
        if(provisional.has(parent))return [parent];
        const span=step===300?day:300;
        const from=Math.floor(start/span)*span;
        const key=[requireAddress(pool.address),requireAddress(pool.baseMint),step,from].join('-');
        const end=start+(step===300?spec.interval:300);
        const inside=(row:Candle)=>row.time>=start&&row.time<end&&row.volumeUsd>0;
        if(step===300){
          let rows=local.get(key);
          if(!rows){
            rows=candles(db,{pool:pool.address,mint:pool.baseMint,created:pool.createdAt},{start:from,end:from+day,interval:300});
            if(local.size>=256)local.clear();
            local.set(key,rows);
          }
          const found=rows.filter(inside);
          if(found.length)return found;
        }
        const file=join(dir,key+'.json');
        let rows=cached.get(key);
        if(!rows&&existsSync(file)){
          rows=JSON.parse(readFileSync(file,'utf8')) as Candle[];
          if(cached.size>=256)cached.clear();
          cached.set(key,rows);
        }
        if(rows)return rows.filter(inside);
        pages.set(key,{pool,start:from,end:from+span,step,file});
        if(pages.size>500)throw new FormInputError('Over 500 uncached windows. Narrow assets or dates, or use Standard.');
        provisional.add(parent);
        return [parent];
      }});
    }catch(error){
      if(error instanceof MissingDetail)throw new FormInputError(error.message);
      throw error;
    }
  });
  if(!pages.size)return {result};
  const five=[...pages.values()].filter(p=>p.step===300);
  const batch=five.length?five:[...pages.values()];
  const approved=Number(request.headers.get('x-fill-pages'));
  let fetched=0;
  if(Number(request.headers.get('x-fill-step'))===batch[0].step&&Number.isSafeInteger(approved)&&approved>0&&approved<=500){
    await mkdir(dir,{recursive:true});
    for(const page of batch.slice(0,Math.min(approved,5))){
      request.signal.throwIfAborted();
      await download(page);
      fetched++;
    }
  }
  return {estimate:{pages:batch.length,step:batch[0].step,fetched}};
}
// A row-level replay may fetch only the selected entry and exit windows.
export async function replayCandles(pool:Pool,start:number,end:number,step:300|1,signal:AbortSignal){
  const root=env.TXLAB_TRADING_STATE_DIR;
  if(!root)throw new FormInputError('Fill history storage is not configured.');
  const span=step===300?day:300;
  const dir=join(root,'fill-history-v1');
  const from=Math.floor(start/span)*span;
  const inside=(row:Candle)=>row.time>=start&&row.time+step<=end&&row.volumeUsd>0;
  if(end>from+span)throw new FormInputError('Replay window crosses its candle page.');
  if(step===300){
    const local=await studio(db=>candles(db,{pool:pool.address,mint:pool.baseMint,created:pool.createdAt},{start,end,interval:step}));
    const rows=local.filter(inside);
    if(rows.length)return rows;
  }
  const key=[requireAddress(pool.address),requireAddress(pool.baseMint),step,from].join('-');
  const file=join(dir,key+'.json');
  signal.throwIfAborted();
  if(!existsSync(file)){
    await mkdir(dir,{recursive:true});
    await download({pool,start:from,end:from+span,step,file});
  }
  signal.throwIfAborted();
  return (JSON.parse(readFileSync(file,'utf8')) as Candle[]).filter(inside);
}
