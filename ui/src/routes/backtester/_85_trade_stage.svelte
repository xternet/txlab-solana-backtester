<script lang="ts">
  import type {Snippet} from 'svelte';
  import type {PoolSeries,Trade} from '../../../../src';
  import Pair from './_78_trade_pair.svelte';
  let {trade,pools,interval,end,studio,children}:{trade?:Trade;pools:PoolSeries[];interval:number;end:number;studio:boolean;children:Snippet}=$props();
  let shown=$state.raw<Trade>();
  let host:HTMLDivElement;
  const layers=$derived(trade?(shown&&shown!==trade?[shown,trade]:[trade]):[]);
  $effect(()=>{
    if(!trade)shown=undefined;
    else host.scrollIntoView({block:'nearest'});
  });
</script>
<div class="trade-stage" bind:this={host} aria-busy={!!trade&&trade!==shown} class:inspecting={!!trade&&!!shown}>
  {@render children()}
  {#each layers as item (item)}
    <Pair trade={item} series={pools.find(s=>s.pool.address===item.pool)!} {interval} {end} {studio}
      pending={item!==shown} ready={()=>{if(trade===item)shown=item}}/>
  {/each}
</div>
<style>
  .trade-stage {position:relative;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);min-height:0;min-width:0}
  .trade-stage > :global(.pane),.trade-stage > :global(.pair){grid-area:1/1}
  .inspecting > :global(.pane),.trade-stage > :global(.pair[inert]){visibility:hidden}
  .trade-stage[aria-busy=true]::after{content:'';position:absolute;inset:0 0 auto;height:2px;z-index:5;background:linear-gradient(90deg,transparent,var(--tx-muted),transparent) 0 0/50% 100% no-repeat;animation:loading 1s .16s infinite alternate both}
  @keyframes loading{from{background-position:-100% 0}to{background-position:200% 0}}
  @media(prefers-reduced-motion:reduce){.trade-stage[aria-busy=true]::after{animation:none;background-position:center}}
  @media(max-width:999px),(max-height:719px){
    .inspecting > :global(.pane),.trade-stage > :global(.pair[inert]){position:absolute;inset:0}
  }
</style>
