import {SHOWCASE_POOLS} from '../../../../src/_5_demo/_8_showcase';
import type {Database} from 'bun:sqlite';
import {inflateSync} from 'node:zlib';
import {FormInputError,MAX_FORM_POOLS} from '../../../../src/_5_demo/_6_form';

const day=86400;
type Row={mint:string;pool:string;volume:number};
type Index=Map<number,Row[]>;
function leaders(rows:Row[]){
  const pools=new Set<string>(),mints=new Set<string>(),top:Row[]=[];
  rows.sort((a,b)=>b.volume-a.volume||a.mint.localeCompare(b.mint)||a.pool.localeCompare(b.pool));
  for(const row of rows){
    if(pools.has(row.pool)||mints.has(row.mint))continue;
    pools.add(row.pool);mints.add(row.mint);top.push(row);
    if(top.length===MAX_FORM_POOLS)break;
  }
  return top;
}

// A day is selectable only after its UTC close. Overlapping windows use the same last-row rule as candles().
async function build(db:Database,cutoff:number){
  const groups:Record<string,Index>={all:new Map(),post:new Map(),curve:new Map(),recent:new Map(),launch:new Map()};
  let graduated:number|null=null,launched:number|null=null,curve=false;
  function add(index:Index,date:number,row:Row){
    const rows=index.get(date)??[];
    rows.push(row);
    index.set(date,rows.length>=500?leaders(rows):rows);
  }
  let mint='',pool='',count=0;
  const volumes=new Map<number,number>();
  function flush(){
    for(const [date,volume] of volumes){
      if(!(volume>0))continue;
      const row={mint,pool,volume};
      add(groups.all,date,row);
      if(graduated!==null&&graduated<date){
        add(groups.post,date,row);
        if(date-graduated<=7*day)add(groups.recent,date,row);
      }else if(curve)add(groups.curve,date,row);
      if(launched!==null&&launched<date&&date-launched<=7*day)add(groups.launch,date,row);
    }
    volumes.clear();
  }
  const windows=db.query(`SELECT b.pool,b.mint,b.data,m.created,f.graduated,f.launched,f.curve FROM bars b INDEXED BY by_pool
    JOIN markets m ON b.pool=m.pool AND b.mint=m.mint LEFT JOIN tags.facts f ON f.pool=b.pool AND f.mint=b.mint WHERE b.step=86400 ORDER BY b.pool,b.mint,b.step,b.rowid`);
  for(const raw of windows.iterate()){
    const bar=raw as {pool:string;mint:string;data:Uint8Array;created:number;graduated:number|null;launched:number|null;curve:number};
    if(bar.pool===SHOWCASE_POOLS[1]&&bar.mint==='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')continue;
    if(bar.pool!==pool||bar.mint!==mint){flush();pool=bar.pool;mint=bar.mint;graduated=bar.graduated;launched=bar.launched;curve=!!bar.curve}
    for(const [time,,,,,volume] of JSON.parse(inflateSync(bar.data).toString())){
      if(time+day<=cutoff&&time+day>bar.created)volumes.set(time+day,volume);
    }
    if(++count%400===0)await new Promise(resolve=>setTimeout(resolve,0));
  }
  flush();
  for(const index of Object.values(groups))for(const [date,rows] of index)index.set(date,leaders(rows));
  return groups;
}
let cache:{cutoff:number;index:Promise<Record<string,Index>>}|undefined;
export async function membership(db:Database,cutoff:number,start:number,end:number,top:number,rolling:boolean,cohort='all'){
  if(!cache||cache.cutoff!==cutoff){
    const index=build(db,cutoff).catch(error=>{if(cache?.index===index)cache=undefined;throw error});
    cache={cutoff,index};
  }
  const index=await cache.index,days=index[cohort];
  const selected=new Map<string,Map<number,Row>>();
  for(let date=start;date<end;date+=day){
    const rows=days.get(rolling?date:start);
    if(!rows&&index.all.has(rolling?date:start))continue;
    if(!rows)throw new FormInputError('No previous-day volume for '+new Date(date*1000).toISOString().slice(0,10)+' UTC. Choose a later start.');
    for(const row of rows.slice(0,top)){
      const members=selected.get(row.pool)??new Map<number,Row>();
      members.set(date,row);
      selected.set(row.pool,members);
    }
  }
  if(!selected.size)throw new FormInputError('No matching launch history with prior-day volume for this period.');
  return selected;
}
