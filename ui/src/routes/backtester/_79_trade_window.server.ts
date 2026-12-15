import {json} from '@sveltejs/kit';
import {env} from '$env/dynamic/private';
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {studio,studioEnabled,candles} from './_66_studio.server';
import type {Candle} from '../../../../src';

const valid=(s:string|null):s is string=>!!s&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);

// Read one price chart from the saved snapshot.
export function studioPriceRequest(q:URLSearchParams){
  const mode=q.get('mode');
  if(mode==='pool'&&studioEnabled())return poolWindow(q);
  if(mode==='trade')return tradeWindow(q);
}

export async function poolWindow(q:URLSearchParams){
  const step=q.get('interval');
  if(step!==null&&step!=='3600'&&step!=='86400')return json({message:'Invalid price interval'},{status:400});
  const interval=step==='86400'?86400:3600;
  const pool=q.get('pool'),mint=q.get('mint'),start=Number(q.get('start')),end=Number(q.get('end'));
  if(!studioEnabled()||!valid(pool)||!valid(mint)||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||
    start<=0||start%interval||end%interval||start>=end||end-start>(interval===86400?2400:60)*86400)
    return json({message:'Invalid price window'},{status:400});
  return studio((db,cutoff)=>{
    const row=db.query('SELECT created FROM markets WHERE pool=? AND mint=?').get(pool,mint) as {created:number}|null;
    if(!row||end>cutoff)return json({message:'This price window is unavailable.'},{status:404});
    return json(candles(db,{pool,mint,created:row.created},{start,end,interval}));
  });
}

// Inspection never spends provider credits or alters the fill.
export async function tradeWindow(q:URLSearchParams){
  const pool=q.get('pool'),mint=q.get('mint'),at=Number(q.get('at')),end=Number(q.get('end'));
  if(!studioEnabled()||!valid(pool)||!valid(mint)||!Number.isSafeInteger(at)||!Number.isSafeInteger(end)||at<=0||at>=end||end>Date.now()/1000)
    return json({message:'Invalid price window'},{status:400});
  return studio(async db=>{
    const row=db.query('SELECT created FROM markets WHERE pool=? AND mint=?').get(pool,mint) as {created:number}|null;
    if(!row)return json(null);
    const history=(interval:number,span:number)=>{
      const list:Candle[]=[];
      for(let t=Math.floor((at-500*interval)/span)*span;t<Math.min(end,at+500*interval);t+=span){
        const path=join(env.TXLAB_TRADING_STATE_DIR!,'fill-history-v1',[pool,mint,interval,t].join('-')+'.json');
        if(existsSync(path))list.push(...JSON.parse(readFileSync(path,'utf8')));
      }
      return list.filter(c=>c.time>=at-500*interval&&c.time<at+500*interval&&c.time+interval<=end).sort((a,b)=>a.time-b.time);
    };
    for(const interval of [1,300,3600,86400] as const){
      const start=at-(interval===1?500:60)*interval;
      const until=Math.min(end,at+(interval===1?500:60)*interval);
      const bars=interval===1?history(1,300):candles(db,{pool,mint,created:row.created},{start,end:until,interval});
      if(interval===300&&!bars.some(c=>c.time===Math.floor(at/300)*300)){
        const stored=new Map(bars.map(c=>[c.time,c]));
        for(const c of history(300,86400))if(c.time>=start&&c.time<until)stored.set(c.time,c);
        bars.splice(0,bars.length,...[...stored.values()].sort((a,b)=>a.time-b.time));
      }
      if(bars.length>=2&&bars.some(c=>c.time===Math.floor(at/interval)*interval))return json({interval,bars});
    }
    return json(null);
  });
}
