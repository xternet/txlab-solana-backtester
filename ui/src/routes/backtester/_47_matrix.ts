import {periods,type Period} from './_44_analytics';

const day=86400;
const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const stamp=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
type Cell={pct:number|null;partial:boolean;label:string};
type Row={label:string;cells:(Cell|null)[];start:number;end:number};
function median(values:number[]){
  if(!values.length)return null;
  values.sort((a,b)=>a-b);
  return (values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2;
}

export function matrix(run:Parameters<typeof periods>[0],period:Period){
  const daily=period==='Daily',monthly=period==='Monthly';
  const columns=monthly?months:daily?weekdays:['Week 1','Week 2','Week 3','Week 4','Week 5'];
  const headers=[monthly?'Year':daily?'Week of':'Month',...columns,monthly?'Annual':daily?'Week':'Combined'];
  const groups=new Map<number,Row>();
  const span=(from:number,to:number)=>stamp.formatRange(new Date(from*1000),new Date(to*1000-1));
  for(const {start,end,pct} of periods(run,period)){
    const midnight=Math.floor(start/day)*day;
    const weekday=(new Date(midnight*1000).getUTCDay()+6)%7;
    const monday=midnight-weekday*day;
    const date=new Date((daily||monthly?midnight:monday)*1000);
    const y=date.getUTCFullYear(),m=date.getUTCMonth();
    const first=Date.UTC(y,m,1)/1000;
    const key=daily?monday:monthly?Date.UTC(y,0,1)/1000:first;
    const column=daily?weekday:monthly?m:Math.floor((date.getUTCDate()-1)/7);
    const label=monthly?String(y):daily?stamp.format(monday*1000):months[m]+' '+y;
    let group=groups.get(key);
    if(!group){
      group={label,cells:Array(columns.length).fill(null),start,end};
      groups.set(key,group);
    }
    const from=daily?midnight:monthly?first:monday;
    const to=monthly?Date.UTC(y,m+1,1)/1000:from+(daily?1:7)*day;
    group.cells[column]={pct,partial:start!==from||end!==to,label:span(start,end)};
    group.end=end;
  }
  for(const [key,row] of groups){
    const first=new Date(key*1000);
    const next=Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,1)/1000;
    const firstMonday=(t:number)=>t+(8-new Date(t*1000).getUTCDay())%7*day;
    const from=daily||monthly?key:firstMonday(key);
    const to=daily?key+7*day:monthly?Date.UTC(first.getUTCFullYear()+1,0,1)/1000:firstMonday(next);
    let factor:number|null=1;
    for(const cell of row.cells){
      if(!cell)continue;
      if(cell.pct===null){factor=null;break;}
      factor*=1+cell.pct/100;
    }
    row.cells.push({pct:factor===null?null:100*(factor-1),partial:row.start!==from||row.end!==to,label:span(row.start,row.end)});
  }
  const rows=Array.from(groups.values());
  const medians=headers.slice(1).map((_,i)=>median(rows.flatMap(row=>{
    const cell=row.cells[i];
    return cell&&!cell.partial&&cell.pct!==null?[cell.pct]:[];
  })));
  const peak=rows.reduce((max,row)=>row.cells.slice(0,-1).reduce((n,c)=>c&&c.pct!==null?Math.max(n,Math.abs(c.pct)):n,max),0);
  return {headers,rows,medians,peak};
}

type Entry={entry:{time:number};exit:{time:number}|null;pnlPct:number;pnlUsd:number};
function summarize(entries:Entry[]){
  const count=entries.length;
  return {count,avg:count?entries.reduce((s,t)=>s+t.pnlPct,0)/count:null,
    median:median(entries.map(t=>t.pnlPct)),net:entries.reduce((s,t)=>s+t.pnlUsd,0)};
}

export function entryHours(trades:Entry[]){
  const groups=(n:number)=>Array.from({length:n},():Entry[]=>[]);
  const cells=groups(168),days=groups(7),hours=groups(24);
  const closed=trades.filter(t=>t.exit!==null);
  for(const t of closed){
    const date=new Date(t.entry.time*1000);
    const d=(date.getUTCDay()+6)%7,h=date.getUTCHours();
    cells[d*24+h].push(t);
    days[d].push(t);
    hours[h].push(t);
  }
  return {cells:cells.map(summarize),days:days.map(summarize),hours:hours.map(summarize),all:summarize(closed)};
}
