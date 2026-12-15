import type { Result } from '../_1_contract';

const DAY = 86400;

function dailySharpe(result: Omit<Result,'attribution'>): number | null {
  const returns: number[]=[];
  let last: number | undefined, index=0, equity=result.initialCashUsd;
  for (let time=Math.ceil(result.start/DAY)*DAY;time<=result.end;time+=DAY) {
    while (index<result.equity.length && result.equity[index].time<=time) equity=result.equity[index++].equityUsd;
    if (last!==undefined) {
      if (!(last>0) || !(equity>0)) return null;
      returns.push(equity/last-1);
    }
    last=equity;
  }
  if (returns.length<3) return null;
  const mean=returns.reduce((sum,n)=>sum+n,0)/returns.length;
  const variance=returns.reduce((sum,n)=>sum+(n-mean)**2,0)/(returns.length-1);
  return variance>0 ? Math.sqrt(365)*mean/Math.sqrt(variance) : null;
}

function exposure(result: Omit<Result,'attribution'>) {
  let seconds=0, last=result.start;
  for (const trade of [...result.trades].sort((a,b)=>a.entry.time-b.entry.time)) {
    const end=trade.exit?.time ?? result.end;
    if (end>last) {
      seconds+=end-Math.max(last,trade.entry.time);
      last=end;
    }
  }
  return 100*seconds/(result.end-result.start);
}

export function reportSummary(result: Omit<Result,'attribution'>) {
  const closed=result.trades.filter(trade=>trade.exit!==null);
  let grossGain=0, grossLoss=0, wins=0, best=-Infinity, worst=Infinity;
  for (const trade of closed) {
    const pnl=trade.pnlUsd;
    if (pnl>0) {wins++;grossGain+=pnl;}
    if (pnl<0) grossLoss-=pnl;
    best=Math.max(best,pnl);
    worst=Math.min(worst,pnl);
  }
  const timeUnderwaterSeconds=result.equity.reduce((sum,row,i)=>row.drawdownPct>0 && i+1<result.equity.length
    ? sum+result.equity[i+1].time-row.time : sum,0);
  const tradedUsd=result.trades.reduce((sum,t)=>sum+t.entry.quantity*t.entry.priceUsd+(t.exit?t.exit.quantity*t.exit.priceUsd:0),0);
  return {timeUnderwaterSeconds,tradedUsd,totalReturnPct:result.pnlPct,pnlUsd:result.pnlUsd,maxDrawdownPct:result.maxDrawdownPct,
    sharpe:dailySharpe(result),winRatePct:closed.length ? 100*wins/closed.length : null,
    trades:result.trades.length,closedTrades:closed.length,openTrades:result.trades.length-closed.length,
    profitFactor:grossLoss>0 ? grossGain/grossLoss : null,exposurePct:exposure(result),
    bestTradeUsd:closed.length ? best : null,worstTradeUsd:closed.length ? worst : null,feesUsd:result.execution.feesUsd,
    modeledFills:result.execution.fills,verifiedFills:result.replay?.counts.verified ?? 0,
    measuredFills:result.replay?.measuredFills ?? 0};
}

export function poolPerformance(result:Result,pools:readonly {address:string;label:string}[]) {
  const rows=new Map(pools.map(pool=>[pool.address,{...pool,trades:0,pnlUsd:0,contributionPct:0}]));
  for (const trade of result.trades) {
    const row=rows.get(trade.pool);
    if (!row) throw new Error('Trade pool missing from portfolio inputs');
    row.trades++;
    row.pnlUsd+=trade.pnlUsd;
  }
  for (const row of rows.values()) row.contributionPct=100*row.pnlUsd/result.initialCashUsd;
  return [...rows.values()];
}
