import {reveal} from "./_84_reveal";
import {windowRange} from './_82_window';
import {shadeOos} from './_81_split';
import {pnlLayer} from './_61_pnl';
import { paneLabels,percentScale } from './_42_pane_labels';
import { AreaSeries,BaselineSeries,CandlestickSeries,ColorType,createChart,createSeriesMarkers,HistogramSeries,LineStyle,
  type MouseEventParams,type Time,type UTCTimestamp } from 'lightweight-charts';
import { DrawingManager } from 'lightweight-charts-drawing';
import type { Fill,PoolSeries,Result } from '../../../../src';
export type Bounds={minValue:number;maxValue:number;volume:number};
type ChartInput={exit?:Fill;split?:number;bounds?:Bounds;fill?:Fill;result?:Omit<Result,'attribution'>;series:PoolSeries[];start:number;end:number;interval:number};
export type Caption={side?:Fill["side"];fills?:Fill[];focus?:string;time?:number;trade?:boolean;at:string;values:string[]};
const time=(t:number)=>t as UTCTimestamp;
const clock=new Intl.DateTimeFormat('en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'UTC'});
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:8});
const percent=(n:number)=>n.toFixed(2)+'%';
const pnlTheme={topLineColor:'#5ac5af',topFillColor1:'rgba(65,169,150,.36)',topFillColor2:'rgba(65,169,150,.03)',
  bottomLineColor:'#ea7180',bottomFillColor1:'rgba(219,76,93,.03)',bottomFillColor2:'rgba(219,76,93,.36)'};
export function mountBacktestChart(host:HTMLElement,input:ChartInput,caption:(v:Caption|undefined)=>void, onDrawings:(manager:DrawingManager)=>void) {
  const {result,series,start,end,interval,fill,bounds}=input;
  const detail=series.length===1 && !result;
  const bucket=(at:number)=>Math.floor(at/interval)*interval;
  const seconds=(value:number)=>new Date(value*1000).toISOString().slice(11,19);
  const style=getComputedStyle(host);
  const color=(key:string,fallback:string)=>style.getPropertyValue(key).trim() || fallback;
  const grid=color('--tx-line','#303437');
  const axes=!host.closest('.fresh .work-main[inert]');
  const chart=createChart(host,{
    autoSize:true,
    layout:{background:{type:ColorType.Solid,color:color('--tx-background','#181a1b')},textColor:color('--tx-muted','#a4a8ae'),
      fontFamily:'BacktestInter, Inter, sans-serif',fontSize:detail?13:11,attributionLogo:false,panes:{separatorColor:grid,separatorHoverColor:'#5c6269',enableResize:!bounds}},
    grid:{vertLines:{color:'rgba(114,121,134,.48)'},horzLines:{color:'rgba(114,121,134,.48)'}},
    crosshair:{vertLine:{color:'#838991',labelBackgroundColor:'#454953'},horzLine:{color:'#838991',labelBackgroundColor:'#454953'}},
    rightPriceScale:{visible:axes,borderColor:grid,minimumWidth:62},
    timeScale:{lockVisibleTimeRangeOnResize:!!result||detail,visible:axes,borderColor:grid,timeVisible:true,secondsVisible:interval===1,fixLeftEdge:true,fixRightEdge:true,rightOffset:0,minBarSpacing:0.1,
      ...(interval===1?{tickMarkFormatter:(t:Time)=>seconds(Number(t))}:{})},
    handleScroll:{mouseWheel:true,pressedMouseMove:true,horzTouchDrag:true,vertTouchDrag:false},
    handleScale:{mouseWheel:true,pinch:true,axisPressedMouseMove:bounds?{time:true,price:false}:true},
  });
  const appearance=new MutationObserver(()=>{
    const borderColor=color('--tx-line','#303437');
    chart.applyOptions({
      layout:{background:{type:ColorType.Solid,color:color('--tx-background','#181a1b')},
        textColor:color('--tx-muted','#a4a8ae'),panes:{separatorColor:borderColor}},
      rightPriceScale:{borderColor},timeScale:{borderColor}
    });
  });
  appearance.observe(document.documentElement,{attributes:true,attributeFilter:['data-trading-design','data-tx-theme','data-theme']});
  const values:((event:MouseEventParams<Time>)=>string | undefined)[]=[];
  const names:string[]=[];
  const dd=percentScale(true),exp=percentScale(false);
  let fillLimit=1;
  const byTime=new Map<number,Fill[]>();
  let drawings: DrawingManager | undefined;
  const small=series.length===1 && !!(result||detail);
  let candleLayer;
  let pnl:ReturnType<typeof pnlLayer>|undefined;
  if (!result && !detail) {
    const empty=chart.addSeries(BaselineSeries,{priceLineVisible:false,lastValueVisible:false,baseValue:{type:'price',price:0}});
    // Calendar positions only. Whitespace data does not create prices or a curve.
    const step=Math.max(interval,Math.ceil((end-start)/interval/70)*interval);
    const blanks=[];
    for (let t=start;t<end;t+=step) blanks.push({time:time(t)});
    blanks.push({time:time(end)});
    empty.setData(blanks);
    chart.timeScale().setVisibleLogicalRange({from:0,to:blanks.length-1});
    names.push('Backtest chart');
  }
  const markers=fill?(input.exit?[fill,input.exit]:[fill]):[];
  if (small) {
    const pool=series[0];
    const precision=pool.candles[0]?.close<1?8:detail?5:3;
    const candles=chart.addSeries(CandlestickSeries,{
      ...(bounds?{autoscaleInfoProvider:()=>({priceRange:{minValue:bounds.minValue,maxValue:bounds.maxValue}})}:{}),
      upColor:'#3ca995',downColor:'#eb6273',wickUpColor:'#3ca995',wickDownColor:'#eb6273',
      borderVisible:false,priceLineVisible:false,priceFormat:{type:'price',precision,minMove:10**-precision}},0);
    candleLayer=candles;
    candles.setData(pool.candles.map(c=>({time:time(c.time),open:c.open,high:c.high,low:c.low,close:c.close})));
    const fills=detail?markers:result!.trades.flatMap(t=>t.exit?[t.entry,t.exit]:[t.entry]).sort((a,b)=>a.time-b.time);
    createSeriesMarkers(candles,fills.map(fill=>({id:fill.id,time:time(bucket(fill.time)),position:fill.side==='buy'?'belowBar':'aboveBar',
      color:fill.side==='buy'?'#4ba3ff':'#ffcc42',shape:fill.side==='buy'?'arrowUp':'arrowDown',
      text:input.fill?(fill.side==='buy'?'ENTRY':'EXIT'):fills.length<=50?(fill.side==='buy'?'B':'S'):undefined,size:input.fill?1.6:0.8})),{autoScale:!!fill&&!bounds});
    names.push(detail?pool.pool.label:pool.pool.label+' · candles');
    for(const key of (detail?['open','high','low','close']:['close']) as ('open'|'high'|'low'|'close')[]){
      values.push(event=>{const p=event.seriesData.get(candles);
        return p && 'close' in p?key[0].toUpperCase()+key.slice(1)+' '+usd.format(p[key]):undefined;});
    }
    host.dataset.markers=String(fills.length);
  }
  if (result) {
    const equity=chart.addSeries(BaselineSeries,{baseValue:{type:'price',price:result.initialCashUsd},...pnlTheme,lineWidth:2,
      priceLineVisible:false,crosshairMarkerRadius:3},small?1:0);
    equity.setData(result.equity.map(row=>({time:time(row.time),value:row.equityUsd})));
    attachTools(candleLayer ?? equity);
    names.push('Portfolio equity');
    const startPane=small?2:1;
    const buys=new Map<number,number>(),sells=new Map<number,number>();
    for (const trade of result.trades) {
      for(const item of trade.exit?[trade.entry,trade.exit]:[trade.entry]){
        const group=byTime.get(bucket(item.time));
        if(group)group.push(item);else byTime.set(bucket(item.time),[item]);
      }
      buys.set(bucket(trade.entry.time),(buys.get(bucket(trade.entry.time)) ?? 0)+1);
      if (trade.exit) sells.set(bucket(trade.exit.time),(sells.get(bucket(trade.exit.time)) ?? 0)-1);
    }
    const layer=pnl=pnlLayer(chart,equity,result,series,byTime);
    values.push(event=>{const p=event.seriesData.get(equity);return p && 'value' in p?'PnL '+layer.format(p.value)+' · Equity '+usd.format(p.value):undefined;});
    values.push(event=>{const p=event.seriesData.get(layer.hold);return p && 'value' in p?layer.describe(p.value):undefined;});
    for(const count of buys.values())fillLimit=Math.max(fillLimit,count);
    for(const count of sells.values())fillLimit=Math.max(fillLimit,-count);
    const fillBounds=()=>({priceRange:{minValue:-fillLimit,maxValue:fillLimit}});
    const entry=chart.addSeries(HistogramSeries,{autoscaleInfoProvider:fillBounds,color:'#4cb8a1',priceLineVisible:false,lastValueVisible:false},startPane);
    const exit=chart.addSeries(HistogramSeries,{autoscaleInfoProvider:fillBounds,color:'#de6575',priceLineVisible:false,lastValueVisible:false},startPane);
    entry.priceScale().applyOptions({scaleMargins:{top:0,bottom:0}});
    entry.setData([...buys].sort(([a],[b])=>a-b).map(([at,value])=>({time:time(at),value})));
    exit.setData([...sells].sort(([a],[b])=>a-b).map(([at,value])=>({time:time(at),value})));
    names.push('Entry / exit fills');
    values.push(event=>{
      const a=event.seriesData.get(entry),b=event.seriesData.get(exit);
      return a && 'value' in a || b && 'value' in b ? `Buys ${a && 'value' in a?a.value:0} / sells ${b && 'value' in b?-b.value:0}` : undefined;
    });
    const drawdown=chart.addSeries(AreaSeries,{lineColor:'#e36678',topColor:'rgba(203,63,76,.32)',bottomColor:'rgba(203,63,76,.05)',
      invertFilledArea:true,lineWidth:1,priceLineVisible:false,lastValueVisible:false,
      autoscaleInfoProvider:dd.provider,
      priceFormat:{type:'custom',minMove:0.01,formatter:percent}},startPane+1);
    drawdown.priceScale().applyOptions({scaleMargins:{top:0,bottom:0},entireTextOnly:true});
    drawdown.setData(result.equity.map(row=>({time:time(row.time),value:row.drawdownPct===0?0:-Math.abs(row.drawdownPct)})));
    names.push('Drawdown');
    values.push(event=>{const p=event.seriesData.get(drawdown);return p && 'value' in p?'Drawdown '+percent(p.value):undefined;});
    const exposure=chart.addSeries(AreaSeries,{autoscaleInfoProvider:exp.provider,
      lineColor:'#87a8e8',topColor:'rgba(104,143,225,.42)',bottomColor:'rgba(104,143,225,.06)',
      lineWidth:1,priceLineVisible:false,lastValueVisible:false,priceFormat:{type:'custom',minMove:0.01,formatter:percent}},startPane+2);
    exposure.priceScale().applyOptions({scaleMargins:{top:0,bottom:0}});
    exposure.setData(result.exposure?.map(row=>({time:time(row.time),value:row.exposurePct})) ?? []);
    names.push('Exposure');
    values.push(event=>{const p=event.seriesData.get(exposure);return p && 'value' in p?'Exposure '+percent(p.value):undefined;});
    const indicator=Math.max(.13,Math.min(.2,60/Math.max(1,host.clientHeight-32)));
    const weights=small?[.82-2*indicator,.10,.08,indicator,indicator]:[.92-2*indicator,.08,indicator,indicator];
    chart.panes().forEach((pane,i)=>pane.setStretchFactor(weights[i]));
  }
  function attachTools(layer:ConstructorParameters<typeof DrawingManager>[1]) {
    drawings=new DrawingManager(chart,layer,{
      keyboard:false,touchHitTolerance:16,secondFingerPinch:true
    });
    onDrawings(drawings);
    const syncDrawingCount=()=>{host.dataset.drawingCount=String(drawings?.drawings().length);};
    syncDrawingCount();
    drawings.on('change',syncDrawingCount);
  }
  const scale=chart.timeScale();
  if(detail && candleLayer){
    attachTools(candleLayer);
    const volume=chart.addSeries(HistogramSeries,{
      ...(bounds?{autoscaleInfoProvider:()=>({priceRange:{minValue:0,maxValue:bounds.volume}})}:{}),
      priceLineVisible:false,lastValueVisible:false,
      priceFormat:{type:'volume'},base:0},1);
    volume.setData(series[0].candles.map(c=>({time:time(c.time),value:c.volumeUsd,
      color:c.close>=c.open?'#378a79':'#bb5263'})));
    volume.priceScale().applyOptions({scaleMargins:{top:0.32,bottom:0}});
    chart.panes()[0].setStretchFactor(4);
    chart.panes()[1].setStretchFactor(1);
    names.push('Volume · USD');
    values.push(event=>{
      const bar=event.seriesData.get(volume);
      return bar && 'value' in bar?'Volume '+usd.format(bar.value):undefined;
    });
    host.dataset.candles=String(series[0].candles.length);
  }
  host.dataset.panes=String(chart.panes().length);
  chart.applyOptions({crosshair:{vertLine:{style:LineStyle.Dashed},horzLine:{style:LineStyle.Dashed}}});
  const removeLabels=paneLabels(host,chart,names,fillLimit,interval===1,dd,exp);
  function period(from?:number){
    if(result&&from!==undefined)scale.setVisibleRange({from:time(from),to:time(result.end)});
    else scale.fitContent();
  }
  if (result) period();
  const stop=result?reveal(host,chart):undefined;
  const clearSplit=input.split===undefined?undefined:shadeOos(host,chart,input.split);
  let saved:ReturnType<typeof scale.getVisibleLogicalRange>=null;
  let highlighted:Fill|undefined;
  const guide=document.createElement('div');
  guide.className='fill-guide';
  host.appendChild(guide);
  function placeHighlight(){
    const x=highlighted && scale.timeToCoordinate(time(bucket(highlighted.time)));
    guide.hidden=x==null || x<0 || x>scale.width();
    if(!guide.hidden)guide.style.left=x+'px';
  }
  function show(item?:Fill){
    highlighted=item;
    guide.style.color=item?.side==='buy'?'#65d5b9':'#ff8294';
    placeHighlight();
  }
  function zoom(item:Fill){
    const range=scale.getVisibleLogicalRange();
    const index=scale.timeToIndex(time(bucket(item.time)),true);
    if(!range || index===null)return;
    if(!saved)saved=range;
    const radius=Math.min(18,(saved.to-saved.from)/4);
    scale.setVisibleLogicalRange({from:index-radius,to:index+radius});
    show(item);
  }
  function restore(){
    if(saved)scale.setVisibleLogicalRange(saved);
    saved=null;
    show();
  }
  chart.timeScale().subscribeVisibleLogicalRangeChange(range=>{
    if (!range) return;
    placeHighlight();
    host.dataset.logicalRange=String((range.to-range.from).toFixed(2));
    host.dataset.logicalStart=String(range.from.toFixed(2));
  });
  if(detail){
    const range=windowRange(series[0].candles,interval,fill?.time,input.exit?.time);
    if(range)scale.setVisibleLogicalRange(range);else scale.fitContent();
  }
  chart.subscribeCrosshairMove(event=>{
    for(const fill of markers){
      const x=scale.timeToCoordinate(time(bucket(fill.time)));
      const hit=event.time===bucket(fill.time) || event.hoveredObjectId===fill.id ||
        (!markers.some(m=>m.time!==fill.time&&event.time===bucket(m.time)) && x!==null && event.point && Math.abs(event.point.x-x)<=6 && event.point.y<chart.panes()[0].getHeight());
      if(hit){
        show(fill);
        const tradeCandle=series[0].candles.find(row=>row.time===bucket(fill.time));
        caption({trade:true,side:fill.side,at:seconds(fill.time)+' UTC',values:[
          'Modeled fill '+usd.format(fill.priceUsd),
          'Size '+usd.format(fill.priceUsd*fill.quantity),
          'Fee '+usd.format(fill.feeUsd),
          ...(tradeCandle?['Volume '+usd.format(tradeCandle.volumeUsd)]:[])
        ]});
        return;
      }
    }
    if(fill&&highlighted)show();
    if (typeof event.time!=='number' || (!result && !detail)) {caption(undefined);return;}
    const fills=byTime.get(event.time);
    let focus=fills?.[0]?.id;
    if(fills && fills.length>1 && event.sourceEvent){
      const center=scale.timeToCoordinate(time(event.time));
      const spacing=scale.options().barSpacing;
      if(center!==null && spacing>=fills.length){
        const fraction=0.5+(event.sourceEvent.localX-center)/spacing;
        focus=fills[Math.max(0,Math.min(fills.length-1,Math.floor(fraction*fills.length)))].id;
      }
    }
    caption({fills,focus,time:event.time,at:(interval===1?seconds(event.time):clock.format(event.time*1000))+' UTC',values:values.flatMap(value=>{const item=value(event);return item?[item]:[];})});
  });
  return {pnl,show,zoom,restore,period,dispose:()=>{stop?.();clearSplit?.();appearance.disconnect();guide.remove();removeLabels();drawings?.destroy();chart.remove();}};
}
