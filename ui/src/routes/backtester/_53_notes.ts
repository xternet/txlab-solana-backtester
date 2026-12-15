type Rule=(period:number,threshold:number)=>string;
function family(family:string,curve:string){
 return (name:string,description:string,label:string,period:number,threshold:number,unit:string,rule:Rule)=>
  ({family,curve,name,description,label,period,threshold,unit,rule});
}
const momentum=family('Momentum','1,18 10,13 15,15 24,7 30,10 43,1');
const revert=family('Mean reversion','1,4 9,7 15,4 26,17 34,12 43,8');
const breakout=family('Breakout','1,16 8,9 14,14 21,9 27,13 35,3 43,1');
const trend=family('Trend following','1,17 9,16 15,12 23,12 31,6 43,3');
const volume=family('Volume','1,16 9,15 13,6 17,15 27,14 32,2 38,15 43,12');
const launch=family('Launch trading','1,17 12,17 16,2 20,9 28,6 34,11 43,4');
export const presets=[
 momentum('Price gain','Follow a rise in closing price','Price gain',3,1,'%',(n,x)=>`change(close, ${n}) > ${x}`),
 momentum('Acceleration','Gains are speeding up','Gain increase',3,1,'pp',(n,x)=>`change(close, ${n}) > lag(change(close, ${n}), ${n}) + ${x}`),
 momentum('Relative strength','Top return among assets','Rank by return',6,0,'',n=>`rank(change(close, ${n})) == 1`),
 momentum('Continuation','Two gains in a row','Gain in each',3,1,'%',(n,x)=>`change(close, ${n}) > ${x} and lag(change(close, ${n}), ${n}) > ${x}`),
 revert('Buy the dip','Enter after a drop in price','Price drop',5,2,'%',(n,x)=>`change(close, ${n}) <= -${x}`),
 revert('Lower band','Buy below the lower volatility band','Below mean',20,2,'σ',(n,x)=>`close < mean(close, ${n}) - ${x} * std(close, ${n})`),
 revert('Mean discount','Buy at a discount to the rolling average','Discount',20,3,'%',(n,x)=>`close < mean(close, ${n}) * (1 - ${x} / 100)`),
 revert('Mean reclaim','Buy on a cross back above the average','Mean window',20,0,'',n=>`crosses_above(close, mean(close, ${n}))`),
 breakout('Prior high','Close above the previous range high','Prior high',20,0,'',n=>`close > max(lag(high, 1), ${n})`),
 breakout('Closing high','Beat every close in the previous window','Prior closes',20,0,'',n=>`close > max(lag(close, 1), ${n})`),
 breakout('Upper band','Break above the upper volatility band','Above mean',20,2,'σ',(n,x)=>`close > mean(close, ${n}) + ${x} * std(close, ${n})`),
 breakout('Range expansion','Wide bullish candle','Range multiple',10,2,'×',(n,x)=>`close > open and high - low > ${x} * mean(lag(high, 1) - lag(low, 1), ${n})`),
 trend('EMA crossover','Price crosses above its exponential average','EMA window',12,0,'',n=>`crosses_above(close, ema(close, ${n}))`),
 trend('Rising average','The rolling average slopes upward','Mean window',10,0,'',n=>`mean(close, ${n}) > lag(mean(close, ${n}), 1)`),
 trend('Dual average','Fast mean crosses slow mean','Fast window',8,2,'×',(n,x)=>`crosses_above(mean(close, ${n}), mean(close, ${n*x}))`),
 trend('Trend pullback','A price drop while still above the EMA','One-step dip',20,1,'%',(n,x)=>`close > ema(close, ${n}) and change(close, 1) <= -${x}`),
 volume('Volume surge','Volume above normal','Volume multiple',10,2,'×',(n,x)=>`volume > ${x} * mean(lag(volume, 1), ${n})`),
 volume('Volume high','Volume beats every prior bar in the window','Prior volume',12,0,'',n=>`volume > max(lag(volume, 1), ${n})`),
 volume('Rising demand','Both price and volume are rising','Volume gain',3,10,'%',(n,x)=>`change(volume, ${n}) > ${x} and change(close, ${n}) > 0`),
 volume('Quiet rally','Price gains while volume declines','Price gain',5,1,'%',(n,x)=>`change(close, ${n}) > ${x} and change(volume, ${n}) < 0`),
 launch('Early momentum','Price gain during the first day of a pool','Price gain',1,1,'%',(n,x)=>`age <= 1 and change(close, ${n}) > ${x}`),
 launch('First breakout','New range high in the first week','Prior high',3,0,'',n=>`age <= 7 and close > max(lag(high, 1), ${n})`),
 launch('Liquidity growth','Liquidity rises in the first week','Liquidity gain',3,5,'%',(n,x)=>`age <= 7 and change(liquidity, ${n}) > ${x}`),
 launch('First pullback','Price drops during the first week','Price drop',2,3,'%',(n,x)=>`age <= 7 and change(close, ${n}) <= -${x}`)
];
export const title=(i:number)=>presets[i].family+' · '+presets[i].name;
