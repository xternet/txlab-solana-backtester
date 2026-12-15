import {axisLabel,autoLog} from './_86_axis';
import {buyHold} from './_62_benchmark';
import {PriceScaleMode,LineSeries,LineStyle,createSeriesMarkers,type IChartApi,type ISeriesApi,type UTCTimestamp} from 'lightweight-charts';
import type {Fill,PoolSeries,Result} from '../../../../src';


export function pnlLayer(chart:IChartApi,equity:ISeriesApi<'Baseline'>,result:Omit<Result,'attribution'>,series:PoolSeries[],fills:Map<number,Fill[]>){
  const {initialCashUsd:cash,equity:rows,interval}=result;
  const hold=chart.addSeries(LineSeries,{color:'#799deb',lineStyle:LineStyle.Dashed,lineWidth:1,
    lastValueVisible:false,priceLineVisible:false,visible:false},series.length===1?1:0);
  const benchmark=result.benchmark??buyHold(series,rows,cash,interval);
  const balances=rows.map(row=>row.equityUsd);
  const automatic=[autoLog(balances),autoLog(balances,benchmark)];
  hold.setData(rows.map(({time},i)=>({time:time as UTCTimestamp,value:benchmark[i]})));
  const dots=createSeriesMarkers(equity,[],{autoScale:false});
  const markers=rows.filter(row=>fills.has(row.time)).map(row=>({
    time:row.time as UTCTimestamp,shape:'circle' as const,position:'inBar' as const,size:.3,
    color:row.equityUsd>=cash?'#5ac5af':'#ea7180'
  }));
  let comparison=false,enabled=false;
  const scale=chart.timeScale();
  function placeDots(){
    if(!enabled)return;
    let previous=-Infinity;
    dots.setMarkers(markers.filter(marker=>{
      const x=scale.timeToCoordinate(marker.time);
      if(x===null||x<0||x>scale.width()||x-previous<12)return false;
      previous=x;
      return true;
    }));
  }
  scale.subscribeVisibleLogicalRangeChange(placeDots);
  scale.subscribeSizeChange(placeDots);
  let format=(value:number)=>String(value);
  function update(pct:boolean,compare:boolean,showDots:boolean,override?:boolean){
    comparison=compare;
    format=value=>{
      const delta=value-cash;
      return (delta>0?'+':delta<0?'−':'')+(pct?(Math.abs(delta)*100/cash).toFixed(2)+'%':'$'+Math.abs(delta).toFixed(2));
    };
    const formatter=(value:number)=>axisLabel(pct?(value-cash)*100/cash:value-cash,pct);
    const priceFormat={type:'custom' as const,minMove:.01,formatter,
      tickmarksFormatter:(values:number[])=>{
        const labels=values.map(formatter);
        return labels.map((label,i)=>label===labels[i-1]?'':label);
      }};
    equity.applyOptions({priceFormat});
    hold.applyOptions({visible:compare,priceFormat});
    const log=override ?? automatic[Number(compare)];
    equity.priceScale().applyOptions({mode:log?PriceScaleMode.Logarithmic:PriceScaleMode.Normal});
    enabled=showDots;
    if(enabled)placeDots();else dots.setMarkers([]);
    return {log,profit:format(rows[rows.length-1].equityUsd),benchmark:format(benchmark[benchmark.length-1])};
  }
  return {update,hold,describe:(value:number)=>comparison?'Buy & hold '+format(value):undefined,format:(value:number)=>format(value)};
}
