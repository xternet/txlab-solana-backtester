type Series={pool:{address:string};candles:readonly {time:number}[]};
export function missingHead(addresses:readonly string[],series:readonly Series[],end:number,interval:number){
  return addresses.find(address=>!series.some(s=>s.pool.address===address&&s.candles.some(c=>c.time===end-interval)));
}
