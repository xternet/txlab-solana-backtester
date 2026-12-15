type Market={pool:{createdAt:number;firstRank?:number};candles:{time:number;open:number;close:number}[]};
export function buyHold(series:Market[],rows:{time:number}[],cash:number,interval:number){
  series=series.filter(({pool})=>pool.firstRank===undefined||pool.firstRank<=rows[0].time);
  const values=rows.map(()=>0);
  for(const {pool,candles} of series){
    const bars=candles.filter(c=>c.time>=rows[0].time && c.time+interval>pool.createdAt).sort((a,b)=>a.time-b.time);
    let next=0,ratio=1;
    rows.forEach(({time},i)=>{
      while(next<bars.length && bars[next].time+interval<=time)ratio=bars[next++].close/bars[0].open;
      values[i]+=ratio*cash/series.length;
    });
  }
  return values;
}
