import type {IChartApi,UTCTimestamp} from 'lightweight-charts';

export function reveal(host:HTMLElement,chart:IChartApi){
  const work=host.closest('.work-main');
  if(!work||work.hasAttribute('inert')||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const covers:HTMLCanvasElement[]=[];
  const rows=Array.from(work.querySelectorAll<HTMLElement>('tr.trade[data-time]'));
  const scale=chart.timeScale();
  const duration=1000;
  let frame=requestAnimationFrame(start);
  function finish(){
    cancelAnimationFrame(frame);
    for(const canvas of covers)canvas.remove();
    for(const row of rows)row.style.removeProperty('visibility');
    host.removeEventListener('pointerdown',finish);
    host.removeEventListener('wheel',finish);
  }
  function start(){
    if(!scale.width())return;
    // Keep series in autoscale while capturing the grid at its final scale.
    const panes=chart.panes().filter(p=>p.getSeries().some(s=>['Candlestick','Baseline','Histogram','Area'].includes(s.seriesType())));
    const restore:(()=>void)[]=[];
    try{
      for(const pane of panes)for(const series of pane.getSeries()){
        const options=series.options();
        const keys=Object.keys(options).filter(k=>/^(color|lineColor|topColor|bottomColor|upColor|downColor|wickColor|wickUpColor|wickDownColor|borderColor|borderUpColor|borderDownColor|(top|bottom)(LineColor|FillColor[12]))$/.test(k));
        restore.push(()=>series.applyOptions(options));
        series.applyOptions(Object.fromEntries(keys.map(k=>[k,'transparent'])));
      }
      chart.takeScreenshot();
      for(const pane of panes){
        const source=pane.getHTMLElement()?.querySelector('td:nth-child(2) canvas');
        if(!(source instanceof HTMLCanvasElement))continue;
        const cover=document.createElement('canvas');
        cover.className='grid-cover';
        cover.width=source.width;cover.height=source.height;
        cover.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
        cover.getContext('2d')!.drawImage(source,0,0);
        source.after(cover);
        covers.push(cover);
      }
    }finally{for(const reset of restore)reset();}
    const pending=rows.map(row=>({row,x:scale.timeToCoordinate(Number(row.dataset.time) as UTCTimestamp)}))
      .filter(item=>item.x!==null&&item.x>0).sort((a,b)=>b.x!-a.x!);
    for(const {row} of pending)row.style.visibility='hidden';
    const started=performance.now();
    function advance(now:number){
      const progress=Math.min(1,(now-started)/duration);
      for(const canvas of covers)canvas.style.clipPath='inset(0 0 0 '+progress*100+'%)';
      while(pending.length&&pending[pending.length-1].x!<=progress*scale.width())pending.pop()!.row.style.removeProperty('visibility');
      if(progress<1)frame=requestAnimationFrame(advance);
      else finish();
    }
    frame=requestAnimationFrame(advance);
  }
  host.addEventListener('pointerdown',finish);
  host.addEventListener('wheel',finish);
  return finish;
}
