<script lang="ts">
 import {page} from '$app/state';
 import Examples from './_99_examples.svelte';
 import Sample from './_40_sample/_2_workspace.svelte';
 let sampleName=$state('');
 let single=$state(false);
 import {readBacktestJson,readProgress} from './_1_candle_response';
 import {runErrors} from './_92_run_error.svelte';
 const showError=runErrors();
 import {scope,clearRun,remember,saveReport,realSettings} from "./_58_session.svelte";
  import Oos from './_60_oos.svelte';
  import Paged from './_88_paged.svelte';
  import MarketLink from './_49_market_link.svelte';
  import { resolve } from '$app/paths';
  import Summary,{type Controls} from './_41_summary.svelte';
  let strategyName=$state('');
  import CompactStrategy from './_23_compact_strategy.svelte';
  import PoolChart from './_81_pool_chart.svelte';
  import Splitter from './_38_splitter.svelte';
  let chart=$state<ReturnType<typeof Charts>>();
  let chartSize=$state<number>(),selected=$state.raw<Fill>();
  function inspect(fill?:Fill){selected=selected===fill?undefined:fill;chart?.preview();if(chartSize===0)chartSize=undefined}
  import Charts from './_27_backtest_charts.svelte';
  import { setupTokenIcons } from './_39_tokens';
  import FillTables from './_28_fill_tables.svelte';
  import { showcaseStrategy } from '../../../../src/_5_demo/_8_showcase';
  import type { FormDocument } from '../../../../src/_5_demo/_9_document';
  import Report from './_21_report.svelte';
  import { downloadReport } from './_20_report_actions';
  import { poolPerformance } from '../../../../src/_5_demo/_7_report';
  import TradeStage from './_85_trade_stage.svelte';
  import type { Fill } from '../../../../src';
  import {bothReport,type ReportData} from './_80_periods';
  type Draft={start:number;end:number;filters:FormDocument['filters'];verify:boolean};
  setupTokenIcons();
  const uid=$props.id();
  let {exitButton,archive,alias=$bindable(),runId,cached,tabs,busy=$bindable(),runName=$bindable()}:
    {archive:(source:number,report:unknown,settings:Record<string,unknown>)=>Promise<void>;alias:string;runId:number;cached:unknown;exitButton?:import('svelte').Snippet;tabs?:import('svelte').Snippet;busy:boolean;runName:string}=$props();
  import {untrack} from 'svelte';
  let progress=$state(''),draftName=$state(untrack(()=>alias));
  $effect(()=>{draftName=alias});
  const base=scope(String(untrack(()=>runId)));
  $effect(()=>{runName=page.data.studio?strategyName:sampleName});
  let inputVersion=0;
  let preset=$state.raw<FormDocument>();
  let train=$state.raw<ReportData>(),view=$state.raw<ReportData>();
  const report=$derived(view??train),split=$derived(view&&train&&view.result.start===train.result.start?train.result.end:undefined);
  import {adjust,type Mode,type Progress} from './_95_adjust';
  async function applyReplay(fill:Fill,mode:Mode,progress:Progress){
    const current=train!,reserved=current.reserved,other=fill.time>=current.result.end;
    const updated=await adjust(other?reserved!.outcome!:current,fill.id,mode,resolve('/backtester/run'),progress);
    if(train!==current)throw Error('The active report changed.');
    const next=other?{...current,reserved:{...reserved!,outcome:updated}}:updated;
    const full=split!==undefined;
    if(view)view=full?bothReport(next,next.reserved!.outcome!):next.reserved!.outcome;
    train=next;selected=undefined;
    await saveReport(base,next,strategyName,alias);
  }
  function show(next:ReportData|undefined,both:boolean){if(next&&train?.reserved?.outcome)next=train.reserved.outcome;view=both&&next?bothReport(train!,next):next;selected=undefined;poolAddress=''}
  const trade=$derived(selected&&report?.result.trades.find(t=>t.entry===selected||t.exit===selected));
  let prior=$state(false), error=$state(''), details=$state(false);
  remember('realRun',()=>({preset,prior,strategyName,chartSize}),data=>{({preset,prior,strategyName,chartSize}=data)});
  const restored=untrack(()=>cached as ReportData|undefined);
  if(restored&&!restored.panel)restored.panel=realSettings(base);
  train=restored;if(!restored)strategyName='';
  let poolAddress=$state(''),pricePane=$state<HTMLElement>(),showPools=$state(false),showPrice=$state(false);
  const pct=(n:number|null)=>n===null?'—':new Intl.NumberFormat('en-US',{style:'percent',minimumFractionDigits:2,maximumFractionDigits:2}).format(n/100).replace('-','−');
  const money=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(n).replace('-','−');
  const pools=$derived(report?.inputs.candles ?? []);
  const pool=$derived(pools.find(row=>row.pool.address===poolAddress) ?? pools.find(row=>row.pool.address===report?.result.trades[0]?.pool) ?? pools.find(row=>row.observations??row.candles.length));
  const trades=$derived(report?.result.trades.filter(trade=>trade.pool===pool?.pool.address) ?? []);
  const byPool=$derived(report ? poolPerformance(report.result,pools.map(row=>row.pool)) : []);
  const window=$derived(report?.result ?? preset?.strategy ?? showcaseStrategy);
  async function send(draft:Draft | FormDocument, signal?:AbortSignal,oos=false) {
    if('strategy' in draft&&draft.strategy.precision)draft={...draft,strategy:{...draft.strategy,precision:undefined}};
    const url=resolve('/backtester/run')+'?mode=form';
    const init={
      method:'POST',headers:{'content-type':'application/json',...('strategy' in draft?{accept:'application/x-ndjson'}:{}),...(oos?{'x-txlab-oos':'1'}:{})},body:JSON.stringify(draft),signal:signal??AbortSignal.timeout(90000),
    };
    if('strategy' in draft)progress='Preparing…';
    const reply=await fetch(url,init),output=await readProgress(reply,text=>progress=text);
    if (!reply.ok) throw new Error(typeof output.message==='string'?output.message:'No backtest response was returned.');
    return output;
  }
  async function previewPools(draft:Draft,signal:AbortSignal) { return (await send(draft,signal)).catalog; }
  function edit(key?:string) { inputVersion++;prior=!key||key!==train?.settingsKey;error=''; }
  function apply(doc:FormDocument) { clearRun(base+"real:");preset=doc;edit(); }
  async function run(draft:FormDocument,name:string,days:number,manual:boolean) {
    if (busy) return;
    busy=true;
    const submitted=inputVersion,submittedName=draftName.trim();
    error='';
    try {
      const panel=realSettings(base);
      panel.realRun={preset:$state.snapshot(preset),chartSize,prior:false,strategyName:name};
      const data:ReportData=await send(draft);
      data.draft=$state.snapshot(draft);data.panel=panel;data.settingsKey=JSON.stringify([draft,days]);
      if(train){
        const mints=(r:ReportData)=>r.inputs.candles.map(s=>s.pool.baseMint).sort().join(',');
        if((manual&&(submittedName!==alias||name!==strategyName||data.settingsKey!==train.settingsKey))||mints(train)!==mints(data))await archive(runId,train,train.panel!);
      }
      if(days>0)data.reserved={doc:$state.snapshot(draft),end:draft.end+days*86400};
      view=undefined;train=data;strategyName=name;alias=submittedName;prior=inputVersion!==submitted;poolAddress='';await saveReport(base,train,strategyName,alias); }
    catch (issue) { if(inputVersion===submitted){error=issue instanceof Error?issue.message:'Could not run the backtest.';showError('Backtest run',error)}prior=true; }
    finally { busy=false;progress=''; }
  }
  async function verify(rows:string){
    const current=report;
    if(busy||!current?.draft||!current.fingerprint)throw Error('Run this backtest again before replay.');
    busy=true;
    try {
      const response=await fetch(resolve('/backtester/run')+'?mode=form',{
        method:'POST',headers:{'content-type':'application/json','x-replay-run':current.fingerprint,'x-replay-rows':rows},
        body:JSON.stringify({...current.draft,verify:true})
      });
      const data=await readBacktestJson(response);
      if(!response.ok||!data.result)throw Error(data.message||'History changed. Run this backtest again.');
      if(current!==report)return;
      train={...current,result:data.result,summary:data.summary,replayChecks:data.replayChecks,replayMessage:data.replayMessage};
      await saveReport(base,train,strategyName,alias);
    }finally{busy=false;progress=''}
  }
  async function checkOos(data:ReportData){
    const reserved=data.reserved!;
    if(reserved.outcome?.inputs)return reserved.outcome;
    const {doc,end}=reserved,start=doc.end;
    const poolAddresses=doc.filters.poolAddresses??data.inputs.candles.map(row=>row.pool.address);
    busy=true;
    try{
      const next:ReportData=await send({...doc,start,end,verify:false,filters:doc.filters.volumeRank==='daily'?doc.filters:{includeDead:doc.filters.includeDead,poolAddresses},
        strategy:{...doc.strategy,start,end}},undefined,true);
      reserved.outcome=next;
      await saveReport(base,data,strategyName,alias);
      return reserved.outcome;
    }finally{busy=false;progress=''}
  }
  function openPrice(address:string) { poolAddress=address;pricePane?.showPopover(); }
  function download() {
    if(!report)return;
    const fillReplays=Object.values(report.changes??{}).map(({original,fill,proof,delta})=>({
      method:proof?'SVM':'1s estimate',original,fill,deltaUsd:delta,proof
    }));
    downloadReport({schema:'txlab-backtester/report-v1',strategyName:alias||strategyName,
      period:split!==undefined?'Full':view?'OOS':train?.reserved?'Train':'Full',oosStart:train?.reserved?.doc.end,
      units:{timestamps:'Unix seconds (UTC)',interval:'seconds',currency:'USD',returns:'percent'},
      summary:report.summary,inputs:report.inputs,catalog:report.catalog,
      candleCoverage:report.inputs.lazyCandles?'Partial. Some pool candles load on demand.':'Stored input candles included.',
      ...report.result,fillReplays,replayChecks:report.replayChecks},'txlab-backtest.json');
  }
</script>
<main class="form-page" data-backtester-form>
  <div class="mode"><h1>Backtester</h1>{@render tabs?.()}
  </div>
  {#if !page.data.studio}
    <Examples bind:single/>
    {#key single}<Sample bind:alias bind:runName={sampleName} initial={false} {single}/>{/key}
  {:else}
  <div class="real">
  {#key preset}<CompactStrategy {progress} {exitButton} bind:alias={draftName} preview={!report} changed={prior||draftName.trim()!==alias} runError={error} {preset} {busy} {mainResult} {apply}
    onRun={run} onEdit={edit} {previewPools} />{/key}
  {#snippet mainResult(controls:Controls)}
    <section class="result" aria-label="Your backtest result" aria-busy={controls.busy}>
      {#snippet oos()}
        {#if train}
          {@const original=train}
          {#key original.draft??original}<Oos split={original.result.end} end={train.reserved?train.reserved.end:original.result.end} {show} check={()=>checkOos(original)} {busy}/>{/key}
        {/if}
      {/snippet}
      <Summary back={trade?()=>inspect():undefined} {oos} {controls} strategyName={alias||strategyName} strategy={report?.inputs.strategy} series={pools} summary={report?.summary} result={report?.result}/>
      <div class="stack" class:chartHidden={chartSize===0} class:tableHidden={chartSize===100}
        style:--chart-size={chartSize===undefined?undefined:chartSize+'%'}>
      <TradeStage {trade} {pools} interval={window.interval} end={window.end} studio={report?.catalog?.scope==='Studio DB'}>
        {#key report?.result}<Charts {split} bind:this={chart} busy={controls.busy} result={report?.result} series={pools} start={window.start} end={window.end} interval={window.interval} />{/key}
      </TradeStage>
      <Splitter bind:size={chartSize}/>
      {#if report}
        <section class="pane fills" aria-label="Strategy fills">
          {#snippet fillActions()}
            <div class="table-actions">{#if report?.replayMessage && !prior}<span class="scope">{report.replayMessage}</span>{/if}
              <button type="button" class="link" popovertarget={uid+'-pools'}>Pools</button>
              <button type="button" class="link" popovertarget={uid+'-report'} onclick={()=>details=true}>Details</button>
              <button type="button" class="link" onclick={download} title="Download this report as JSON for AI analysis">Download</button></div>
          {/snippet}
          <FillTables apply={applyReplay} changes={report.changes} {split} {chart} {inspect} selectedId={trade?selected?.id:undefined} result={report.result} series={pools} checks={report.replayChecks} {busy} verify={!report.baseline&&!view&&report.fingerprint&&report.draft?verify:undefined} actions={fillActions} {openPrice} />
        </section>
      {:else if !preset}<p class="notice" style:visibility={busy?'hidden':'visible'}>Pick a strategy and press Run</p>{/if}
      </div>
    </section>
  {/snippet}
  {#if report}
    <div id={uid+'-report'} class="full" popover><button type="button" class="link close" popovertarget={uid+'-report'} popovertargetaction="hide">Close details</button>
      {#if details}<Report {...report} />{/if}</div>
    <div id={uid+'-pools'} class="full" popover onbeforetoggle={e=>showPools=e.newState==='open'}><button type="button" class="link close" popovertarget={uid+'-pools'} popovertargetaction="hide">Close pools</button>
      {#if showPools}<Paged items={byPool}>{#snippet children(rows)}
      <table aria-label="Pool contribution to portfolio"><thead><tr><th>Pool</th><th>Trades</th><th>Paper PnL</th><th>Portfolio return</th></tr></thead>
        <tbody>{#each rows as row (row.address)}
          <tr><th scope="row"><MarketLink pool address={row.address} label={row.label}/> <button type="button" class="link" title="Show pool price" onclick={()=>openPrice(row.address)}>Chart</button></th>
            <td>{row.trades}</td><td class:up={row.pnlUsd>0} class:down={row.pnlUsd<0}>{money(row.pnlUsd)}</td><td>{pct(row.contributionPct)}</td></tr>
        {/each}</tbody></table>
      {/snippet}</Paged>{/if}
    </div>
    <div id={uid+'-price'} class="full" popover bind:this={pricePane} onbeforetoggle={e=>showPrice=e.newState==='open'}>
      {#if pool && showPrice}<header><label><span class="sr-only">Traded pool</span><select value={pool.pool.address} onchange={event=>poolAddress=event.currentTarget.value}>
          {#each pools as row (row.pool.address)}<option value={row.pool.address}>{row.pool.label}</option>{/each}</select></label>
        <span class="marker-key"><span class="up">↑</span> Buy <span class="down">↓</span> Sell</span>
        <button type="button" class="link close" popovertarget={uid+'-price'} popovertargetaction="hide">Close chart</button></header>
        <PoolChart series={pool} {trades} {window} lazy={report?.inputs.lazyCandles} />{/if}
    </div>
  {/if}
  </div>
  {/if}
</main>
<style>
  .real:not([hidden]) { display:contents; }
  .mode { min-width:0;min-height:34px;display:flex;align-items:center;gap:4px;flex-wrap:wrap; }
  .mode h1 { margin-right:8px; }
  @media(max-width:720px){.mode h1{display:none}}
  .form-page { grid-template-columns:minmax(0,1fr);position:relative;width:100%;box-sizing:border-box;padding:8px clamp(8px,1.5vw,20px);display:grid;gap:6px;min-width:0; }
  .pane { background:var(--tx-background);border:1px solid var(--tx-line);border-radius:8px;padding:8px clamp(8px,1.3vw,15px);min-width:0; }
  header { display:flex;align-items:center;gap:7px; }
  header { min-width:0;margin-bottom:5px; }
  h1 { margin:0;font-size:clamp(16px,2vw,21px); }
  select { min-width:0;max-width:100%;padding:4px 5px;color:var(--tx-text);background:var(--tx-control);border:1px solid var(--tx-line);border-radius:5px;font:inherit;font-size:12px; }
  .marker-key,.scope,.notice { font-size:11px;color:var(--tx-muted); }
  .table-actions { display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end; }
  .notice { margin:2px 0; }
  .up { color:#63d5b3; }.down { color:#f18a9a; }
  .sr-only { position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap; }
  .result { min-width:0;display:grid;gap:6px; }
  .stack { display:contents; }
  table { width:100%;border-collapse:collapse;table-layout:fixed;font-size:12px; }
  th,td { text-align:left;padding:5px;border-bottom:1px solid var(--tx-line);overflow-wrap:anywhere; }
  .link { color:inherit;text-decoration:underline; }
  .link { cursor:pointer;font:inherit;font-size:11px;border:0;background:transparent;padding:3px; }
  .full { box-sizing:border-box;width:min(760px,calc(100vw - 16px));max-height:88vh;overflow:auto;background:var(--tx-background);color:var(--tx-text);
    border:1px solid var(--tx-line);border-radius:8px;padding:12px; }
  .full::backdrop { background:#0009; }
  .close { display:block;margin:0 0 6px auto; }
  :global(body[data-txlab-entry]:has([data-backtester-form]) .txe-tool-media) { display:none; }
  @media(min-width:1000px) and (min-height:720px) {
    .form-page { display:flex;flex-direction:column;height:100dvh; }
    .result { display:flex;flex-direction:column;min-height:0;flex:1; }
    .stack { display:grid;min-height:0;flex:1;grid-template-columns:minmax(0,1fr);
      grid-template-rows:clamp(180px,var(--chart-size,64%),100% - 122px) 12px minmax(0,1fr); }
    .stack.chartHidden { grid-template-rows:12px minmax(0,1fr); }
    .stack.tableHidden { grid-template-rows:minmax(0,1fr) 12px; }
    .chartHidden :global(.trade-stage),.tableHidden .fills,.tableHidden .notice { display:none; }
    .fills { overflow:auto;display:flex;flex-direction:column;min-height:0;flex:1; }
  }
</style>
