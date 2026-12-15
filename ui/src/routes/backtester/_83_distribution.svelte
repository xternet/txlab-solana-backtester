<script lang="ts">
  import CurveTokens from './_89_curve_tokens.svelte';
  import type {Snippet} from 'svelte';
  import {returnDistribution,type byToken} from './_44_analytics';
  type Group=ReturnType<typeof byToken>[number];
  type Point={x:number;y:number;items:Group[]};
  let {groups,token,asset,money}:{groups:Group[];token:(address:string)=>string;
    asset:Snippet<[string,boolean,boolean?]>;money:(n:number)=>string}=$props();
  let width=$state(640),height=$state(120),mode=$state('Asset count');
  let hover=$state.raw<Group>(),pin=$state<string>(),expanded=$state.raw<Group[]>();
  const current=$derived(hover ?? groups.find(g=>g.address===pin));
  const curve=$derived(mode==='Asset count'),rate=$derived(mode==='Win rate');
  const distribution=$derived(returnDistribution(groups));
  const {fit,project,ticks}=$derived(distribution);
  const id=$props.id();
  const peak=$derived(rate?100:curve?Math.max(0,...fit):groups.reduce((m,g)=>Math.max(m,g.count),0));
  const step=$derived(curve&&peak>0?Number((peak/4).toPrecision(1)):Math.max(1,Math.ceil(peak/4)));
  const levels=$derived(Math.max(1,Math.ceil(peak/step)));
  const limit=$derived(levels*step);
  const missing=$derived(rate?groups.filter(g=>g.winRate===null):[]);
  const path=$derived(fit.map((value,i)=>(i?'L':'M')+i*100/(fit.length-1)+' '+(100-100*value/limit)).join(' '));
  const points=$derived.by(()=>{
    const list:Point[]=[];
    if(!curve)for(const g of groups){
      const value=rate?g.winRate:g.count;
      if(value===null)continue;
      const x=project(g.returnPct),y=value*100/limit;
      const near=list.find(p=>Math.abs(p.x-x)*width<2400&&Math.abs(p.y-y)*height<1900);
      if(near)near.items.push(g);
      else list.push({x,y,items:[g]});
    }
    return list;
  });
  const pct=(n:number,digits=0)=>(n<0?'−':n>0?'+':'')+Math.abs(n).toFixed(digits)+'%';
  const tickLabel=(n:number)=>n.toLocaleString('en-US',{
    signDisplay:'exceptZero',notation:Math.abs(n)>=10000?'compact':'standard',maximumFractionDigits:3
  }).replace('-','−')+'%';
  function open(items:Group[]){expanded=items;hover=undefined;pin=undefined}
</script>
{#snippet dot(g:Group)}
  <button type="button" class="dot" class:up={g.net>0} class:down={g.net<0} aria-pressed={pin===g.address}
    aria-label={token(g.address)+' '+pct(g.returnPct,2)+' '+money(g.net)} onmouseenter={()=>hover=g} onmouseleave={()=>hover=undefined}
    onfocus={()=>hover=g} onblur={()=>hover=undefined} onclick={()=>pin=pin===g.address?undefined:g.address}>
    {@render asset(g.address,false,true)}
  </button>
{/snippet}
<div class="histogram">
  <div class="legend">
    {#if current}
      <span>{@render asset(current.address,false)}</span>
      <strong class:up={current.net>0} class:down={current.net<0}>{pct(current.returnPct,2)} · {money(current.net)}</strong>
      <span>{current.count} {current.count===1?'trade':'trades'}</span>
      <span>{current.winRate===null?'No closed trades':current.winRate.toFixed(1)+'% wins'}</span>
    {:else}
      <span>{groups.length} {groups.length===1?'asset':'assets'}</span>
    {/if}
    {#if curve && fit.length && !expanded}
      <span class="fit" title="Normal distribution fitted to the mean and standard deviation of asset returns">Normal fit</span>
    {/if}
    {#if expanded}<button type="button" class="back" onclick={()=>{expanded=undefined;hover=undefined;pin=undefined}}>← Distribution</button>
    {:else if missing.length}<button type="button" onclick={()=>open(missing)}>{missing.length} without closed trades</button>{/if}
    <div class="modes" role="group" aria-label="Y-axis">
      {#each ['Asset count','Trade count','Win rate'] as name}
        <button type="button" aria-pressed={mode===name} data-label={name}
          title={name==='Asset count'?'Assets per return range':name==='Trade count'?'Trades per asset':'Winning share of closed trades'}
          onclick={()=>{mode=name;expanded=undefined;hover=undefined;pin=undefined}}>{name}</button>
      {/each}
    </div>
  </div>
  {#if expanded}
    <div class="grid">{#each expanded as g}{@render dot(g)}{/each}</div>
  {:else}
    <div class="scroll">
      <div class="plot" bind:clientWidth={width} bind:clientHeight={height}>
        {#each Array(levels+1) as _,i}
          <div class="line" style:bottom={i*step*100/limit+'%'}><span>{Number((i*step).toPrecision(3))}{rate?'%':''}</span></div>
        {/each}
        {#each ticks as tick}
          <div class="tick" class:zero={tick===0} style:left={project(tick)+'%'}><span>{tickLabel(tick)}</span></div>
        {/each}
        {#if curve}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2="100" y1="0" y2="0">
              <stop offset={project(0)+'%'} stop-color="#ff7788"/><stop offset={project(0)+'%'} stop-color="#57d6b7"/>
            </linearGradient></defs>
            {#if fit.length}
              <path class="normal" d={path} fill="none" stroke={'url(#'+id+')'} stroke-width="1.7" vector-effect="non-scaling-stroke"/>
            {/if}
          </svg>
          <CurveTokens assets={groups} {project} {fit} {limit} {width} {height}
            token={g=>token(g.address)} focus={g=>hover=g} select={g=>pin=pin===g.address?undefined:g.address}/>
        {/if}
        {#each points as point}
          <div class="point" style:left={point.x+'%'} style:bottom={point.y+'%'}>
            {#if point.items.length===1}{@render dot(point.items[0])}
            {:else}
              <button type="button" class="cluster" aria-label={'Show '+point.items.length+' assets'} onclick={()=>open(point.items)}>
                {@render asset(point.items[0].address,false,true)}<b>{point.items.length}</b>
              </button>
            {/if}
          </div>
        {/each}
      </div>
    </div>
    <div class="caption" title="Net P&L divided by total entry cash.">Net return per asset</div>
  {/if}
</div>
<style>
  .histogram {font-size:12px;color:var(--tx-muted);position:sticky;left:0}
  .legend,.grid {display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:3px 4px}
  .legend {min-height:34px;position:sticky;top:34px;background:var(--tx-background);z-index:3}
  .up {color:#63d5b3}.down {color:#ff818f}
  .scroll {overflow-x:auto;scrollbar-width:thin}
  .plot {position:relative;margin:15px 38px 30px 48px;min-width:540px;height:clamp(96px,calc(26vh - 146px),360px)}
  .line,.tick {position:absolute;background:color-mix(in srgb,var(--tx-text) 10%,transparent);font-size:10px}
  .line {width:100%;height:1px}
  .tick {height:100%;width:1px}
  .line span,.tick span {position:absolute;white-space:nowrap}
  .line span {right:calc(100% + 13px);transform:translateY(-50%)}
  .tick span {top:calc(100% + 14px);transform:translateX(-50%)}
  .zero {background:repeating-linear-gradient(var(--tx-muted) 0 3px,transparent 3px 7px)}
  .fit {display:inline-flex;align-items:center;gap:6px}
  .fit::before {content:"";width:13px;border-top:2px solid currentColor}
  .caption {text-align:center;font-size:11px;padding-bottom:4px}
  svg {position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
  .point {position:absolute;transform:translate(-50%,50%)}
  .point:focus-within,.point:hover {z-index:2}
  button {position:relative;cursor:pointer;color:var(--tx-text);background:var(--tx-control);border:1px solid var(--tx-line);font:inherit;border-radius:4px;padding:3px 6px}
  .dot,.cluster {display:grid;place-items:center;width:22px;height:22px;padding:0;border-radius:50%;border-color:currentColor;background:var(--tx-background)}
  button :global(.icons) {margin:0}
  .cluster b {position:absolute;top:-4px;left:55%;padding:1px 3px;border-radius:5px;font-size:10px;background:var(--tx-text);color:var(--tx-background)}
  button:hover,button:focus-visible,button[aria-pressed=true] {outline:1px solid var(--tx-text);outline-offset:1px}
  .modes {display:flex;margin-left:auto;align-items:center;gap:2px;border:1px solid var(--tx-line);border-radius:6px;padding:2px}
  .modes button {font:inherit;white-space:nowrap;cursor:pointer;background:none;border:0;color:var(--tx-muted);padding:4px 8px;outline:none}
  .modes button:hover,.modes button[aria-pressed=true] {background:var(--tx-control);color:var(--tx-text)}
  .modes button[aria-pressed=true] {font-weight:600}
  .modes button:focus-visible {outline:1px solid var(--tx-text)}
  .modes button::after {content:attr(data-label);font-weight:600;display:block;height:0;visibility:hidden}
  @container (min-width:780px) and (min-height:1px){
    .histogram {margin-top:-34px}
    .legend {margin-left:148px;min-height:34px;box-sizing:border-box;top:0;gap:8px;white-space:nowrap}
    .plot {height:clamp(72px,100cqh - 101px,480px)}
  }
</style>
