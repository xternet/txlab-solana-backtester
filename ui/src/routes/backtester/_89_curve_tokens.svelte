<script lang="ts" generics="Asset extends {returnPct:number;net:number}">
  let {assets,project,fit,limit,width,height,token,focus,select}:{
    assets:Asset[];project:(pct:number)=>number;fit:number[];limit:number;width:number;height:number;
    token:(asset:Asset)=>string;focus:(asset?:Asset)=>void;select:(asset:Asset)=>void;
  }=$props();
  let canvas=$state<HTMLCanvasElement>();
  let cursor=0;
  const points=$derived.by(()=>{
    const lanes=new Map<number,{asset:Asset;x:number}[]>();
    for(const asset of [...assets].sort((a,b)=>a.returnPct-b.returnPct)){
      const x=project(asset.returnPct)*width/100;
      const lane=Math.floor(x/12);
      if(!lanes.has(lane))lanes.set(lane,[]);
      lanes.get(lane)!.push({asset,x});
    }
    return [...lanes.values()].flatMap(lane=>{
      const at=Math.round((lane[0].x+lane[lane.length-1].x)/2/width*(fit.length-1));
      const center=fit.length?height*(1-fit[at]/limit):height;
      const space=Math.min(13,Math.min(58,height*.36)/lane.length);
      const top=Math.max(0,Math.min(height-space*lane.length,center-space*lane.length/2));
      return lane.map((point,i)=>({...point,y:top+space*(i+.5),radius:Math.min(3,Math.max(.75,space/3))}));
    });
  });
  const pad=8;
  $effect(()=>{
    if(!canvas||!width||!height)return;
    const context=canvas.getContext('2d');
    if(!context)return;
    const ratio=window.devicePixelRatio;
    canvas.width=(width+2*pad)*ratio;canvas.height=(height+2*pad)*ratio;
    context.setTransform(ratio,0,0,ratio,pad*ratio,pad*ratio);
    context.font='10px Inter, sans-serif';
    context.textBaseline='middle';
    const cell=(x:number,y:number)=>Math.floor(y/11)+':'+Math.floor(x/6);
    const occupied=new Set(points.map(({x,y})=>cell(x,y)));
    const color=(asset:Asset)=>asset.net<0?'#ff818f':asset.net>0?'#63d5b3':'#b1b1bd';
    for(const {asset,x,y,radius} of points){
      context.fillStyle=color(asset);
      context.globalAlpha=radius>=2?.9:.65;
      context.beginPath();context.arc(x,y,radius,0,Math.PI*2);context.fill();
    }
    context.globalAlpha=1;
    for(const {asset,x,y,radius} of points){
      if(radius<2)continue;
      const label=token(asset),labelWidth=context.measureText(label).width;
      const from=Math.floor((x+6)/6),to=Math.floor((x+labelWidth+9)/6);
      if(x+labelWidth+9>width)continue;
      const cells=Array.from({length:to-from+1},(_,i)=>cell((from+i)*6,y));
      if(cells.some(key=>occupied.has(key)))continue;
      for(const key of cells)occupied.add(key);
      context.fillStyle=color(asset);
      context.fillText(label,x+6,y);
    }
  });
  function nearest(event:MouseEvent){
    const x=event.offsetX-pad,y=event.offsetY-pad;
    let distance=12,asset:Asset|undefined;
    for(const point of points){
      const offset=Math.hypot(point.x-x,point.y-y);
      if(offset<distance){distance=offset;asset=point.asset}
    }
    return asset;
  }
</script>
<canvas bind:this={canvas} aria-label="Asset returns. Use left and right arrows to inspect each asset."
  tabindex="0" style:width={width+2*pad+'px'} style:height={height+2*pad+'px'}
  onpointermove={e=>focus(nearest(e))} onpointerleave={()=>focus()} onfocus={()=>focus(points[cursor]?.asset)} onblur={()=>focus()}
  onclick={e=>{const asset=nearest(e);if(asset)select(asset)}}
  onkeydown={e=>{
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();
      cursor=Math.max(0,Math.min(points.length-1,cursor+(e.key==='ArrowRight'?1:-1)));
      focus(points[cursor]?.asset);
    }
    if(e.key==='Enter'&&points[cursor]){e.preventDefault();select(points[cursor].asset)}
  }}></canvas>
<style>
  canvas {position:absolute;inset:-8px;cursor:crosshair}
  canvas:focus-visible {outline:1px solid var(--tx-muted);outline-offset:-8px}
</style>
