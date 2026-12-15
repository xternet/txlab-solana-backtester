<script lang="ts">
  import {BacktesterUnavailable} from './_1_candle_response';
  import {numericLimits} from './_87_numeric';
 import {remember,scope} from "./_58_session.svelte";
  import { onMount,tick,untrack,type Snippet } from 'svelte';
  import { FORM_INTERVALS,formIntervals,MAX_FORM_POOLS } from '../../../../src/_5_demo/_6_form';
  import { compileFormula,legacyEntryFormula,legacyExitFormula } from '../../../../src/_3_engine/_2_formula';
  import { showcaseStrategy } from '../../../../src/_5_demo/_8_showcase';
  import { FORM_SCHEMA,readFormDocument,type FormDocument } from '../../../../src/_5_demo/_9_document';
  import Builder from './_52_builder.svelte';
  import AI from './_22_ai_strategy.svelte';
  type Setup=FormDocument & {maxHoldSeconds?:number};
  import Settings from './_37_backtest_panel/_3_settings.svelte';
  import type { Controls } from "./_41_summary.svelte";
  import { cutoff,sampleStrategy,windows,sampleAvailable } from './_40_sample/_1_provider';
  import Splitter from './_38_splitter.svelte';
  let panelSize=$state<number>();
  import Picker from './_31_picker.svelte';
  import { BacktestTiming } from './_37_backtest_panel';
  import FormulaEditor from './_32_formula_editor.svelte';
  import { describeFormula } from '../../../../src/_3_engine/_2_formula/_3_describe';
  import AISummary from './_33_ai_summary.svelte';
  import type { PoolChoice } from '../../../../src/_2_data/_1_pools';
  import { dateInput,readStrategy } from '$lib/_1_strategy/_1_request';
  import type { Interval } from '$lib/_1_strategy';
  type Draft={start:number;end:number;filters:FormDocument['filters'];verify:boolean};
  type Catalog={ranges?:Controls['ranges'];steps?:number[];count:number;scope:string;partial:boolean;missing:number;rows:PoolChoice[]};
  import {runErrors} from './_92_run_error.svelte'; const report=runErrors();
  let {progress='',exitButton,alias=$bindable(),preview,changed=false,runError,initialPools,busy,previewPools,onRun,onEdit,mainResult,apply,preset,sample=false}: {progress?:string;exitButton?:Snippet;alias:string;preview:boolean;changed?:boolean;runError:string;initialPools?:string[];sample?:boolean;busy:boolean;previewPools:(draft:Draft,signal:AbortSignal)=>Promise<Catalog>;
    onRun:(doc:FormDocument,name:string,days:number,manual:boolean)=>void;onEdit:(key?:string)=>void;mainResult?:Snippet<[Controls]>;apply:(doc:FormDocument)=>void;preset?:Setup}=$props();
  scope(untrack(()=>sample?'sample':'real'));
  const prefix=$props.id();
  const example=untrack(()=>preset?.strategy ?? ({...(sample?sampleStrategy:showcaseStrategy),sizePct:2,feeBps:30,slippageBps:100}));
  import './_54_focus.css';
  import {reveal} from './_55_reveal';
  let panel:HTMLElement,timing:{extend:(until:number)=>void;shortcut:(n:number,value:Interval)=>void};
  let form:HTMLFormElement; let picker=$state<{open:()=>void}>();
  let assets:HTMLDialogElement,ai:HTMLDialogElement;
  const original=untrack(()=>preset?.filters);
  let ranking=$state(original?.volumeRank?{volumeRank:original.volumeRank,top:original.top,basket:original.basket,cohort:original.cohort}:undefined);
  let chosen=$state<string[] | undefined>(untrack(()=>preset ? preset.filters.poolAddresses : initialPools ?? []));
  let picked=$state(false); function choose(value:string[]) { chosen=value;picked=true;review(); }
  const latest=untrack(()=>sample?cutoff:Math.floor(Date.now()/86400000)*86400);
  let start=$state(dateInput(untrack(()=>preset?example.start:latest-30*86400))),finish=$state(dateInput(untrack(()=>preset?example.end-86400:latest-86400))),hold=$state(untrack(()=>preset?0:6)),interval=$state<Interval>(example.interval);
  let entry=$state(untrack(()=>sample||preset?example.entryFormula ?? legacyEntryFormula(example.entry):'')),exit=$state(untrack(()=>sample||preset?example.exitFormula ?? legacyExitFormula(example.exit):''));
  let sizeMode=$state(example.sizePct===undefined?'usd':'pct'); let script=$state(untrack(()=>preset!==undefined)),sheet=$state(false),selected=$state(untrack(()=>!preset&&sample?'Momentum · Price gain':''));
  let seconds=$state(untrack(()=>preset?.maxHoldSeconds ?? 0));
  let retryCount=$state(false),builder:ReturnType<typeof Builder>,savedRules=$state<{entry:string;exit:string}>();
  const fullExit=$derived(sample||script||seconds<=0?exit:exit+' or bars_held >= '+Math.ceil(seconds/interval));
  function switchMode(next:boolean){
    if(next===script)return;
    if(!next){savedRules={entry,exit};script=false;builder.sync()}
    else {const fallback={entry,exit:fullExit};script=true;({entry,exit}=savedRules??fallback);editFormula()}
  }
  const entryCheck=$derived(check(entry,'entry')),exitCheck=$derived(check(exit,'exit'));
  let catalog=$state<Catalog | undefined>(),countError=$state(''),failure=$state('');
  let removedDefault=false;
  remember('inputs',()=>({optionalHold:true,savedRules,ranking,start,finish,hold,interval,chosen,picked,entry,exit,sizeMode,script,selected,seconds,panelSize}),data=>{({savedRules,ranking,start,finish,hold,interval,chosen,picked,entry,exit,sizeMode,script,selected,seconds,panelSize}=data);
    if(!data.optionalHold&&seconds===(sample?43200:216000)&&!preset){seconds=0;removedDefault=true}
  });
  remember('catalog',()=>({catalog:ranking?undefined:catalog}),data=>{({catalog}=data)});
  const addresses=$derived(ranking?(catalog?.rows.map(row=>row.address)??[]):chosen ?? catalog?.rows.map(row=>row.address) ?? []);
  let hydrated=$state(false),switching=$state(false); let timer:ReturnType<typeof setTimeout>,controller:AbortController;
  const unix=(value:string)=>Date.parse(value)/1000, until=$derived(unix(finish)+(1-hold)*86400);
  const end=$derived(Number.isInteger(hold)&&hold>=0&&unix(finish)<latest&&until>unix(start)?dateInput(until):'');
  const menu=$derived(formIntervals(unix(start),unix(end),latest)
    .filter(i=>!sample?(catalog?.steps?.includes(i)??true):windows.some(w=>w.interval===i)&&sampleAvailable(unix(start),unix(end),addresses)));
  const day=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
  const dates=$derived(menu.length ? day.formatRange(new Date(start),new Date(end)) : 'Choose dates');
  const missing=$derived(!ranking&&chosen?.length===0?(!script&&!selected?'Select assets and a strategy':'Select at least one asset'):!script&&!selected?'Choose a strategy':!entry.trim()||!exit.trim()?'Enter buy and sell rules':'');
  const valid=$derived(!missing && (seconds>=0||(!sample&&script)) && catalog!==undefined && catalog.count>0 && (ranking||catalog.count<=MAX_FORM_POOLS) && !catalog.partial && (ranking||chosen===undefined || chosen.length>0) && menu.includes(interval) && !entryCheck.error && !exitCheck.error);
  const intervals=$derived(FORM_INTERVALS.filter(([value])=>sample?windows.some(w=>w.interval===value):menu.includes(value)));
  const candleLabel=$derived(intervals.find(([value])=>value===interval)?.[1] ?? 'Select');
  function check(text:string,mode:'entry'|'exit') {
    if(!sample&&/\bliquidity\b/.test(text))return {error:'Historical liquidity is unavailable in Studio.',reading:''};
    try { return {error:'',reading:describeFormula(compileFormula(text,mode))}; }
    catch (issue) { return {error:issue instanceof Error?issue.message:'Enter a true or false formula.',reading:''}; }
  }
  const draft=(input:FormData):Draft=>({start:unix(start),end:unix(end),verify:false,
    filters:ranking?{...ranking,includeDead:true}:{...(!picked&&!original?.volumeRank?original:undefined),poolAddresses:chosen,includeDead:input.has('includeDead')}});
  let refresh:ReturnType<typeof setTimeout>;
  function edit() {
    failure='';clearTimeout(refresh);
    tick().then(()=>{
      if(sample||preview||!valid||busy||!form?.checkValidity())return onEdit();
      onEdit(JSON.stringify([currentInputs(),hold]));
    });
    if(sample&&!preview)refresh=setTimeout(()=>{if(valid&&form.checkValidity())form.requestSubmit()},240);
  }
  function editFormula() {selected='';edit();}
  function review() { cardinality();edit(); }
  function cardinality(rerun=false) {
    clearTimeout(timer);controller?.abort();const request=controller=new AbortController();
    switching=rerun;if(!sample)catalog=undefined;
    countError='';retryCount=false;
    timer=setTimeout(async()=>{
      try {
        if (!ranking&&chosen?.length===0) return;
        if (!menu.length) throw new Error(sample&&end?'No sample data for these tokens and dates.':'Choose a completed UTC range.');
        if (!menu.includes(interval)) interval=menu.reduce((a,b)=>a<b?a:b);
        const found=await previewPools(draft(new FormData(form)),request.signal);
        if (!request.signal.aborted) {
          catalog=found;if(menu.length&&!menu.includes(interval))interval=Math.min(...menu) as Interval;
          if(!menu.length)countError='No common candle interval for these dates.';
          if(rerun&&valid){await tick();if(!request.signal.aborted)form.requestSubmit()}
        }
      } catch (issue) {
        if(request.signal.aborted)return;
        retryCount=issue instanceof BacktesterUnavailable;
        countError=issue instanceof Error ? issue.message : 'Could not count the pools.';
        if(!sample)report('Backtest assets',countError,retryCount?()=>cardinality():undefined);
      } finally {if(!request.signal.aborted)switching=false}
    },sample||rerun?0:350);
  }
  async function setIntervalRange(value:Interval) {
    const item=(sample?windows:catalog?.ranges)?.find(w=>w.interval===value);
    if(!item||(!sample&&!valid))return
    timing.shortcut(((sample?cutoff:unix(end))-item.start)/86400,value);
    if(!sample){edit();cardinality(true);return}
    await tick();if(valid)form.requestSubmit();
  }
  function changeRules(name:string,buy:string,sell:string){selected=name;entry=buy;exit=sell;edit()}
  function settings(input=new FormData(form)){
    const spec=readStrategy(input,[],[]);
    spec.universe={includeDead:!!ranking||spec.universe.includeDead,minVolumeUsd:spec.universe.minVolumeUsd,minLiquidityUsd:spec.universe.minLiquidityUsd};
    spec.exit={};
    spec.entryFormula=entry;
    spec.exitFormula=fullExit;
    if (sizeMode==='pct') spec.sizePct=Number(input.get('sizePct'));
    const max=input.get('maxPositions');
    if (typeof max==='string' && max!=='') spec.maxPositions=Number(max);
    return spec;
  }
  const currentInputs=(input=new FormData(form)):Setup=>({schema:FORM_SCHEMA,...draft(input),strategy:settings(input)});
  const aiDraft=()=>missing?currentInputs():readDocument();
  export function readDocument():Setup {
    if(missing)throw Error(missing);if((!script||sample)&&seconds<0)throw Error("Check max hold.");
    const doc=currentInputs();
    if(sample)return {...doc,...(seconds>0?{maxHoldSeconds:seconds}:{}),verify:false};
    return readFormDocument(doc,Math.floor(Date.now()/1000));
  }
  let before:DOMRect|null=null;
  $effect(()=>{if(!preview&&before){reveal(panel,before);before=null}});
  async function submit(event:SubmitEvent) {
    event.preventDefault();clearTimeout(refresh);
    if (!valid || busy) return;
    try {
      before=preview?panel.getBoundingClientRect():null;
      await onRun(readDocument(),selected||'Custom',hold,!!event.submitter);await tick();
      if(!preview&&!runError)sheet=false;
    }
    catch (issue) { failure=issue instanceof Error?issue.message:'Check your strategy.'; if(!sample)report('Backtest settings',failure); }
  }
  onMount(()=>{hydrated=true;if(removedDefault&&!preview)onEdit();if (!sample||!catalog) cardinality();return()=>{clearTimeout(refresh);clearTimeout(timer);controller?.abort();};});
</script>
<form use:numericLimits bind:this={form} onsubmit={submit} class="compact-strategy" class:fresh={preview}>
  {#snippet actions()}
    {@const message=failure||runError||countError||(catalog?.count===0?'No pools match.':'')}
  <div class="toolbar" aria-label="Strategy toolbar">
    {#if message&&sample}<p class="error" role="alert">{message} {#if retryCount&&message===countError}<button type="button" onclick={()=>cardinality()}>Retry</button>{/if}</p>{/if}
    <div class="run-wrap">
    <button type="submit" class="run" aria-describedby={missing?'run-hint':undefined} disabled={!hydrated || !valid || busy || (!preview&&!changed&&!runError)}>{#if busy}<span class="working"></span><span role="status">{progress||'Running…'}</span>{:else}Run backtest{/if}
      {#if !busy}<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>{/if}
    </button>{#if missing}<span id="run-hint" role="tooltip">{missing}</span>{/if}
    </div>
  </div>
  {/snippet}
  {#if panelSize===0}{@render actions()}
  {:else if !preview}<button class="phone-strategy pick" type="button" onclick={()=>sheet=true}>Inputs</button>{/if}
  {#if preset&&!sample}<AISummary {dates} {candleLabel} count={catalog?.count} rows={catalog?.rows} ready={valid} pending={!catalog && !countError} />{/if}
  <div class="workspace" class:collapsed={panelSize===0} style:--side={panelSize===undefined?undefined:panelSize+'%'}>
    <div class="work-main" inert={preview}>
      {@render mainResult?.({sample,hold,interval,intervals,ranges:valid?catalog?.ranges:undefined,busy:busy||switching,start:unix(start),end:unix(end),
        pick:setIntervalRange})}
    </div>
    <Splitter side bind:size={panelSize}/>
    {#if sheet}<button type="button" class="backdrop" aria-label="Close Backtest panel" onclick={()=>sheet=false}></button>{/if}
    <aside bind:this={panel} class="strategy" class:sheet aria-label="Backtest panel">
      <header class="strategy-head"><h2>Backtest</h2>
        <button type="button" class="text phone-strategy" onclick={()=>sheet=false}>Done</button>
        <button type="button" class="open-ai" aria-label="AI setup" onclick={()=>ai.showModal()}>✧ AI</button>
        {#if preview}{@render exitButton?.()}{/if}
      </header>
      <div class="combined">
      <Builder {sample} bind:this={builder} {interval} change={changeRules} custom={script} bind:seconds {edit} error={entryCheck.error}>
      {#snippet controls()}
      <div class="tabs" role="tablist" aria-label="Strategy editor views">
        <button type="button" role="tab" aria-selected={!script} onclick={()=>switchMode(false)}>Template</button>
        <button type="button" role="tab" aria-selected={script} onclick={()=>switchMode(true)}>Custom</button>
      </div>
      <input class="strategy-name" aria-label="Strategy name" placeholder="Strategy name (optional)" maxlength="64" bind:value={alias} onblur={()=>alias=alias.trim()}/>
      {#if script}
        <div class="editor" role="tabpanel" aria-label="Custom">
          <FormulaEditor id={prefix+'buy'} label="Buy when" error={entry.trim()?entryCheck.error:''} reading={entryCheck.reading} bind:value={entry} onEdit={editFormula} />
          <FormulaEditor id={prefix+'sell'} label="Sell when" error={exit.trim()?exitCheck.error:''} reading={exitCheck.reading} bind:value={exit} sell onEdit={editFormula} />
        </div>
      {/if}
      {/snippet}
      {#snippet middle()}
        {@const total=ranking?catalog?.count:addresses.length}
        <button type="button" class="open-assets" onclick={()=>{assets.showModal();picker?.open()}}>
          <span>02</span>Assets<small>{!total?'Select tokens':total<=2&&catalog?.rows.length===total?catalog.rows.map(r=>r.symbol||r.label.split(' / ')[0]).join(' · '):total.toLocaleString('en-US')+' tokens'}</small>↗
        </button>
        <details class="fold"><summary><span>03</span>Period<small>{(unix(finish)-unix(start))/86400+1} days · {hold}d OOS</small></summary>
        <BacktestTiming {example} bind:this={timing} {latest} {sample} {menu} {end} {busy} bind:start bind:finish bind:hold bind:interval {review}/>
        </details>
      {/snippet}
      </Builder>
      <Settings {sample} {example} bind:sizeMode {busy} {edit}/>
      </div>
      <dialog class="asset-dialog" aria-label="Assets" bind:this={assets}>
        <header>Assets</header>
        <Picker start={unix(start)} bind:ranking sampleTime={sample?cutoff:undefined} bind:this={picker} extend={until=>timing.extend(until)} rows={catalog?.rows} {addresses} end={unix(end)} defaultDead={example.universe.includeDead} disabled={busy}
          onChoose={choose} onChange={review}/><button type="button" class="done" onclick={()=>assets.close()}>Done</button>
      </dialog>
      <dialog class="ai-dialog" aria-label="AI setup" bind:this={ai}>
        <header>AI setup<button type="button" class="done" onclick={()=>ai.close()}>Close</button></header>
        <AI current={aiDraft} apply={doc=>{ai.close();apply(doc)}} {sample} {busy} {preset}/>
      </dialog>
    {#if panelSize!==0}{@render actions()}{/if}
    </aside>
  </div>
</form>
<style>
  .combined{min-height:0;min-width:0;overflow:auto;scrollbar-width:thin;scroll-padding-block:10px}
  .strategy-head { display:flex;align-items:center;gap:6px; } .strategy-head h2 { margin:0 auto 0 0;font-size:17px; }
  .tabs { display:flex;gap:4px;padding:4px;border-radius:9px;background:var(--tx-control); }
  .tabs button { flex:1;border-radius:6px;background:transparent;border:0;padding:5px 7px;font-size:13px;color:var(--tx-muted); }
  .tabs [aria-selected=true] { background:color-mix(in srgb,var(--tx-text) 10%,var(--tx-control));color:var(--tx-text); }
  .editor { display:grid;gap:16px;min-width:0; }
  .phone-strategy,.backdrop { display:none; }
  @media(max-width:720px) {
    .workspace { grid-template-columns:1fr; } .phone-strategy { display:block; }
    .strategy { display:none; } .backdrop { display:block;position:fixed;inset:0;z-index:20;background:#0008;border:0; }
    .strategy.sheet { position:fixed;display:grid;z-index:21;inset:auto 0 0;height:min(680px,76dvh);overflow:auto; }
  }
  @media(min-width:520px) { .toolbar { position:absolute;right:10px;top:8px; } }
  @media(min-width:721px) and (max-width:740px) { .toolbar {position:static} }
  @media(min-width:741px) { .toolbar { right:124px; } }
  .toolbar { display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0; }
  button { cursor:pointer;font:inherit;color:inherit; }
  .run { min-width:max-content;border:0;border-radius:8px;background:color-mix(in srgb,var(--tx-accent) 88%,var(--tx-background));color:var(--tx-background);font-size:13px;font-weight:700;padding:8px 11px; }
  .toolbar .run { margin-left:auto;display:flex;align-items:center;justify-content:center;gap:10px; }.run:enabled:hover { filter:brightness(1.055); }.run:disabled { opacity:.46; }
  .text { border:0;background:transparent;color:var(--tx-muted);font-size:11px;padding:2px;text-decoration:underline; }
  .error{margin:0;padding:8px 10px;border-left:2px solid #ee7180;border-radius:4px;background:#ee718015;color:var(--tx-text);font-size:12px;line-height:1.45;overflow-wrap:anywhere}
  .toolbar .run:disabled:has(.working){opacity:1}
  .working{width:12px;height:12px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:turn .8s linear infinite}
  @keyframes turn{to{transform:rotate(360deg)}}
</style>
