<script lang="ts">
  type Point = {time:number;value:number};
  type Marker = Point & {side:'buy'|'sell'};
  let {title,points,unit,markers=[]}: {title:string;points:Point[];unit:'USD'|'%';markers?:Marker[]}=$props();
  let zoom=$state(1), from=$state(0), cursor=$state<number>();
  const stepCount=$derived(Math.min(points.length,Math.max(3,Math.ceil(points.length/zoom))));
  const maxFrom=$derived(points.length-stepCount);
  const windowPoints=$derived(points.slice(from,from+stepCount));
  const first=$derived(windowPoints[0]?.time ?? 0), last=$derived(windowPoints.at(-1)?.time ?? 0);
  const shownMarkers=$derived(markers.filter(mark=>mark.time>=first && mark.time<=last));
  const values=$derived([...windowPoints,...shownMarkers].map(({value})=>value));
  const min=$derived(values.reduce((m,n)=>Math.min(m,n),Infinity));
  const max=$derived(values.reduce((m,n)=>Math.max(m,n),-Infinity));
  const pad=$derived(min===max ? Math.max(Math.abs(min)*0.01,0.000000001) : (max-min)*0.06);
  const low=$derived(min-pad),high=$derived(max+pad);
  const x=(t:number)=>last===first?50:100*(t-first)/(last-first);
  const y=(n:number)=>100*(high-n)/(high-low);
  const time=new Intl.DateTimeFormat('en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'UTC'});
  const money=(n:number)=>unit==='USD' ? new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:Math.abs(n)<1?9:2}).format(n)
    : new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(n)+'%';
  const selected=$derived(cursor===undefined?undefined:windowPoints[cursor]);
  const note=$derived(selected ? shownMarkers.filter(row=>row.time===selected.time).map(row=>row.side==='buy'?'Entry':'Exit').join(' / ') : '');
  function zoomTo(factor:number) {
    const middle=from+(cursor ?? Math.floor(stepCount/2));
    const count=Math.max(3,Math.ceil(points.length/factor));
    zoom=factor;from=Math.max(0,Math.min(points.length-count,middle-Math.floor(count/2)));cursor=undefined;
  }
  function hover(event:PointerEvent & {currentTarget:HTMLButtonElement}) {
    const box=event.currentTarget.getBoundingClientRect();
    const target=first+(last-first)*Math.min(1,Math.max(0,(event.clientX-box.left)/box.width));
    let best=0;
    for (let i=1;i<windowPoints.length;i++) if (Math.abs(windowPoints[i].time-target)<Math.abs(windowPoints[best].time-target)) best=i;
    cursor=best;
  }
  function focusPoint(event:KeyboardEvent) {
    if (event.key!=='ArrowLeft' && event.key!=='ArrowRight') return;
    event.preventDefault();
    const delta=event.key==='ArrowRight'?1:-1;
    cursor=Math.max(0,Math.min(stepCount-1,(cursor ?? (delta>0?-1:stepCount))+delta));
  }
</script>

<section class="tx-panel chart" aria-label={title}>
  <header><h3>{title}</h3>
    {#if points.length>3}
      <div class="zoom" role="group" aria-label={title+' zoom'}>
        <button type="button" aria-label="Zoom in" disabled={stepCount<=3} onclick={()=>zoomTo(zoom*2)}>+</button>
        <button type="button" aria-label="Zoom out" disabled={zoom===1} onclick={()=>zoomTo(Math.max(1,zoom/2))}>−</button>
        <button type="button" disabled={zoom===1} onclick={()=>zoomTo(1)}>Reset</button>
      </div>
    {/if}
  </header>
  {#if windowPoints.length}
    <div class="plot">
      <div class="axis" aria-hidden="true"><span>{money(high)}</span><span>{money((high+low)/2)}</span><span>{money(low)}</span></div>
      <button class="surface" type="button" aria-label={'Inspect '+title+' points with the arrow keys'}
        onpointermove={hover} onpointerleave={()=>cursor=undefined} onkeydown={focusPoint}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {#each [1,50,99] as level (level)}<path d={'M0 '+level+'H100'} stroke="var(--tx-line)" vector-effect="non-scaling-stroke" />{/each}
          {#if windowPoints.length>1}<polyline points={windowPoints.map(p=>x(p.time)+','+y(p.value)).join(' ')} fill="none"
            stroke="var(--tx-accent)" stroke-width="2" vector-effect="non-scaling-stroke" />
          {:else}<path d={'M0 '+y(windowPoints[0].value)+'H100'} stroke="var(--tx-accent)" vector-effect="non-scaling-stroke" />{/if}
          {#each shownMarkers as mark (mark.time+':'+mark.side)}
            <path d={'M'+x(mark.time)+' '+y(mark.value)+'l0 0'} stroke={mark.side==='buy'?'#54cfaa':'#f18a9a'}
              stroke-linecap="round" stroke-width="7" vector-effect="non-scaling-stroke" />
          {/each}
          {#if selected}<path d={'M'+x(selected.time)+' 1V99'} stroke="var(--tx-muted)" vector-effect="non-scaling-stroke" />{/if}
        </svg>
      </button>
      <div class="dates"><span>{time.format(first*1000)}</span>{#if last!==first}<span>{time.format(last*1000)} UTC</span>{/if}</div>
    </div>
    {#if maxFrom>0}<label class="pan">Chart window<input aria-label={title+' window start'} type="range" min="0" max={maxFrom} step="1" bind:value={from} oninput={()=>cursor=undefined} /></label>{/if}
    <output>{selected ? time.format(selected.time*1000)+' UTC · '+money(selected.value)+(note ? ' · '+note : '') : 'Hover or use arrow keys to inspect.'}</output>
  {:else}<p>No observed candles for this pool in the selected window.</p>{/if}
</section>
<style>
  .chart { min-width:0;padding:13px; }
  header { display:flex;justify-content:space-between;align-items:center;gap:6px; }
  h3 { margin:0;font-size:14px; }
  .zoom { display:flex;gap:4px; }
  .zoom button { color:var(--tx-text);background:var(--tx-control);border:1px solid var(--tx-line);border-radius:4px;padding:4px 7px;min-height:28px; }
  .zoom button:disabled { opacity:.45; }
  .plot { margin-top:10px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 8px; }
  .axis { display:flex;flex-direction:column;justify-content:space-between;text-align:right; }
  .surface { border:0;background:transparent;padding:0;cursor:crosshair;min-width:0;height:145px; }
  .surface svg { display:block;width:100%;height:100%;overflow:visible; }
  .dates { grid-column:2;display:flex;justify-content:space-between;gap:5px; }
  .axis,.dates,.pan,output { font-size:11px;color:var(--tx-muted); }
  .pan { display:flex;align-items:center;gap:6px; }
  .pan input { min-width:0;width:100%; }
  output { display:block;min-height:1.3em;margin-top:8px; }
</style>
