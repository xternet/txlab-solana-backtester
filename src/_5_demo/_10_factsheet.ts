import type { Result,StrategySpec } from '../_1_contract';
import { legacyEntryFormula,legacyExitFormula } from '../_3_engine/_2_formula';
import { reportSummary } from './_7_report';

const ink='0.08 0.13 0.21', muted='0.29 0.36 0.46', navy='0.06 0.10 0.17', light='0.79 0.84 0.90';
const teal='0.12 0.53 0.48', red='0.76 0.27 0.36';
const ascii=(value:string)=>value.normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\x20-\x7e]/g,'-');
const escape=(value:string)=>ascii(value).replace(/[\\()]/g,ch=>'\\'+ch);
const date=(t:number)=>new Date(t*1000).toISOString().slice(0,10);
const pct=(n:number|null)=>n===null?'N/A':n.toFixed(2)+'%';
const usd=(n:number|null)=>n===null?'N/A':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(n);
const dec=(n:number|null)=>n===null?'N/A':n.toFixed(2);
const DAY=86400;

function pdfOnePage(instructions:string) {
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    '<< /Length '+instructions.length+' >>\nstream\n'+instructions+'\nendstream',
  ];
  let content='%PDF-1.4\n';
  const offsets=[0];
  for (const [i,obj] of objects.entries()) {
    offsets.push(content.length);
    content+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';
  }
  const xref=content.length;
  content+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('');
  content+='trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
  return new TextEncoder().encode(content);
}

function wrap(text:string,width:number,limit:number) {
  const rows:string[]=[];
  let line='';
  for (const word of ascii(text).split(/\s+/)) {
    if (line && line.length+word.length+1>width) {rows.push(line);line='';}
    let next=word;
    while(next.length>width) {rows.push(next.slice(0,width));next=next.slice(width);}
    line=line?line+' '+next:next;
  }
  if (line) rows.push(line);
  return rows.length>limit?[...rows.slice(0,limit-1),rows[limit-1].slice(0,width-3)+'...']:rows;
}

type Point={time:number;value:number};
export function factsheetPdf(result:Result,strategy:StrategySpec,pools:readonly {label:string}[],name='') {
  const sum=reportSummary(result);
  const stream:string[]=[];
  const text=(x:number,y:number,n:number,s:string,bold=false,color=ink)=>stream.push(`BT ${color} rg /F${bold?2:1} ${n} Tf ${x} ${y} Td (${escape(s)}) Tj ET`);
  const rect=(x:number,y:number,w:number,h:number,color:string)=>stream.push(`${color} rg ${x} ${y} ${w} ${h} re f`);
  const rule=(x:number,y:number,w:number,color='0.85 0.88 0.92')=>stream.push(`${color} RG .55 w ${x} ${y} m ${x+w} ${y} l S`);
  const tone=(n:number|null)=>n===null||n===0?ink:n>0?teal:red;
  const hero=sum.pnlUsd<0?'1 0.49 0.55':sum.pnlUsd>0?'0.36 0.85 0.73':'1 1 1';
  const unit=result.interval>=DAY?result.interval/DAY+'d':result.interval>=3600?result.interval/3600+'h':result.interval/60+'m';
  const metric=(x:number,y:number,label:string,value:string,color=ink,size=13)=>{
    text(x,y,8,label,false,muted);
    text(x,y-18,Math.min(size,136/Math.max(1,value.length)),value,true,color);
  };
  const title=name.trim()||'Strategy report';
  text(32,805,11,'TxLab',true);
  text(74,805,8,'SOLANA    /    STRATEGY REPORT',true,muted);
  text(430,805,8,'HISTORICAL SIMULATION',true,muted);
  rule(32,792,531);
  text(32,756,Math.min(23,750/Math.min(64,title.length)),title.length>64?title.slice(0,61)+'...':title,true);
  text(32,736,10,date(result.start)+'  -  '+date(result.end-1)+' UTC     /     '+unit+' candles     /     '+pools.length+' pools',false,muted);
  rect(32,628,531,86,navy);
  text(48,691,8,'NET RETURN',true,light);
  text(48,653,Math.min(31,225/pct(sum.totalReturnPct).length),pct(sum.totalReturnPct),true,hero);
  const figures=[
    ['Net P&L',usd(sum.pnlUsd),hero],
    ['Sharpe',dec(sum.sharpe),sum.sharpe===null||sum.sharpe===0?'1 1 1':sum.sharpe>0?'0.36 0.85 0.73':'1 0.49 0.55'],
    ['Max drawdown',pct(-sum.maxDrawdownPct),sum.maxDrawdownPct?'1 0.49 0.55':'1 1 1'],
    ['Trades',String(sum.trades),'1 1 1']
  ];
  figures.forEach(([label,value,color],i)=>{
    const x=[213,319,396,497][i];
    text(x,687,8,label,false,light);
    text(x,660,Math.min(15,130/value.length),value,true,color);
  });
  const first=result.trades.reduce((time,t)=>Math.min(time,t.entry.time),result.end);
  const from=first===result.end?result.start:Math.floor(first/result.interval)*result.interval;
  function chart(label:string,points:Point[],bottom:number,height:number,color:string,format:(v:number)=>string){
    text(32,bottom+height+13,11,label,true);
    const visible=points.filter(p=>p.time>=from);
    if(!visible.length){text(32,bottom+height/2,9,'Unavailable',false,muted);return;}
    const min=visible.reduce((a,p)=>Math.min(a,p.value),Infinity);
    const max=visible.reduce((a,p)=>Math.max(a,p.value),-Infinity);
    const x=(t:number)=>32+461*(t-from)/(result.end-from);
    const y=(v:number)=>bottom+height*(max===min?0.5:(v-min)/(max-min));
    const steps=max===min?0:height>80?4:2;
    for(let i=0;i<=steps;i++){
      const v=steps?min+(max-min)*i/steps:min;
      rule(32,y(v),461);
      const value=format(v);
      text(501,y(v)-3,Math.min(8,98/value.length),value,false,muted);
    }
    const path=visible.map((p,i)=>x(p.time).toFixed(2)+' '+y(p.value).toFixed(2)+(i?' l':' m')).join(' ');
    const base=label==='Portfolio equity'?y(Math.min(max,Math.max(min,result.initialCashUsd))):y(label==='Exposure'?min:max);
    const last=visible[visible.length-1];
    stream.push(`q 32 ${bottom} 461 ${height} re W n`);
    const tint=color===red?'0.99 0.93 0.94':color===teal?'0.90 0.97 0.95':'0.93 0.95 0.99';
    stream.push(`${tint} rg ${path} ${x(last.time)} ${base} l ${x(visible[0].time)} ${base} l h f`);
    stream.push(`${color} RG 1.4 w 1 j ${path} S Q`);
    rect(x(last.time)-1.8,y(last.value)-1.8,3.6,3.6,color);
  }
  chart('Portfolio equity',result.equity.map(r=>({time:r.time,value:r.equityUsd})),468,116,tone(sum.pnlUsd),usd);
  chart('Drawdown',result.equity.map(r=>({time:r.time,value:-Math.abs(r.drawdownPct)})),380,48,red,pct);
  chart('Exposure',result.exposure?.map(r=>({time:r.time,value:r.exposurePct})) ?? [],294,48,'0.22 0.43 0.75',pct);
  for(let i=0;i<=4;i++){
    const t=from+(result.end-from-1)*i/4;
    text(32+105*i,277,8,result.end-from<4*DAY?new Date(t*1000).toISOString().slice(5,16).replace('T',' '):date(t),false,muted);
  }
  rule(32,261,531);
  const statistics:[string,string,string?][]=[
    ['Starting balance',usd(result.initialCashUsd)],['Ending balance',usd(result.finalEquityUsd)],['Win rate',pct(sum.winRatePct)],['Profit factor',dec(sum.profitFactor)],
    ['Fees',usd(sum.feesUsd)],['Est. slippage',usd(result.execution.slippageUsd)],['Best closed trade',usd(sum.bestTradeUsd),tone(sum.bestTradeUsd)],['Worst closed trade',usd(sum.worstTradeUsd),tone(sum.worstTradeUsd)]
  ];
  statistics.forEach(([label,value,color],i)=>metric(32+136*(i%4),241-40*Math.floor(i/4),label,value,color));
  rule(32,163,531);
  const block=(x:number,y:number,key:string,value:string)=>{
    text(x,y,9,key,true);
    wrap(value,48,3).forEach((line,i)=>text(x,y-13-i*10,8,line,false,muted));
  };
  block(32,145,'Buy when',strategy.entryFormula ?? legacyEntryFormula(strategy.entry));
  block(304,145,'Sell when',strategy.exitFormula ?? legacyExitFormula(strategy.exit));
  block(32,95,'Universe',pools.map(p=>p.label).join(', '));
  const size=strategy.sizePct===undefined?usd(strategy.sizeUsd):pct(strategy.sizePct)+' of equity';
  const precision=strategy.precision==='ultra'?'5m + 1s':strategy.precision==='precise'?'5m':unit;
  block(304,95,'Execution',size+' per position. '+precision+' fills. '+strategy.feeBps+' bps fees per side. '+(strategy.autoSlippage?'Auto slippage.':strategy.slippageBps+' bps slippage per side.')+' '+sum.verifiedFills+' of '+sum.modeledFills+' fills verified.');
  rule(32,47,531);
  text(32,32,8,result.attribution,true,muted);
  text(32,19,7,'Modeled results include fees and slippage. Full rules and trade data are available in the JSON export.',false,muted);
  return pdfOnePage(stream.join('\n'));
}
