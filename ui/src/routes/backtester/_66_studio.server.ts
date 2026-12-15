import {screen,ageMatches,browse,prior} from './_71_assets.server';
import {classification,facets,filterTags,source,type Facts} from './_68_classification.server';
import {membership} from './_67_volume.server';
import {env} from '$env/dynamic/private';
import {tradingLiveEnabled} from '$lib/_4_trading_live.server';
import {join} from 'node:path';
import {inflateSync} from 'node:zlib';
import type {Database} from 'bun:sqlite';
import type {Candle,Pool,PoolSeries,Result,StrategySpec} from '../../../../src';
import type {PoolChoice} from '../../../../src/_2_data/_1_pools';
import {FormInputError,MAX_FORM_POOLS,selectCatalog,type PoolFilters} from '../../../../src/_5_demo/_6_form';
import {batchSteps} from '../../../../src/_3_engine';
import {SHOWCASE_POOLS} from '../../../../src/_5_demo/_8_showcase';

export type Market=Facts & {category:string;icon_url:string|null;pool:string;mint:string;symbol:string;name:string;quote:string|null;dex:string;listing:string|null;
  created:number;volume:number|null;first_hour:number|null;first_day:number|null;first_five:number|null};
const sol='So11111111111111111111111111111111111111112';
const usdc='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const studioEnabled=()=>tradingLiveEnabled()&&!!env.TXLAB_TRADING_STATE_DIR;

export async function studio<T>(read:(db:Database,cutoff:number)=>T){
  const moduleName='bun:sqlite';
  const {Database}=await import(/* @vite-ignore */ moduleName) as typeof import('bun:sqlite');
  const db=new Database(join(env.TXLAB_TRADING_STATE_DIR!,'studio.sqlite'),{readonly:true});
  try {
    db.query('ATTACH DATABASE ? AS tags').run(join(env.TXLAB_TRADING_STATE_DIR!,'studio-tags.sqlite'));
    db.run('PRAGMA query_only=ON');
    const {cutoff}=db.query('SELECT cutoff FROM coverage').get() as {cutoff:number};
    return await read(db,cutoff);
  } finally {db.close()}
}

// Orca's SOL and USDC histories share a pool. Use the reverse mint as its picker key only.
export function choice(m:Market,end:number):PoolChoice & {category:string;pricePool:string;facts:ReturnType<typeof classification>}{
  const reverse=m.pool===SHOWCASE_POOLS[1]&&m.mint===usdc;
  const quoteMint=reverse?sol:SHOWCASE_POOLS.includes(m.pool)?usdc:m.quote??'';
  const symbol=m.mint===sol?'SOL':m.symbol.toUpperCase();
  const quote=quoteMint===sol?'SOL':quoteMint===usdc?'USDC':'USD';
  return {facts:classification(m,end),pricePool:m.pool,category:m.category,address:reverse?m.mint:m.pool,baseMint:m.mint,quoteMint,symbol,tokenName:m.name,
    label:symbol+' / '+quote,dex:m.dex,createdAt:m.created,reserveUsd:null,volume24hUsd:m.volume,
    status:m.listing==='inactive'?'dead':m.listing==='active'?'active':'unknown'};
}

export function searchStudio(query:string,page:number,newest:boolean,dead:boolean,params:URLSearchParams){
  if(params.has('basket'))return studio((db,cutoff)=>browse(db,cutoff,params));
  return studio((db,cutoff)=>{
    const sort=params.get('sort'),asc=params.get('asc')==='1';
    const requested=Number(params.get('end'));
    const end=Number.isSafeInteger(requested)&&requested>0?Math.min(requested,cutoff):cutoff;
    const age=params.get('age'),volume=params.get('volume'),categories=params.getAll('category');
    const order=sort==='symbol'?'symbol COLLATE NOCASE':sort==='createdAt'||(!sort&&newest)?'created':'volume';
    const direction=(order==='created'?!asc:asc)?'ASC':'DESC';
    const conditions=['(? OR listing IS NOT \'inactive\')'];
    const values:(string|number)[]=[Number(dead)];
    if(query){
      conditions.push('(instr(lower(symbol),lower(?)) OR instr(lower(name),lower(?)) OR instr(lower(kind||char(124)||sector||char(124)||platform),lower(?)) OR pool=? OR mint=? OR (lower(?)=\'sol\' AND mint=?))');
      values.push(query,query,query,query,query,query,sol);
    }
    if(age){
      conditions.push('created<?');values.push(end);
      conditions.push(age==='older'?'created<=?':'created>=?');
      values.push(end-(age==='older'?30:Number(age))*86400);
    }
    if(volume){conditions.push('volume>=?');values.push(Number(volume))}
    filterTags(categories,end,conditions,values);
    const groups=facets(db);
    const rows=db.query(`WITH candidates AS (
        SELECT *,row_number() OVER (PARTITION BY mint ORDER BY (created<?) DESC,volume DESC,pool) AS rank
        FROM ${source} WHERE ${conditions.join(' AND ')}
      ) SELECT *,count(*) OVER () AS total FROM candidates WHERE rank=1
      ORDER BY (created<?) DESC,(mint=? OR pool=? OR lower(symbol)=lower(?) OR (lower(?)='sol' AND mint=?)) DESC,
        ${order} ${direction} NULLS LAST,mint LIMIT 51 OFFSET ?`)
      .all(end,...values,end,query,query,query,query,sol,(page-1)*50) as (Market&{total:number})[];
    const date=new Date((cutoff-1)*1000).toISOString().slice(0,10);
    return {rows:rows.slice(0,50).map(m=>({...choice(m,end),iconUrl:m.icon_url??undefined})),scope:'Studio DB · '+date+' UTC',page,hasMore:rows.length>50,
      groups,categories:Object.values(groups).flat(),cutoff,total:rows.length?rows[0].total:0};
  });
}

export function candles(db:Database,m:Pick<Market,'pool'|'mint'|'created'>,s:Pick<StrategySpec,'start'|'end'|'interval'>){
  const windows=db.query('SELECT data FROM bars WHERE pool=? AND mint=? AND step=? AND start<? AND end>? ORDER BY rowid')
    .all(m.pool,m.mint,s.interval,s.end,s.start) as {data:Uint8Array}[];
  const result=new Map<number,Candle>();
  for(const window of windows){
    for(const [time,open,high,low,close,volumeUsd] of JSON.parse(inflateSync(window.data).toString())){
      if(time>=s.start&&time+s.interval<=s.end&&time+s.interval>m.created)
        result.set(time,{time,open,high,low,close,volumeUsd});
    }
  }
  return [...result.values()].sort((a,b)=>a.time-b.time);
}

function missingTradingDays(history:DataView,bars:readonly Candle[],start:number,end:number) {
  const day=86400,covered=new Set(bars.map(c=>Math.floor(c.time/day)*day));
  let count=0;
  // The volume at midnight describes the preceding completed UTC day.
  for(let i=history.byteLength-12;i>=0;i-=12){
    const t=history.getUint32(i,true)-day;
    if(t<start)break;
    if(t<end&&!covered.has(t)&&history.getFloat64(i+4,true)>0)count++;
  }
  return count;
}

export function basketStrategy(input:StrategySpec,pools:readonly Pool[],includeDead:boolean):StrategySpec {
  return {...input,universe:{includeDead,poolAddresses:pools.map(p=>p.address),
    minVolumeUsd:input.universe.minVolumeUsd,minLiquidityUsd:input.universe.minLiquidityUsd}};
}

export function studioRun(filters:PoolFilters,start:number,end:number,input?:StrategySpec,progress?:(percent:number)=>void){
  return studio(async(db,cutoff):Promise<{catalog:{scope:string;count:number;partial:boolean;missing:number;steps:number[];cutoff:number;ranges:{interval:number;start:number;disabled:boolean}[]};pools:Pool[];series:PoolSeries[];batched?:Result;observations?:number}>=>{
    const ranked=filters.volumeRank!==undefined;
    if(ranked&&(start%86400||end%86400||end>cutoff))throw new FormInputError('Use completed UTC days within Studio coverage.');
    const basket=filters.basket;
    const selection=basket?await screen(db,cutoff,start,end,basket):undefined;
    const members=ranked&&!basket?await membership(db,cutoff,start,end,filters.top!,filters.volumeRank==='daily',filters.cohort):undefined;
    const keys=filters.poolAddresses??filters.tokenMints;
    const ids=keys?.map(()=>'?').join(',');
    const where=filters.poolAddresses?'pool IN ('+ids+') OR mint IN ('+ids+')':keys?'mint IN ('+ids+')':'1';
    const params=filters.poolAddresses?[...filters.poolAddresses,...filters.poolAddresses]:keys??[];
    const lookup=members?db.query('SELECT * FROM '+source+' WHERE pool=? AND mint=?'):undefined;
    const markets=selection?selection.matches.map(m=>({...m,volume:prior(m,start)})):members?[...members].map(([pool,dates])=>{
      const first=dates.values().next().value!;
      return {...lookup!.get(pool,first.mint) as Market,volume:first.volume};
    }):db.query('SELECT * FROM '+source+' WHERE '+where+' ORDER BY volume DESC,mint,pool').all(...params) as Market[];
    const byKey=new Map(markets.map(m=>[choice(m,end).address,m]));
    const eligible=selectCatalog(markets.map(m=>choice(m,end)),{...filters,launchedBefore:Math.min(end,filters.launchedBefore??end)});
    const unique=new Map(eligible.map(p=>[p.baseMint,p]));
    const matches=filters.tokenMints?[...unique.values()]:eligible;
    const rows=selection?matches.map(p=>({...p,atEnd:!selection.selected.size||selection.selected.get(p.address)?.has(end-86400)})):members?matches.map(p=>{
      const dates=members.get(p.address)!;
      return {...p,firstRank:dates.keys().next().value!,rankDays:dates.size,atEnd:dates.has(end-86400)};
    }):matches.slice(0,MAX_FORM_POOLS+1);
    const chosen=rows.map(p=>byKey.get(p.address)!);
    const limit=240_000;
    const available=(step:number,from:number)=>{
      if(basket&&step===3600){
        return end-from<=30*86400&&chosen.some(m=>m.first_hour!==null&&m.first_hour<end&&
          candles(db,m,{start:from,end,interval:step}).length>0);
      }
      if(basket&&step===300&&chosen.length*(end-from)/step>limit)return false;
      if(ranked&&(!basket||step!==300))return step===86400||step===3600&&from>=cutoff-30*86400;
      let covered=false;
      for(const m of chosen){
        const first=step===300?m.first_five:step===3600?m.first_hour:m.first_day;
        if(first!==null&&first<end&&(step===86400||first<=Math.max(from,m.created))){
          covered=true;
          continue;
        }
        // An inactive asset outside its trading history must not force a coarser interval.
        if(m.listing==='inactive'&&!candles(db,m,{start:from,end,interval:86400}).length)continue;
        return false;
      }
      return covered;
    };
    const steps=[300,3600,86400].filter(step=>available(step,start));
    const days=chosen.flatMap(m=>m.first_day===null?[]:[m.first_day]);
    const ranges=[
      {interval:86400,start:Math.max(end-2400*86400,Math.min(end,...days))},
      {interval:3600,start:end-30*86400},
      {interval:300,start:end-86400}
    ].map(r=>({...r,disabled:end>cutoff||!available(r.interval,r.start)}));
    const catalog={ranges,scope:'Studio DB',count:matches.length,partial:false,missing:0,steps,cutoff};
    if(keys&&keys.length!==matches.length)throw new FormInputError('Some assets are unavailable for these dates or filters. Check Assets.');
    const duplicate=!ranked&&chosen.find((m,i)=>chosen.some((other,j)=>i!==j&&other.pool===m.pool));
    if(duplicate){
      const symbols=rows.filter((_,i)=>chosen[i].pool===duplicate.pool).map(p=>p.label.split(' / ')[0]).join(' and ');
      throw new FormInputError(symbols+' share the same pool. Remove one of them in Assets to run this backtest.');
    }
    if(!input||!rows.length||(!ranked&&rows.length>MAX_FORM_POOLS))return {catalog,pools:basket?rows.slice(0,100):rows,series:[]};
    if(end>cutoff)throw new FormInputError('Studio data ends on '+new Date((cutoff-1)*1000).toISOString().slice(0,10)+' UTC. Choose an earlier end date.');
    if(!steps.includes(input.interval))throw new FormInputError('Choose an available interval for these assets and dates.');
    if(input.universe.minLiquidityUsd||/\bliquidity\b/.test([input.entryFormula,input.exitFormula].join(' ')))
      throw new FormInputError('Historical liquidity is unavailable. Remove the liquidity condition.');
    const pools=rows.map((p,i)=>({...p,address:chosen[i].pool}));
    const marketsByAddress=new Map(pools.map((pool,i)=>[pool.address,chosen[i]]));
    const load=(pool:Pool)=>{
      const bars=candles(db,marketsByAddress.get(pool.address)!,input);
      if(selection&&basket){
        const dates=selection.selected.get(pool.address);
        for(const bar of bars){
          const at=bar.time+input.interval;
          bar.entryEligible=ageMatches({created:pool.createdAt},at,basket.age)&&
            (!basket.minimum&&!basket.percent||!!dates?.has(Math.floor(at/86400)*86400));
        }
      }else if(members){
        const dates=members.get(pool.address)!;
        for(const bar of bars)bar.entryEligible=dates.has(Math.floor((bar.time+input.interval)/86400)*86400);
      }
      return bars;
    };
    if(basket&&(input.interval===3600||input.interval===86400)&&pools.length>1&&!input.precision){
      const counts=new Map<string,number>();
      let gaps=0;
      const steps=batchSteps(basketStrategy(input,pools,filters.includeDead),pools,pool=>{
        const bars=load(pool),market=marketsByAddress.get(pool.address)!;
        counts.set(pool.address,bars.length);
        if(input.interval===3600&&'history' in market&&market.history instanceof DataView)gaps+=missingTradingDays(market.history,bars,start,end);
        return bars;
      });
      let next=steps.next(),last=-Infinity
      while(!next.done){
        if(progress&&performance.now()-last>=80){
          progress(next.value)
          last=performance.now()
          await new Promise(resolve=>setTimeout(resolve,0))
        }
        next=steps.next()
      }
      const {result,observations}=next.value
      if(gaps)result.warnings.push(gaps+' pool-day(s) reported trading volume but had no hourly candles.');
      return {catalog,pools,series:pools.map(pool=>({pool,candles:[],observations:counts.get(pool.address)})),batched:result,observations};
    }
    let observations=0;
    const series=pools.map(pool=>{
      const bars=load(pool);
      observations+=bars.length;
      if(observations>limit)throw new FormInputError(basket&&input.interval===86400
        ?'This daily run exceeds 240,000 candles. Choose 1 month (1h) for recent history, or narrow the daily selection.'
        :'More than 240,000 stored candles. Narrow the asset filters or shorten the period.');
      return {pool,candles:bars};
    });
    return {catalog,pools,series};
  });
}
