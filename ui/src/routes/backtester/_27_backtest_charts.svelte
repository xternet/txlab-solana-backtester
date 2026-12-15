<script lang="ts">
  import {runErrors} from './_92_run_error.svelte';
  const notify=runErrors();
  import gecko from './_76_coingecko.svg?inline';
  import {getTokenIcons} from './_39_tokens';
  const icons=getTokenIcons();
  import { onMount } from 'svelte';
  import type { DrawingManager } from 'lightweight-charts-drawing';
  import DrawTools from './_35_draw_tools.svelte';
  import type { Fill,PoolSeries,Result } from '../../../../src';
  import type { mountBacktestChart,Bounds,Caption } from './_29_lightweight';
  let {ready,exit,split,bounds,secondary=false,peer,drawings=$bindable(),fill,busy=false,result,series=[],start,end,interval}:{ready?:()=>void;exit?:Fill;split?:number;bounds?:Bounds;secondary?:boolean;peer?:DrawingManager;drawings?:DrawingManager;fill?:Fill;busy?:boolean;result?:Omit<Result,'attribution'>;series?:PoolSeries[];start:number;end:number;interval:number}=$props();
  const poolByAddress=$derived(new Map(series.map(({pool})=>[pool.address,pool])));
  const detail=$derived(series.length===1 && !result);
  const focusStart=$derived.by(()=>{
    if(!result?.trades.length)return;
    const first=result.trades.reduce((time,t)=>Math.min(time,t.entry.time),result.end);
    const bucket=Math.floor(first/result.interval)*result.interval;
    if(bucket>result.start && (split===undefined||bucket<split))return bucket;
  });
  let logOverride=$state<boolean>();
  let host:HTMLDivElement,panel:HTMLElement;
  let pct=$state(true),compare=$state(false),dots=$state(false),expanded=$state(false);
  let legend=$state<{profit:string;benchmark:string;log:boolean}>();
  function update(){
    legend=chart?.pnl?.update(pct,compare,dots,logOverride);
  }
  async function expand(){
    if(document.fullscreenElement===panel)await document.exitFullscreen();
    else if(expanded)expanded=false;
    else if(document.fullscreenEnabled){
      try{await panel.requestFullscreen();}
      catch(issue){console.warn('Using workspace fullscreen',issue);expanded=true;}
    }else expanded=true;
  }
  let cursor=$state.raw<Caption>();
  const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
  const price=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumSignificantDigits:6});
  let error=$state('');
  let mounting=$state(true);
  let chart:ReturnType<typeof mountBacktestChart>|undefined;
  let pinned=$state.raw<Fill>(),highlight=$state.raw<Fill>();
  export function preview(item?:Fill){
    highlight=item ?? pinned;
    chart?.show(highlight);
  }
  export function cursorFill(){return cursor?.focus;}
  export function cursorTime(){return cursor?.time;}
  export function selectedId(){return pinned?.id;}
  export function focusTrade(item:Fill){
    if(pinned?.id===item.id)return restore();
    if(!chart)return;
    pinned=highlight=item;
    chart.zoom(item);
    host.scrollIntoView({block:'nearest'});
  }
  function restore(){
    pinned=highlight=undefined;
    chart?.restore();
  }
  onMount(()=>{
    let active=true,frame=0;
    void import('./_29_lightweight').then(({mountBacktestChart})=>{
      if (active) {chart=mountBacktestChart(host,{exit,split,bounds,fill,result,series,start,end,interval},value=>cursor=value,manager=>drawings=manager);update();if(focusStart!==undefined)chart.period(focusStart);}
    }).catch(issue=>{console.error('Backtest chart initialization failed',issue);if(active&&!notify('Backtest chart','Charts could not load.'))error='Charts could not load.';}).finally(()=>{if(active)mounting=false});
    if(ready){
      const painted=ready;
      const wait=()=>{if(chart||error)frame=requestAnimationFrame(painted);else frame=requestAnimationFrame(wait)};
      frame=requestAnimationFrame(wait);
    }
    return ()=>{active=false;cancelAnimationFrame(frame);chart?.dispose();};
  });
</script>
<svelte:document onfullscreenchange={()=>expanded=document.fullscreenElement===panel} onkeydown={e=>{if(expanded&&e.key==='Escape'&&!document.fullscreenElement)expanded=false}}/>
<section bind:this={panel} class:expanded class:performance={!!result} class="pane"  class:secondary class:detail aria-label={detail?"Trade candles":result?'Backtest chart with synchronized panes':'Backtest chart'}>
  {#if result}
    <div data-pnl>
      <button type="button" class="hold" aria-pressed={compare} title="Equal cash per eligible pool, invested at its first available open from the backtest start. Last known close carried forward. Excludes fees and slippage." onclick={()=>{compare=!compare;logOverride=undefined;update()}}>Buy &amp; hold<strong aria-hidden={!compare}>{legend?.benchmark}</strong></button>
      <button type="button" class="dots" aria-label="Trade dots" title="Trade dots · Zoom in to separate nearby fills" aria-pressed={dots} onclick={()=>{dots=!dots;update()}}>
        <svg viewBox="0 0 20 16" aria-hidden="true"><path d="M3 12 10 4 17 9"/><circle cx="3" cy="12" r="2"/><circle cx="10" cy="4" r="2"/><circle cx="17" cy="9" r="2"/></svg>
      </button>
      {#each ['$','%'] as unit}
        <button type="button" aria-pressed={pct===(unit==='%')} onclick={()=>{pct=unit==='%';update()}}>{unit}</button>
      {/each}
      <button type="button" aria-pressed={!!legend?.log} title="Log equity scale · Automatic for a 10× range" onclick={()=>{logOverride=!legend?.log;update()}}>Log</button>
      <button type="button" aria-label={expanded?'Exit fullscreen':'Fullscreen'} title={expanded?'Exit fullscreen':'Fullscreen'} onclick={expand}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d={expanded?'M2 7h5V2m6 0v5h5M2 13h5v5m6 0v-5h5':'M2 7V2h5m6 0h5v5M2 13v5h5m6 0h5v-5'}/></svg>
      </button>
    </div>
  {/if}
  {#if !secondary}<DrawTools manager={drawings} {peer}/>{/if}
  <div class="canvas" bind:this={host} data-lwc-chart data-mode={detail?'detail':!result?'empty':series.length===1?'price':'portfolio'}></div>
  {#if result}
    <a class="credit" href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer" title="Data by CoinGecko API">
      Powered by <img src={gecko} alt="CoinGecko" width="17" height="17"/>
    </a>
  {/if}
  <div class="trade-bar">
    {#if pinned}
      <button type="button" class="back" title="Back to previous view" onclick={restore}><span aria-hidden="true">←</span> Back</button>
    {/if}
    {#if highlight}
    <div class="highlight" data-fill-highlight>
      <b class:sell={highlight.side==='sell'}>{highlight.side==='buy'?'Buy':'Sell'}</b>
      {poolByAddress.get(highlight.pool)?.label.split(' / ')[0]}
      · {new Date(highlight.time*1000).toISOString().slice(5,16).replace('T',' ')} UTC
    </div>
    {/if}
  </div>
  {#if busy || (result && mounting)}
    <div class="inflight" role="status" data-run-progress aria-label="Running strategy">
      <svg viewBox="0 0 56 56" width="56" height="56" aria-hidden="true" fill="none" stroke="currentColor">
        <circle cx="28" cy="28" r="26" opacity=".14"/>
        <circle class="orbit" cx="28" cy="28" r="26" stroke-width="2" stroke-linecap="round" stroke-dasharray="46 118"/>
        <g stroke-width="1.6" stroke-linecap="round">
          <path d="M20 22v17m-2-12h4v8h-4z"/>
          <path d="M28 16v19m-2-15h4v10h-4z"/>
          <path d="M36 19v15m-2-12h4v7h-4z"/>
        </g>
      </svg>
    </div>
  {/if}
  {#if cursor && !busy}
    <div class="tooltip" class:trade={cursor.trade} class:sell={cursor.side==='sell'} data-chart-tooltip>
      {#if cursor.trade && fill}<b>{cursor.side==='buy'?'Entry · Buy':'Exit · Sell'} {series[0].pool.label.split(' / ')[0]}</b>{/if}
      <strong>{cursor.at}</strong>
      {#each cursor.fills ?? [] as item}
        {@const pool=poolByAddress.get(item.pool)}
        {@const symbol=pool?.label.split(' / ')[0]}
        {@const src=pool&&icons.get(pool.baseMint)}
        <div class="trade-line" class:sell={item.side==='sell'} class:current={cursor.focus===item.id}>
          <span class="token-icon" aria-hidden="true">{symbol?.slice(0,1)}{#if src}<img {src} alt="" referrerpolicy="no-referrer" onerror={e=>e.currentTarget.setAttribute('hidden','')}/>{/if}</span>
          <b>{item.side==='buy'?'Buy':'Sell'} {symbol}</b>
          {money.format(item.quantity*item.priceUsd)} @ {price.format(item.priceUsd)}
        </div>
      {/each}
      {#each cursor.values as value}<span>{value}</span>{/each}
    </div>
  {/if}
  {#if error}<p role="alert">{error}</p>{/if}
</section>
<style>
  .pane { background:var(--tx-background);border:1px solid var(--tx-line);border-radius:8px;position:relative;isolation:isolate;min-width:0;overflow:hidden;flex-shrink:0;display:grid;grid-template-columns:38px minmax(0,1fr); }
  .pane.secondary { grid-template-columns:minmax(0,1fr); }
  .canvas { height:clamp(440px,calc(100dvh - 350px),635px);width:100%;position:relative; }
  .canvas[data-mode=empty] { height:clamp(265px,45dvh,445px); }
  .canvas[data-mode=empty]::after { content:'';position:absolute;inset:0 62px 27px 0;z-index:1;pointer-events:none;
    background:repeating-linear-gradient(to bottom,transparent 0 45px,#72798632 45px 46px); }
  .canvas :global(.series-labels) { position:absolute;inset:0;pointer-events:none;z-index:2; }
  .canvas :global(.series-labels span) { position:absolute;top:6px;left:8px;color:var(--tx-text);font-size:11px;font-weight:650; }
  .detail .canvas :global(.series-labels span:first-child) { display:none;align-items:center;gap:9px;font-size:14px;letter-spacing:-.02em; }

  .detail .canvas :global(.series-labels b) { padding:0 9px;border-radius:6px;line-height:25px;font-size:15px;font-weight:750;
    background:var(--tx-accent);color:var(--tx-background);letter-spacing:normal; }
  .canvas :global(.rail-label),.canvas :global(.rail-scale) { position:absolute;box-sizing:border-box;overflow:hidden;font-size:10px;
    color:var(--tx-muted);line-height:1;font-variant-numeric:tabular-nums; }
  .canvas :global(.rail-label) { left:-38px;width:38px;display:grid;place-items:center;pointer-events:auto;
    border-top:1px solid var(--tx-line);font-weight:650;cursor:help; }
  .canvas :global(.rail-scale) { right:0;display:flex;flex-direction:column;justify-content:space-between;padding:1px 6px; }
  .canvas :global(.rail-scale div) { white-space:nowrap; }
  .canvas :global(.oos-band){position:absolute;top:0;bottom:26px;pointer-events:none;z-index:2;background:#82afff14;border-left:1px dashed #87aff2;box-sizing:border-box}
  .canvas :global(.oos-band span){position:absolute;top:6px;color:#a8c9ff;background:#172236;padding:3px 6px;border-radius:4px;font-size:11px;font-weight:600}
  .canvas :global(.fill-guide) { position:absolute;top:0;bottom:25px;z-index:2;pointer-events:none;border-left:2px solid;box-shadow:0 0 9px currentColor; }
  .credit {position:absolute;top:40px;right:76px;z-index:2;display:flex;align-items:center;gap:4px;color:var(--tx-muted);text-decoration:none;font-size:10px}
  .credit img {object-fit:cover;object-position:left}
  .trade-bar { position:absolute;top:6px;left:45px;right:6px;z-index:5;pointer-events:none;display:flex;flex-wrap:wrap;align-items:center;gap:6px; }
  .back { order:1;margin-left:auto;pointer-events:auto;display:flex;align-items:center;justify-content:center;gap:7px;cursor:pointer;
    min-width:100px;height:34px;background:var(--tx-accent);color:var(--tx-background);border:0;border-radius:7px;padding:0 15px;font:inherit;font-size:13px;font-weight:700; }
  .back span { color:inherit;font:21px/1 sans-serif; }
  .back:hover,.back:focus-visible { background:var(--tx-text); }
  .highlight { font-size:12px;display:flex;align-items:center;gap:6px;
    background:var(--tx-control);color:var(--tx-text);border:1px solid var(--tx-line);border-radius:6px;padding:4px 8px;pointer-events:none; }
  .highlight b { color:#63d5b3; }.highlight .sell { color:#ff818f; }
  .tooltip { position:absolute;right:69px;top:7px;z-index:3;display:grid;gap:2px;max-width:60%;pointer-events:none;
    background:var(--tx-control);border:1px solid var(--tx-line);border-radius:5px;padding:4px 6px;font-size:10px; }
  .trade-line { --fill:#63d5b3;padding:3px 5px;border-radius:4px;line-height:1.35; }
  .trade-line.current { background:color-mix(in srgb,var(--fill) 14%,transparent);box-shadow:inset 2px 0 var(--fill); }
  .trade-line.sell { --fill:#ff818f; }
  .trade-line b { color:var(--fill); }
  .token-icon{display:inline-grid;place-items:center;vertical-align:middle;position:relative;overflow:hidden;border-radius:50%;width:14px;height:14px;background:var(--fill);color:#101011;font-weight:700}
  .token-icon img{position:absolute;inset:0;width:100%;height:100%}
  .tooltip.trade { --side:#63d5b3;border-color:var(--side);font-size:12px;gap:4px;padding:8px 10px;box-shadow:0 4px 16px #0005; }
  .tooltip.trade.sell { --side:#ff818f; }
  .tooltip.trade b { color:var(--side);font-size:14px; }
  .tooltip.trade strong { color:var(--tx-muted);font-weight:500; }
  @media(max-width:600px) { .tooltip.trade { right:6px;top:38px;font-size:10px;padding:5px; } }
  .inflight {position:absolute;inset:0;z-index:8;display:grid;place-items:center;pointer-events:none;
    background:color-mix(in srgb,var(--tx-background) 35%,transparent);color:var(--tx-text)}
  .inflight svg {padding:8px;border-radius:50%;background:var(--tx-background);box-shadow:0 4px 20px #0003}
  .orbit {transform-origin:center;animation:rotate 1.1s linear infinite}
  @keyframes rotate {to{transform:rotate(360deg)}}
  @media(prefers-reduced-motion:reduce){.orbit{animation:none}}
  p { color:var(--tx-muted);margin:7px;font-size:12px; }
  @media(min-width:1000px) and (min-height:720px) {
    .pane { min-height:0;grid-template-rows:minmax(0,1fr); }
    .canvas,.canvas[data-mode=empty] { height:100%;min-height:0; }
  }
  @media(max-width:600px) { .canvas {height:475px;} .canvas[data-mode=empty] {height:306px;} }
  .pane.performance { grid-template-rows:32px minmax(0,1fr); }
  .performance :is(.trade-bar,.tooltip) { top:36px; }
  .pane.expanded { position:fixed;inset:0;z-index:10000;width:100%;height:100dvh;box-sizing:border-box; }
  .expanded .canvas { height:100%;min-height:0; }
  [data-pnl] { grid-column:1/-1;display:flex;align-items:center;gap:3px;padding:0 5px;border-bottom:1px solid var(--tx-line);font-size:11px;color:var(--tx-muted);white-space:nowrap;font-variant-numeric:tabular-nums; }
  [data-pnl] button { display:flex;align-items:center;justify-content:center;gap:4px;cursor:pointer;background:transparent;color:inherit;border:0;border-radius:4px;min-width:24px;height:24px;font:inherit;padding:0 5px; }
  [data-pnl] button:hover,[data-pnl] button[aria-pressed=true] { background:var(--tx-control);color:var(--tx-text); }
  [data-pnl] .hold strong { color:#799deb; }
  [data-pnl] .hold[aria-pressed=false] strong { display:none; }
  .dots { margin-left:auto; }
  [data-pnl] svg { width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.6; }
  [data-pnl] circle {fill:currentColor}
  @container (max-width:410px) {
    [data-pnl] { font-size:10px;gap:1px;padding:0; }
    [data-pnl] button { padding:0 2px; }
  }
  :global(.work-main[inert]) [data-pnl] {visibility:hidden}
  .performance {container-type:inline-size}
</style>
