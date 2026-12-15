import type { AutoscaleInfoProvider, IChartApi } from 'lightweight-charts';

export function percentScale(negative:boolean){
  const ticks=[1,2,3].map(()=>document.createElement('div'));
  let limit=0;
  const provider:AutoscaleInfoProvider=original=>{
    const range=original()?.priceRange;
    const peak=range?Math.abs(negative?range.minValue:range.maxValue):0;
    const unit=10**Math.floor(Math.log10(peak/4));
    const step=peak===0?.25:[1,1.25,1.5,2,2.5,3,4,5,6,8,10].find(n=>4*n*unit>=peak)!*unit;
    if(limit!==4*step){
      limit=4*step;
      ticks.forEach((tick,i)=>{
        const value=Number(((negative?i+1:3-i)*step).toPrecision(4));
        tick.textContent=(negative?'−':'')+value+'%';
      });
    }
    return {priceRange:negative?{minValue:-limit,maxValue:0}:{minValue:0,maxValue:limit}};
  };
  return {provider,ticks};
}

export function paneLabels(host:HTMLElement,chart:IChartApi,names:string[],fillLimit:number,seconds:boolean,dd:ReturnType<typeof percentScale>,exp:ReturnType<typeof percentScale>) {
  const panel=host.parentElement!;
  const legend=document.createElement('div');
  legend.className='series-labels';
  const title=document.createElement('span');
  title.textContent=names[0];
  if(seconds){
    const badge=document.createElement('b');
    badge.textContent='1s';
    badge.title='One-second candles';
    title.appendChild(badge);
  }
  legend.appendChild(title);
  const plural=fillLimit===1?'':'s';
  const labels=new Map<string,[string,...(string|HTMLElement)[]]>([
    ['Entry / exit fills',['Fills',fillLimit+' buy'+plural,fillLimit+' sell'+plural]],
    ['Drawdown',['DD',...dd.ticks]],
    ['Exposure',['Exp',...exp.ticks]],
    ['Portfolio equity',['Eq']],
    ['Volume · USD',['Vol']]
  ]);
  const panes=chart.panes();
  const rails=panes.slice(1).map((pane,i)=>{
    const name=names[i+1];
    const [short,...ticks]=labels.get(name)!;
    const label=document.createElement('div');
    label.className='rail-label';
    label.textContent=short;
    label.title=name;
    legend.appendChild(label);
    const scale=document.createElement('div');
    if(ticks.length){
      scale.className='rail-scale';
      for(const value of ticks){
        const tick=typeof value==='string'?document.createElement('div'):value;
        if(typeof value==='string')tick.textContent=value;
        scale.appendChild(tick);
      }
      legend.appendChild(scale);
      pane.priceScale('right').applyOptions({textColor:'transparent'});
    }
    return {pane,label,scale};
  });
  host.appendChild(legend);
  function place(){
    const base=host.getBoundingClientRect().top;
    panel.style.setProperty('--tools-height',panes[0].getHeight()+'px');
    for(const {pane,label,scale} of rails){
      const element=pane.getHTMLElement();
      if(!element)continue;
      resize.observe(element);
      const canvas=element.querySelector("canvas");
      if(canvas)resize.observe(canvas);
      const top=element.getBoundingClientRect().top-base;
      for(const node of [label,scale]){
        node.style.top=top+'px';
        node.style.height=pane.getHeight()+'px';
      }
      if(scale.childElementCount===3){
        const height=pane.getHeight();
        for(const [index,tick] of Array.from(scale.children).entries()){
          const mark=tick as HTMLElement;
          mark.hidden=index!==1&&height<44;
          mark.style.position='absolute';
          mark.style.top=(index+1)*25+'%';
          mark.style.transform='translateY(-50%)';
        }
      }
      scale.style.width=pane.priceScale('right').width()+'px';
    }
  }
  const resize=new ResizeObserver(place);
  resize.observe(host);
  const frame=requestAnimationFrame(place);
  return ()=>{cancelAnimationFrame(frame);resize.disconnect();legend.remove();};
}
