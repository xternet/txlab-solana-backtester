<script lang="ts">
  import {resolve} from '$app/paths';
  import {onMount} from 'svelte';
  import type {DrawingManager} from 'lightweight-charts-drawing';
  import type {Candle,PoolSeries,Trade} from '../../../../src';
  import {joinWindows} from './_82_window';
  import Charts from './_27_backtest_charts.svelte';
  let {trade,series,interval,end,studio,ready,pending}:{ready:()=>void;pending:boolean;trade:Trade;series:PoolSeries;interval:number;end:number;studio:boolean}=$props();
  const tools=$state<(DrawingManager|undefined)[]>([]);
  const utc=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'UTC'});
  const price=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumSignificantDigits:6});
  const unit=(step:number)=>step<60?step+'s':step<3600?step/60+'m':step<86400?step/3600+'h':step/86400+'d';
  type Window={interval:number;bars:Candle[]};
  let windows=$state.raw<Window[]>();
  const joined=$derived(windows&&trade.exit?joinWindows(windows[0],windows[1],trade.entry.time,trade.exit.time):undefined);
  let painted=0;
  function paintedLeg(){
    if(++painted===(joined?1:windows!.filter(w=>w.bars.length).length))ready();
  }
  const legs=$derived([trade.entry,trade.exit]);
  const last=$derived(series.candles.at(-1)?.time??(trade.mark?trade.mark.time-interval:trade.entry.time));
  onMount(()=>{
    const controller=new AbortController();

    void Promise.all(legs.map(async fill=>{
      const at=fill?fill.time:last;
      if(studio){
        const query=new URLSearchParams({pool:series.pool.address,mint:series.pool.baseMint,at:String(at),end:String(end)});
        try{
          const reply=await fetch(resolve('/backtester/run')+'?mode=trade&'+query,{signal:controller.signal});
          if(!reply.ok)throw Error('Price lookup HTTP '+reply.status);
          const data:Window|null=await reply.json();
          if(data)return data.interval===interval&&series.candles.some(c=>c.time===Math.floor(at/interval)*interval)?{interval,bars:series.candles}:data;
        }catch(error){if(!controller.signal.aborted)console.warn('Showing run candles for',series.pool.address,at,error)}
      }
      return {interval,bars:series.candles};
    })).then(data=>{if(controller.signal.aborted)return;windows=data;if(!data.some(w=>w.bars.length))ready()});
    return ()=>controller.abort();
  });
</script>
<div class="pair" class:joined={!!joined} inert={pending}>
 {#if windows}
 {#each joined?[trade.entry]:legs as fill,i}
  {@const view=joined??windows[i]}
  <article>
    <header>
      <strong class:buy={i===0} class:sell={!!i&&!!fill}>{i===0?'Buy':fill?'Sell':'Last mark'}</strong>
      {series.pool.label.split(' / ')[0]}
      {#if fill}<b>{price.format(fill.priceUsd)}</b>{:else if trade.mark}<b>{price.format(trade.mark.priceUsd)}</b>{/if}
      {#if view}<span>{unit(view.interval)}</span>{/if}
      <time>{utc.format((fill?.time??trade.mark?.time??last)*1000)} UTC</time>
      {#if joined&&trade.exit}
        <strong class="sell">Sell</strong><b>{price.format(trade.exit.priceUsd)}</b>
        <time>{utc.format(trade.exit.time*1000)} UTC</time>
      {/if}
    </header>
    {#if !view.bars.length}<p>No candles around this fill</p>
    {:else}
      <Charts ready={paintedLeg} exit={joined&&trade.exit?trade.exit:undefined} secondary={i===1} peer={i===0?tools[1]:undefined} bind:drawings={tools[i]}
        fill={fill??undefined} series={[{pool:series.pool,candles:view.bars}]} interval={view.interval}
        start={view.bars[0].time} end={view.bars.at(-1)!.time+view.interval}/>
    {/if}
  </article>
 {/each}
 {/if}
</div>
<style>
 .pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));min-height:0;gap:14px}
 article{display:grid;grid-template-rows:auto minmax(0,1fr);min-height:0;min-width:0}
 article+article{border-left:2px solid var(--tx-line);padding-left:12px}
 header{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:12px;padding:7px 4px}
 time{margin-left:auto;color:var(--tx-muted);font-size:11px}
 span{background:var(--tx-control);padding:3px 6px;border-radius:4px}
 .buy{color:#63d5b3}.sell{color:#ff818f}
 .pair :global(.canvas[data-mode=detail]){min-height:0;height:100%}
 @media(max-width:999px),(max-height:719px){.pair{height:440px}}
 @media(max-width:720px){.pair{grid-template-columns:1fr;grid-template-rows:1fr 1fr;height:660px}article+article{border:0;border-top:2px solid var(--tx-line);padding:0}}
 .pair.joined{grid-template-columns:1fr;grid-template-rows:1fr}
 .joined time{margin-left:4px}
 .joined .sell{margin-left:auto}
 @media(max-width:720px){.pair.joined{height:440px}.joined .sell{margin-left:0}.joined time{flex-basis:100%}}
</style>
