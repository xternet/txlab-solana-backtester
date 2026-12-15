const suffixes=['','k','M','B','T'];

export function axisLabel(value:number,pct:boolean){
  let amount=Math.abs(value),unit=0;
  while(amount>=999.5&&unit<suffixes.length-1){
    amount/=1000;
    unit++;
  }
  const decimals=unit?(amount<10?1:0):amount<10?2:amount<100?1:0;
  const rounded=Number(amount.toFixed(decimals));
  const sign=value<0&&rounded!==0?'−':'';
  return sign+(pct?'':'$')+rounded+suffixes[unit]+(pct?'%':'');
}

export function autoLog(equity:number[],benchmark:number[]=[]){
  let low=Infinity,high=0;
  for(const series of [equity,benchmark])for(const value of series){
    low=Math.min(low,value);
    high=Math.max(high,value);
  }
  return low>0 && high>=10*low;
}
