import type {IChartApi,UTCTimestamp} from 'lightweight-charts';

export function shadeOos(host:HTMLElement,chart:IChartApi,split:number){
 const band=document.createElement('div'),label=document.createElement('span');
 band.className='oos-band';
 label.textContent='OOS';
 band.append(label);host.append(band);
 const scale=chart.timeScale();
 function place(){
   const x=scale.timeToCoordinate(split as UTCTimestamp);
   band.hidden=x===null||x>scale.width();
   if(band.hidden||x===null)return;
   const left=Math.max(0,x);
   band.style.left=left+'px';
   band.style.width=(scale.width()-left)+'px';
   band.style.borderLeftWidth=x<0?'0':'1px';
   label.style.left=scale.width()-left<48?'-44px':'5px';
 }
 scale.subscribeVisibleLogicalRangeChange(place);
 scale.subscribeSizeChange(place);
 place();
 return ()=>{scale.unsubscribeVisibleLogicalRangeChange(place);scale.unsubscribeSizeChange(place);band.remove()};
}
