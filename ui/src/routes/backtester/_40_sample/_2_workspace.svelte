<script lang="ts">
 import {remember,clearRun,getBase} from "../_58_session.svelte";
  import {combined} from '../_80_periods';
  import {joinWindows} from '../_82_window';
  import Oos from '../_60_oos.svelte';
  import {cutoff} from './_1_provider';
  import type { DrawingManager } from 'lightweight-charts-drawing';
  import { tick,untrack } from 'svelte';
  import type { Fill,PoolSeries } from '../../../../../src/_1_contract';
  import Charts from '../_27_backtest_charts.svelte';
  import FillTables from '../_28_fill_tables.svelte';
  import Splitter from '../_38_splitter.svelte';
  import Summary,{type Controls} from '../_41_summary.svelte';
  let preview=$state(false);
  let {alias=$bindable(),initial,single,runName=$bindable()}:{alias:string;runName:string;initial:boolean;single:boolean}=$props();
  const initialPools=untrack(()=>single?[markets[0].pool.address]:markets.map(m=>m.pool.address));
  let strategyName=$state('');
  $effect(()=>{runName=preview?'':strategyName});
  import CompactStrategy from '../_23_compact_strategy.svelte';
  import type { FormDocument } from '../../../../../src/_5_demo/_9_document';
  import { markets,sampleSeries,asPoolSeries,runSample,sampleCatalog,sampleStrategy } from './_1_provider';

  type SampleDoc=FormDocument & {maxHoldSeconds?:number};
  let preset=$state.raw<SampleDoc>();
  const base=getBase();
  function apply(doc:SampleDoc){clearRun(base+'sample:');preset=doc;run(doc,'Custom')}
  type SampleRun=ReturnType<typeof runSample>;
  let train=$state.raw<SampleRun>(),view=$state.raw<SampleRun>();
  const report=$derived(view??train),split=$derived(view&&train&&view.result.start===train.result.start?train.result.end:undefined);
  function show(next:SampleRun|undefined,both:boolean){
    back();
    if(!next||!both||!train){view=next;return}
    const joined=combined(train.result,next.result,train.series,next.series);
    view={...train,...joined,strategy:{...train.strategy,end:next.strategy.end}};
  }
  let chart=$state<ReturnType<typeof Charts>>();
  let chartSize=$state<number>();
  let error=$state('');

  type Leg={exit?:Fill;series:PoolSeries;fill?:Fill;start:number;end:number};
  let detail=$state.raw<{fill:Fill;legs:Leg[]}>();
  const price=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumSignificantDigits:6});
  const utc=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'UTC'});
  const stamp=(time:number)=>utc.format(time*1000)+' UTC';
  let right=$state<DrawingManager>();
  const bounds=$derived.by(()=>{
    if(!detail)return;
    const rows=detail.legs.flatMap(leg=>leg.series.candles);
    return {minValue:Math.min(...rows.map(c=>c.low)),maxValue:Math.max(...rows.map(c=>c.high)),
      volume:Math.max(...rows.map(c=>c.volumeUsd))};
  });
  let bar:HTMLDivElement;
  async function inspect(fill:Fill){
    if(detail?.fill.id===fill.id)return back();
    const trade=report?.result.trades.find(t=>t.entry.id===fill.id||t.exit?.id===fill.id);
    const market=markets.find(m=>m.pool.address===fill.pool);
    if(!market || !trade || !report)throw new Error('Missing sample trade for '+fill.id);
    const until=Math.min(market.until,report.result.end);
    const leg=(point:Fill|null):Leg=>{
      const start=Math.max(market.pool.createdAt,point?Math.min(point.time-500,until-1000):until-1000);
      const end=Math.min(until,start+1000);
      const series=asPoolSeries(sampleSeries(market,1,start,end));
      return {series,fill:point ?? undefined,start,end};
    };
    if(chartSize===0)chartSize=undefined;
    const buy=leg(trade.entry),sell=leg(trade.exit);
    const joined=trade.exit&&joinWindows({interval:1,bars:buy.series.candles},{interval:1,bars:sell.series.candles},trade.entry.time,trade.exit.time);
    detail={fill,legs:joined&&trade.exit?[{...buy,exit:trade.exit,series:{...buy.series,candles:joined.bars},start:joined.bars[0].time,end:joined.bars.at(-1)!.time+1}]:[buy,sell]};
    await tick();
    bar.scrollIntoView({block:'nearest'});
  }
  function back(){
    chart?.preview();
    detail=undefined;
  }
  let prior=$state(false);
  function edit(){
    detail=undefined;
    prior=true;
    error='';
  }
  let reserved=$state(0);
  let last=$state.raw<Pick<SampleDoc,'strategy'|'filters'|'maxHoldSeconds'>>();
  function run(doc:Pick<SampleDoc,'strategy'|'filters'|'maxHoldSeconds'>,name='Momentum · Price gain',days=0){
    edit();
    try {
      view=undefined;train=runSample(doc.strategy,doc.filters.poolAddresses ?? [],doc.maxHoldSeconds);
      reserved=days;last=doc;strategyName=name;prior=false;preview=false;
      if(chartSize===0||chartSize===100)chartSize=undefined;
    } catch(issue){
      error=issue instanceof Error?issue.message:'Sample run failed';
    }
  }
  function checkOos(){
    const doc=last!,start=doc.strategy.end,end=start+reserved*86400;
    return runSample({...doc.strategy,start,end},doc.filters.poolAddresses ?? [],doc.maxHoldSeconds);
  }
  remember('sampleRun',()=>({reserved,last,preview,prior,strategyName,preset,chartSize}),data=>{({reserved,last,preview,prior,strategyName,preset,chartSize}=data)});
  const previous=untrack(()=>last);
  if(previous){
    train=runSample(previous.strategy,previous.filters.poolAddresses ?? [],previous.maxHoldSeconds);
  }else{
  run({strategy:{...sampleStrategy,sizePct:2,sizeUsd:sampleStrategy.initialCashUsd*0.02,slippageBps:100,end:sampleStrategy.end-6*86400},filters:{...sampleStrategy.universe,poolAddresses:initialPools}},undefined,6);
  preview=untrack(()=>initial);
  }
</script>

<section data-sample aria-label="Synthetic sample">
  {#key preset}<CompactStrategy changed={prior} bind:alias {preview} runError={error} {initialPools} {preset} {apply} sample busy={false} previewPools={sampleCatalog} onEdit={edit} onRun={run} {mainResult}/>{/key}
  {#snippet mainResult(controls:Controls)}
  {@const range=report?.strategy ?? controls}
  <div class="sample-result">
  {#if !report}
    <span>Pick a strategy and press Run</span>
  {/if}
  {#snippet detailBar()}
    {#if detail}
      <div class="detail-bar" bind:this={bar}>
        <strong>{detail.legs[0].series.pool.label} <b class="badge">1s</b></strong>
        <span>Synthetic sample</span>
        <button type="button" class="back" title="Back to previous view" onclick={back}><span aria-hidden="true">←</span> Back</button>
      </div>
    {/if}
  {/snippet}
  {#snippet oos()}
    {#if train&&last&&reserved>0&&!preview}
      {@const end=train.strategy.end+reserved*86400}
      {@const active=markets.some(m=>last?.filters.poolAddresses?.includes(m.pool.address)&&m.until>=end&&m.pool.createdAt<end)}
      {#if active&&end<=cutoff}
        {#key train}<Oos split={train.result.end} {show} {end} check={checkOos} sample/>{/key}
      {:else}<span>No OOS data at period end</span>{/if}
    {:else if train&&!preview}
      <Oos split={train.result.end} end={train.result.end} {show} check={checkOos} sample/>
    {/if}
  {/snippet}
  <Summary {oos} {prior} warnings={report?.result.warnings} detailBar={detail?detailBar:undefined} {controls} strategyName={alias||strategyName} strategy={report?.strategy} series={report?.series} summary={report?.summary} result={report?.result}/>
  <div class="stack" class:empty={!report} class:hideChart={chartSize===0&&!!report}
    class:hideTrades={chartSize===100&&!!report} style:--split={chartSize===undefined?undefined:chartSize+'%'}>
    <div class="chart-slot" class:inspecting={!!detail}>
    {#key report}
      <Charts {split} bind:this={chart} result={report?.result} series={report?.series} start={range.start} end={range.end} interval={range.interval}/>
    {/key}
    {#if detail}
      {#key detail}
        <div class="comparison" class:joined={detail.legs.length===1}>
          {#each detail.legs as leg,index}
            <article>
              <header>
                <strong class:buy={leg.fill?.side==='buy'} class:sell={leg.fill?.side==='sell'}>
                  {leg.fill?(leg.fill.side==='buy'?'Buy':'Sell'):'Current'}
                </strong>
                <b>{price.format(leg.fill?leg.fill.priceUsd:leg.series.candles.at(-1)!.close)}</b>
                <span>{stamp(leg.fill?leg.fill.time:leg.end)}</span>
                {#if leg.exit}<strong class="sell">Sell</strong><b>{price.format(leg.exit.priceUsd)}</b><span>{stamp(leg.exit.time)}</span>{/if}
              </header>
              {#if index===0}
                <Charts exit={leg.exit} bounds={leg.exit?undefined:bounds} peer={leg.exit?undefined:right} fill={leg.fill} series={[leg.series]} start={leg.start} end={leg.end} interval={1}/>
              {:else}
                <Charts {bounds} secondary bind:drawings={right} fill={leg.fill} series={[leg.series]} start={leg.start} end={leg.end} interval={1}/>
              {/if}
            </article>
          {/each}
        </div>
      {/key}
    {/if}
    </div>
    {#if report}
      <Splitter bind:size={chartSize}/>
      <div class="fills">
        <FillTables {split} {chart} result={report.result} series={report.series} {inspect} selectedId={detail?.fill.id}/>
      </div>
    {/if}
  </div>
  </div>
  {/snippet}
</section>
<style>
  section,.sample-result { display:flex;flex-direction:column;gap:8px;flex:1;min-width:0;min-height:0;font-size:12px; }
  span { color:var(--tx-muted); }
  .fills { padding:8px 12px;border:1px solid var(--tx-line);border-radius:8px;background:var(--tx-background);color:var(--tx-text); }
  .fills { min-width:0;overflow:auto; }
  .chart-slot { min-height:0;min-width:0;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr); }
  .chart-slot > :global(section.pane) { grid-area:1/1; }
  .inspecting :global(section.pane:not(.detail)) { visibility:hidden; }
  .detail-bar { scroll-margin-top:76px;display:flex;align-items:center;gap:12px;margin-top:8px;flex-wrap:wrap; }
  .detail-bar strong { color:var(--tx-text);display:flex;align-items:center;gap:8px;font-size:14px; }
  .badge { padding:0 9px;border-radius:6px;line-height:25px;font-size:15px;background:var(--tx-accent);color:var(--tx-background); }
  .comparison :global(.series-labels > span) { display:none; }
  .comparison article+article :global(.rail-label) { display:none; }
  .comparison.joined {grid-template-columns:1fr;grid-template-rows:1fr}
  .comparison { grid-area:1/1;display:grid;grid-template-columns:calc(50% + 10px) minmax(0,1fr);gap:18px;min-height:0; }
  article + article { position:relative; }
  article + article::before { content:"";position:absolute;inset:0 auto 0 -10px;width:2px;background:color-mix(in srgb,var(--tx-accent) 48%,var(--tx-line));border-radius:2px; }
  article { display:grid;grid-template-rows:auto minmax(0,1fr);min-width:0;min-height:0;gap:5px; }
  header { min-height:28px;display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;font-size:12px; }
  header span { margin-left:auto;font-size:11px; }
  .buy { color:#63d5b3; }.sell { color:#ff818f; }
  .comparison :global(.canvas[data-mode=detail]) { min-height:0;height:100%; }
  @media(max-width:720px) {
    .comparison { grid-template-columns:1fr;grid-template-rows:repeat(2,minmax(0,1fr)); }
    article + article::before { inset:-10px 0 auto;width:auto;height:2px; }
    .inspecting { min-height:560px; }
  }
  .back { order:1;margin-left:auto;pointer-events:auto;display:flex;align-items:center;justify-content:center;gap:7px;cursor:pointer;
    min-width:100px;height:34px;background:var(--tx-accent);color:var(--tx-background);border:0;border-radius:7px;padding:0 15px;font:inherit;font-size:13px;font-weight:700; }
  .back span { color:inherit;font:21px/1 sans-serif; }
  .back:hover,.back:focus-visible { background:var(--tx-text); }
  @container(max-width:600px) {
    .detail-bar { display:grid;grid-template-columns:1fr auto;gap:3px;font-size:11px; }
    .back { grid-column:2;grid-row:1/3;height:38px; }
  }
  .stack { display:grid;gap:8px;grid-template-columns:minmax(0,1fr); }
  @media(min-width:1000px) and (min-height:720px) {
    .stack { gap:0;min-height:0;flex:1;grid-template-rows:clamp(180px,var(--split,62%),100% - 122px) 12px minmax(0,1fr); }
    .stack.empty { grid-template-rows:minmax(0,1fr); }
    .fills { display:flex;flex-direction:column;min-height:0; }
    .hideChart { grid-template-rows:12px minmax(0,1fr); }
    .hideTrades { grid-template-rows:minmax(0,1fr) 12px; }
    .hideChart .chart-slot,.hideTrades .fills { display:none; }
  }
</style>
