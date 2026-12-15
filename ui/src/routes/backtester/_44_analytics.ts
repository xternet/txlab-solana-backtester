import type {Result,Trade} from '../../../../src';

const day=86400;
type Run=Pick<Result,'start'|'end'|'initialCashUsd'|'finalEquityUsd'|'maxDrawdownPct'|'equity'>;
export type Period='Daily'|'Weekly'|'Monthly';

export function periods(run:Run,period:Period){
  const cells=[];
  let index=0,previous=run.initialCashUsd,close=previous;
  for(let start=run.start;start<run.end;){
    const date=new Date(start*1000);
    const midnight=Math.floor(start/day)*day;
    const boundary=period==='Daily'?midnight+day:period==='Weekly'?midnight+(7-(date.getUTCDay()+6)%7)*day:
      Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,1)/1000;
    const end=Math.min(run.end,boundary);
    while(index<run.equity.length&&run.equity[index].time<=end)close=run.equity[index++].equityUsd;
    cells.push({start,end,pct:previous>0?100*(close/previous-1):null});
    previous=close;
    start=end;
  }
  return cells;
}

export function ratios(run:Run){
  const full=periods(run,'Daily').filter(cell=>cell.end-cell.start===day);
  const returns=full.flatMap(cell=>cell.pct===null?[]:[cell.pct]);
  const downside=Math.sqrt(returns.reduce((sum,n)=>sum+Math.min(0,n)**2,0)/returns.length);
  const enough=returns.length>=3&&returns.length===full.length;
  const sortino=enough&&downside>0?Math.sqrt(365)*returns.reduce((sum,n)=>sum+n,0)/returns.length/downside:null;
  const growth=Math.pow(run.finalEquityUsd/run.initialCashUsd,365*day/(run.end-run.start))-1;
  const calmar=enough&&run.maxDrawdownPct>0&&Number.isFinite(growth)?growth*100/run.maxDrawdownPct:null;
  return {sortino,calmar};
}

export function drawdowns(run:Run){
  const episodes:{peak:number;trough:number;depth:number;recovery:number|null}[]=[];
  let peak=run.start;
  for(const row of run.equity){
    const last=episodes.at(-1);
    if(row.drawdownPct===0){
      if(last?.recovery===null)last.recovery=row.time;
      peak=row.time;
    }else if(last?.recovery!==null){
      episodes.push({peak,trough:row.time,depth:row.drawdownPct,recovery:null});
    }else if(row.drawdownPct>last.depth){
      last.depth=row.drawdownPct;last.trough=row.time;
    }
  }
  return episodes.sort((a,b)=>b.depth-a.depth);
}

export function stats(trades:Trade[]){
  let net=0,fees=0,slippage=0,hold=0,closed=0,wins=0,losses=0,gain=0,loss=0,fills=0;
  for(const trade of trades){
    net+=trade.pnlUsd;
    for(const fill of [trade.entry,trade.exit]){
      if(!fill)continue;
      fees+=fill.feeUsd;
      slippage+=Math.abs(fill.priceUsd-fill.referencePriceUsd)*fill.quantity;
      fills++;
    }
    if(!trade.exit)continue;
    closed++;
    hold+=trade.exit.time-trade.entry.time;
    if(trade.pnlUsd>0){wins++;gain+=trade.pnlUsd;}
    if(trade.pnlUsd<0){losses++;loss-=trade.pnlUsd;}
  }
  return {net,closed,wins,fees,slippage,fills,hold:closed?hold/closed:null,expectancy:closed?(gain-loss)/closed:null,
    factor:loss?gain/loss:null,winRate:closed?wins*100/closed:null,avgWin:wins?gain/wins:null,avgLoss:losses?-loss/losses:null};
}

export function byToken(trades:Trade[],pools:Map<string,{baseMint:string}>){
  const groups=new Map<string,Trade[]>();
  for(const trade of trades){
    const mint=pools.get(trade.pool)?.baseMint;
    const key=mint===undefined?trade.pool:mint;
    const group=groups.get(key);
    if(group)group.push(trade);
    else groups.set(key,[trade]);
  }
  return Array.from(groups.values(),group=>{
    const totals=stats(group);
    const spent=group.reduce((sum,t)=>sum-t.entry.cashDeltaUsd,0);
    return {address:group[0].pool,count:group.length,...totals,returnPct:100*totals.net/spent};
  }).sort((a,b)=>b.net-a.net);
}

// Standard normal CDF, Abramowitz and Stegun 26.2.17.
function normalCdf(z:number){
  const t=1/(1+0.2316419*Math.abs(z));
  const tail=Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)*t*
    (0.319381530+t*(-0.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return z<0?tail:1-tail;
}

export function returnDistribution<T extends {returnPct:number}>(groups:T[]){
  const min=groups.reduce((low,g)=>Math.min(low,g.returnPct),0);
  const max=groups.reduce((high,g)=>Math.max(high,g.returnPct),0);
  const target=Math.max(0.01,(max-min)/8);
  const magnitude=10**Math.floor(Math.log10(target));
  const step=[1,2,2.5,5,10].map(n=>n*magnitude).find(n=>n>=target)!;
  const left=min===max?-1:Math.floor(min/step);
  const right=min===max?1:Math.ceil(max/step);
  const ticks=Array.from({length:right-left+1},(_,i)=>(left+i)*step);
  const project=(pct:number)=>100*(pct/step-left)/(right-left);
  const zeroBin=-2*left;
  const bins=Array.from({length:2*(right-left)},():T[]=>[]);
  for(const g of groups)bins[Math.min(bins.length-1,Math.floor(2*g.returnPct/step)+zeroBin)].push(g);

  // The fit uses the same units as the bars: expected assets in a bin of this width.
  const fit:number[]=[];
  if(groups.some(g=>g.returnPct!==groups[0].returnPct)){
    const positions=groups.map(g=>project(g.returnPct));
    const mean=positions.reduce((sum,x)=>sum+x,0)/positions.length;
    const deviation=Math.sqrt(positions.reduce((sum,x)=>sum+(x-mean)**2,0)/positions.length);
    const halfBin=50/bins.length;
    for(let i=0;i<=160;i++){
      const delta=i*100/160-mean;
      fit.push(groups.length*(normalCdf((delta+halfBin)/deviation)-normalCdf((delta-halfBin)/deviation)));
    }
  }
  return {ticks,project,bins,fit,zeroBin};
}
