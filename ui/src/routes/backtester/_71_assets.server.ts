import type {Database} from 'bun:sqlite';
import {basketRule,FormInputError,type Basket} from '../../../../src/_5_demo/_6_form';
import {source} from './_68_classification.server';

const day=86400,sol='So11111111111111111111111111111111111111112';
type Asset=import('./_68_classification.server').Market & {labels:string[];history:DataView};
async function index(db:Database){
  const tokens=new Map<string,Asset>(),pools=new Map<string,Asset>();
  // Choose the earliest known venue deterministically, without ranking by today's volume.
  const markets=db.query('SELECT markets.*,kind,sector,platform,graduated,history FROM '+source+' JOIN tags.volumes USING(mint,pool) ORDER BY created,pool,mint');
  for(const entry of markets.iterate()){
    const m=entry as Asset;
    if(m.mint===sol)m.symbol='SOL';
    if(tokens.has(m.mint)||pools.has(m.pool))continue;
    const types=m.kind?.split('|')??[];
    if(m.mint!==sol&&types.some(t=>['Stablecoin','Wrapped','Liquid staking'].includes(t)))continue;
    const labels=m.mint===sol?['Layer 1']:[...new Set([...types,...m.sector?.split('|')??[]].filter(x=>x!=='Unknown'))];
    m.labels=labels.length?labels:['Other'];
    const bytes=(entry as {history:Uint8Array}).history;
    m.history=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    tokens.set(m.mint,m);pools.set(m.pool,m);
  }
  return [...tokens.values()];
}
export function prior(m:Asset,at:number){
  const h=m.history;
  for(let i=h.byteLength-12;i>=0;i-=12){
    const t=h.getUint32(i,true);
    if(t===at)return h.getFloat64(i+4,true);
    if(t<at)break;
  }
  return null;
}
let cached:{cutoff:number;data:Promise<Asset[]>}|undefined;
export function ageMatches(m:{created:number},at:number,age:string){
  const seconds=at-m.created;
  if(seconds<0)return false;
  switch(age){
    case 'hour':return seconds<=3600;
    case 'day':return seconds<=day;
    case 'week':return seconds<=7*day;
    case 'month':return seconds<=30*day;
    case 'older':return seconds>=30*day;
    default:return true;
  }
}
export async function screen(db:Database,cutoff:number,start:number,end:number,b:Basket){
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<=0||start%day||end%day||start>=end||end-start>2400*day||end>cutoff)
    throw new FormInputError('Choose completed UTC days within Studio coverage.');
  const version=db.query('SELECT cutoff FROM tags.volume_version').get() as {cutoff:number};
  if(version.cutoff!==cutoff)throw new FormInputError('Updating historical volumes. Retry shortly.');
  if(cached?.cutoff!==cutoff){
    const data=index(db).catch(e=>{if(cached?.data===data)cached=undefined;throw e});
    cached={cutoff,data};
  }
  const counts=new Map<string,number>(),skip=new Set(b.except),query=b.search.trim().toLowerCase();
  const candidates:Asset[]=[];
  let total=0;
  for(const m of await cached.data){
    if(m.created>=end)continue;
    const graduated=m.platform==='Pump.fun'&&m.graduated!==null&&m.graduated<end;
    const asset=graduated?{...m,created:Math.max(m.created,m.graduated!),labels:[...m.labels,'Pump post-grad']}:m;
    total++;
    for(const label of asset.labels)counts.set(label,(counts.get(label)??0)+1);
    if(b.categories.length&&!asset.labels.some(x=>b.categories.includes(x)))continue;
    if(query&&![m.symbol,m.name,m.mint,m.pool,...asset.labels].some(x=>x?.toLowerCase().includes(query)))continue;
    if(!ageMatches(asset,Math.max(start,asset.created),b.age)&&!(b.age==='older'&&ageMatches(asset,end-1,b.age)))continue;
    candidates.push(asset);
  }
  // Keep one day's ranking in memory. Dates are stored as a byte per day per qualifying pool.
  const selected=new Map<string,{has:(date:number)=>boolean;days:Uint8Array}>();
  if(b.percent||b.minimum){
    const offsets=candidates.map(m=>m.history.byteLength-12);
    for(let date=end-day;date>=start;date-=day){
      const rows:{pool:string;volume:number}[]=[];
      candidates.forEach((m,i)=>{
        const h=m.history;
        while(offsets[i]>=0&&h.getUint32(offsets[i],true)>date)offsets[i]-=12;
        if(offsets[i]<0||h.getUint32(offsets[i],true)!==date||!ageMatches(m,date,b.age))return;
        const volume=h.getFloat64(offsets[i]+4,true);
        if(volume>=b.minimum)rows.push({pool:m.pool,volume});
      });
      if(b.percent)rows.sort((a,c)=>c.volume-a.volume||a.pool.localeCompare(c.pool));
      for(const row of b.percent?rows.slice(0,Math.ceil(rows.length*b.percent/100)):rows){
        let dates=selected.get(row.pool);
        if(!dates){
          const days=new Uint8Array((end-start)/day);
          dates={days,has:t=>!!days[(t-start)/day]};
          selected.set(row.pool,dates);
        }
        dates.days[(date-start)/day]=1;
      }
    }
  }
  const matches=b.percent||b.minimum?candidates.filter(m=>selected.has(m.pool)):candidates;
  return {matches:matches.filter(m=>!skip.has(m.pool)),selected,counts:[...counts].sort((a,c)=>c[1]-a[1]),total};
}
export async function browse(db:Database,cutoff:number,params:URLSearchParams){
  const start=Number(params.get('start')),end=Number(params.get('end'));
  const b=basketRule(JSON.parse(params.get('basket')!));
  const {matches,counts,total}=await screen(db,cutoff,start,end,b);
  const rows=matches.map(m=>({mint:m.mint,pool:m.pool,symbol:m.symbol.toUpperCase(),name:m.name,created:m.created,
    volume:m.volume,labels:m.labels,icon:m.icon_url,listing:m.listing}));
  return {rows,counts,total};
}
