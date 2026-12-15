<script lang="ts">
  import {runErrors} from './_92_run_error.svelte';
  const notify=runErrors();
  import {resolve} from '$app/paths';
  import {readBacktestJson} from './_1_candle_response';
  import type {Candle,PoolSeries,Trade} from '../../../../src';
  import PricePanel from './_24_price_panel.svelte';
  import ReportChart from './_19_report_chart.svelte';
  let {series,trades,window,lazy=false,report=false}:{
    series:PoolSeries;trades:Trade[];window:{start:number;end:number;interval:number};lazy?:boolean;report?:boolean
  }=$props();
  let extra=$state.raw<Candle[]>(),message=$state('');
  const candles=$derived(lazy&&series.observations ? extra : series.candles);
  const markers=$derived(trades.flatMap(t=>t.exit?[t.entry,t.exit]:[t.entry])
    .map(fill=>({time:fill.time,value:fill.priceUsd,side:fill.side})));
  $effect(()=>{
    extra=undefined;message='';
    if(!lazy||!series.observations)return;
    const controller=new AbortController();
    const {address,baseMint}=series.pool;
    const query=new URLSearchParams({mode:'pool',interval:String(window.interval),pool:address,mint:baseMint,start:String(window.start),end:String(window.end)});
    void fetch(resolve('/backtester/run')+'?'+query,{signal:controller.signal})
      .then(async response=>{
        const data=await readBacktestJson(response);
        if(!response.ok)throw Error(data.message);
        if(!controller.signal.aborted)extra=data;
      }).catch(error=>{if(!controller.signal.aborted){message=error instanceof Error?error.message:'Could not load pool prices.';notify('Pool chart',message)}});
    return ()=>controller.abort();
  });
</script>

{#if message}<p>Price chart unavailable.</p>
{:else if !candles}<p role="status">Loading candles…</p>
{:else if !candles.length}<p>No candles in this window.</p>
{:else if report}
  {#key series.pool.address}<ReportChart title="Candle opens and trades" points={candles.map(row=>({time:row.time,value:row.open}))} unit="USD" {markers}/>{/key}
{:else}<PricePanel series={{pool:series.pool,candles}} {trades}/>
{/if}
