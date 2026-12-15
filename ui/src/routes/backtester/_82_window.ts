import type {Candle} from '../../../../src';

type Window={interval:number;bars:Candle[]};
export function joinWindows(a:Window,b:Window,buy:number,sell:number){
 const step=a.interval;
 if(step!==b.interval||!a.bars.length||!b.bars.length||a.bars.at(-1)!.time+step<b.bars[0].time)return;
 const bars=a.bars.concat(b.bars.filter(c=>c.time>a.bars.at(-1)!.time));
 const first=bars.findIndex(c=>c.time===Math.floor(buy/step)*step);
 const last=bars.findIndex(c=>c.time===Math.floor(sell/step)*step);
 if(first<0||last<first||last-first>240)return;
 return {interval:step,bars};
}

export function tradeRange(count:number,first:number,last:number){
 const span=last-first;
 const width=Math.min(count-1,Math.max(span+Math.min(24,Math.floor((count-span-1)/2)),Math.min(100,Math.floor(count*.45))));
 const from=Math.max(0,Math.min(count-1-width,Math.round((first+last-width)/2)));
 return {from,to:from+width};
}

export function windowRange(bars:Candle[],step:number,buy?:number,sell?:number){
 const index=(time:number)=>bars.findIndex(c=>c.time===Math.floor(time/step)*step);
 const first=buy===undefined?bars.length-1:index(buy);
 const last=sell===undefined?first:index(sell);
 if(first<0||last<first||bars.length<3)return;
 return tradeRange(bars.length,first,last);
}
