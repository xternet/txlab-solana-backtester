<script module lang="ts">
  import type { Interval,Result,StrategySpec } from '$lib/_1_strategy';
  export type Controls={ranges?:{interval:number;start:number;disabled:boolean}[];sample:boolean;hold:number;interval:Interval;intervals:readonly (readonly [Interval,string])[];
    busy:boolean;start:number;end:number;pick:(value:Interval)=>void};
</script>
<script lang="ts">
  import {getTokenIcons,tint} from './_39_tokens';
  import MarketLink from './_49_market_link.svelte';
  import { ratios } from './_44_analytics';
  import { runNote } from './_43_run_note';
  import type { reportSummary } from '../../../../src/_5_demo/_7_report';
  import type { PoolSeries } from '../../../../src';
  import { cutoff,windows } from './_40_sample/_1_provider';
  const notesId=$props.id();
  import Paged from './_88_paged.svelte';
  let showNotes=$state(false),showUniverse=$state(false);
  let {back,oos,prior=false,warnings=[],detailBar,controls,strategyName,strategy,series,summary,result}:{
    back?:()=>void;oos?:import('svelte').Snippet;prior?:boolean;warnings?:readonly string[];detailBar?:import('svelte').Snippet;
    controls:Controls;strategyName:string;strategy?:StrategySpec;series?:PoolSeries[];
    summary?:ReturnType<typeof reportSummary>;result?:Omit<Result,'attribution'>;
  }=$props();
  const execution=$derived(result?.execution);
  const risk=$derived(result?ratios(result):undefined);
  const ratio=(n:number|null)=>n===null?'—':n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2,notation:Math.abs(n)>=10000?'compact':'standard'}).replace('-','−');
  const money=(n:number)=>n.toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:0,maximumFractionDigits:2}).replace('-','−');
  const pct=(n:number)=>n.toFixed(2).replace('-','−')+'%';
  const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const icons=getTokenIcons();
  const assets=$derived(Array.from(new Map(series?.map(({pool,candles,observations})=>[pool.baseMint,
    {mint:pool.baseMint,symbol:pool.label.split(' / ')[0],missing:!(observations??candles.length)}])).values()));
  function placeList(button:HTMLButtonElement){
    const box=button.getBoundingClientRect();
    const list=button.popoverTargetElement as HTMLDivElement;
    list.style.left=Math.max(8,Math.min(box.left,window.innerWidth-256))+'px';
    list.style.top=box.bottom+5+'px';
    list.style.maxHeight=Math.min(440,window.innerHeight-box.bottom-14)+'px';
  }
  const options=$derived(windows.map(w=>{
    const range=controls.ranges?.find(r=>r.interval===w.interval);
    if(!controls.sample&&!range)return {...w,start:undefined,disabled:true,description:'Complete Setup, Assets and Strategy to switch periods.'};
    const disabled=range?.disabled===true;
    return {...w,start:range?.start??w.start,disabled,description:disabled
      ? 'No '+(w.interval===300?'5-minute':w.interval===3600?'hourly':'daily')+' coverage for this range and selection.'
      : controls.sample?w.description:w.description+' · Rerun through the current backtest end date'};
  }));
</script>
{#snippet coin(asset:typeof assets[number])}
  {@const src=icons.get(asset.mint)}
  <b class="coin">
    <i style:background={tint(asset.mint)} aria-hidden="true">{asset.symbol.slice(0,1)}
      {#if src}<img {src} alt="" referrerpolicy="no-referrer" onerror={e=>e.currentTarget.setAttribute('hidden','')}/>{/if}
    </i>
    <MarketLink address={asset.mint} label={asset.symbol}/>
  </b>
{/snippet}
<div class="summary">
  {#if strategy && execution}
    {@const days=(strategy.end-strategy.start)/86400}
    <div class="context">
    <header title="UTC"><strong>{strategyName.split(' · ')[0]}{#if strategyName.includes(' · ')}<span class="child"> · {strategyName.split(' · ')[1]}</span>{/if}</strong>
      {@render oos?.()}
      <span class="dates">{date.formatRange(new Date(strategy.start*1000),new Date(strategy.end*1000-1))}</span>
      <small>{days===1?'1 day':days+' days'}</small>
    </header>
    <div class="inputs">
      <div class="universe">Universe
        {#each assets.slice(0,2) as asset}
          {@render coin(asset)}
          {#if assets.length<=2&&asset.missing}<span class="missing">No candles</span>{/if}
        {/each}
        {#if assets.length>2}
          <button type="button" popovertarget={notesId+'-assets'} onclick={e=>placeList(e.currentTarget)}>+{assets.length-2} more</button>
        {/if}
      </div>
      {#if assets.length>2}
        <div class="universe-list" id={notesId+'-assets'} popover onbeforetoggle={e=>showUniverse=e.newState==='open'}>
          {#if showUniverse}
            <div>Universe · {assets.length.toLocaleString('en-US')} tokens</div>
            <Paged items={assets}>{#snippet children(rows)}
              {#each rows as asset (asset.mint)}
                <div>{@render coin(asset)}{#if asset.missing}<span class="missing">No candles</span>{/if}</div>
              {/each}
            {/snippet}</Paged>
          {/if}
        </div>
      {/if}
      {#if strategy.precision}<span>Fills <b>{strategy.precision==='ultra'?'Precise · 5m + 1s':'5m'}</b></span>{/if}
      <span>Starting cash <b>{money(strategy.initialCashUsd)}</b></span>
      <span>Size <b>{strategy.sizePct===undefined?money(strategy.sizeUsd):strategy.sizePct+'%'}</b></span>
      <span title={'Fees '+money(execution.feesUsd)}>Fee <b>{pct(strategy.feeBps/100)}</b></span>
      <span title={'Estimated slippage '+money(execution.slippageUsd)}>Est. slippage <b>{strategy.autoSlippage?'Auto':pct(strategy.slippageBps/100)}</b></span>
    </div>
    </div>
  {/if}
  <div class="metrics" class:loss={summary && summary.totalReturnPct<0} class:gain={summary && summary.totalReturnPct>0}>
    <dl class="primary"><dt>Return
      {#if warnings.length}
        <span class="hint" onpointerleave={e=>{if(e.pointerType!=='touch')showNotes=false}}>
          <button type="button" class="info" aria-label="Run notes" aria-describedby={notesId}
            onpointerenter={()=>showNotes=true} onfocus={()=>showNotes=true} onblur={()=>showNotes=false}
            onclick={e=>{e.currentTarget.focus();showNotes=true}} onkeydown={e=>{if(e.key==='Escape')showNotes=false}}>i</button>
          <span class="notes" id={notesId} role="tooltip" hidden={!showNotes}>
            {#each warnings as warning}<span>{runNote(warning)}</span>{/each}
          </span>
        </span>
      {/if}
    </dt><dd>{summary?pct(summary.totalReturnPct):'—'}</dd>
      {#if summary}<dd class="sub">{money(summary.pnlUsd)}</dd>{/if}
    </dl>
    <dl><dt>Sharpe</dt><dd>{summary?ratio(summary.sharpe):'—'}</dd>
      {#if risk}<dd class="sub" title="Annualized ratio · minimum 3 complete days">Sortino <b>{ratio(risk.sortino)}</b></dd>{/if}
    </dl>
    <dl><dt title="Maximum drawdown">Max DD</dt>
      <dd class:red={summary && summary.maxDrawdownPct!==0}>{summary?pct(-Math.abs(summary.maxDrawdownPct)):'—'}</dd>
      {#if risk}<dd class="sub" title="Annualized return over maximum drawdown">Calmar <b>{ratio(risk.calmar)}</b></dd>{/if}
    </dl>
    <dl><dt>Underwater</dt>
      <dd>{summary && strategy?pct(100*summary.timeUnderwaterSeconds/(strategy.end-strategy.start)):'—'}</dd>
      {#if summary}
        {@const seconds=summary.timeUnderwaterSeconds}
        <dd class="sub"><b>{seconds>=86400?Math.floor(seconds/86400)+'d '+Math.floor(seconds%86400/3600)+'h':
          seconds>=3600?Math.floor(seconds/3600)+'h '+Math.floor(seconds%3600/60)+'m':Math.floor(seconds/60)+'m '+seconds%60+'s'}</b></dd>
      {/if}
    </dl>
    <dl><dt>Fees</dt><dd>{execution?money(execution.feesUsd):'—'}</dd>
      {#if execution}<dd class="sub" title="Estimated slippage">Slippage <b>{money(execution.slippageUsd)}</b>{strategy?.autoSlippage?' · Auto':''}</dd>{/if}
    </dl>
    <dl><dt title={summary?'Traded amount '+money(summary.tradedUsd):undefined}>Trades</dt><dd>{summary?.trades ?? '—'}</dd>
      {#if summary && execution}
        {@const missed=execution.cashRejectedEntries+(execution.positionRejectedEntries===undefined?0:execution.positionRejectedEntries)+execution.expiredEntries}
        {@const attempts=summary.trades+missed}
        <dd class="sub" title={missed+' rejected or expired entries out of '+attempts+' attempts'}><b>{attempts?(100*missed/attempts).toLocaleString('en-US',{maximumFractionDigits:2})+'%':'—'}</b> unfilled</dd>
      {/if}
    </dl>
  </div>
  {#if detailBar}{@render detailBar()}{:else}
  <div class="interval-bar" class:sample={controls.sample}>
    <b>{!summary?'Backtest chart':series?.length===1?'Price':'Portfolio equity'}</b>
    {#if back}<button type="button" class="back" onclick={back}>← Back</button>{:else}
    {#each options as option}
      <button type="button" disabled={controls.busy||option.disabled} title={option.description} aria-pressed={controls.interval===option.interval && (!('start' in option) || (controls.start===option.start && (!controls.sample||controls.end===cutoff-controls.hold*86400)))}
        onclick={()=>controls.pick(option.interval)}>{option.label}</button>
    {/each}
    {/if}
    {#if controls.sample}<span>{prior?'Previous sample':'Synthetic sample'}</span>{/if}
  </div>
  {/if}
</div>
<style>
  .universe,.coin,.universe-list div { display:flex;align-items:center;gap:8px; }
  .universe { flex-wrap:wrap;row-gap:3px; }
  .universe button { font-size:11px;padding:3px 6px;background:var(--tx-control);white-space:nowrap; }
  .coin { gap:4px;min-width:0; }
  .universe .coin :global(a) { max-width:9ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap; }
  .coin i { position:relative;display:grid;place-items:center;flex:none;width:16px;height:16px;border-radius:50%;overflow:hidden;color:#101011;font:700 10px sans-serif; }
  .coin i:has(img:not([hidden])) { background:transparent!important;color:transparent; }
  .coin img { position:absolute;width:100%;height:100%;object-fit:cover; }
  .universe-list { position:fixed;inset:auto;margin:0;width:min(248px,100vw - 16px);box-sizing:border-box;padding:5px 12px;
    background:var(--tx-control);color:var(--tx-muted);border:1px solid var(--tx-line);border-radius:8px;box-shadow:0 6px 24px #0005;overflow:auto; }
  .universe-list div { min-height:30px;justify-content:space-between; }
  .universe-list div:first-child { border-bottom:1px solid var(--tx-line);margin-bottom:3px; }
  .missing { white-space:nowrap;font-size:11px; }
 .child{font-weight:450;color:var(--tx-muted)}
  .summary { container-type:inline-size;flex:none;min-width:0;font:inherit;font-size:12px;color:var(--tx-muted);font-variant-numeric:tabular-nums slashed-zero; }
  .context {display:flex;align-items:center;flex-wrap:wrap}
  .context header,.context .inputs {padding-block:0!important;margin-block:6px!important}
  header,.inputs,.interval-bar { display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px; }
  header { font-size:13px; }
  header:has(:global(.periods)) .dates {inline-size:15em;text-align:center;white-space:nowrap}
  header:has(:global(.periods)) small {box-sizing:border-box;inline-size:6.25em;text-align:center;white-space:nowrap}
  .context .inputs {flex-grow:1}
  @container(min-width:710px){
    .context header {padding-inline:0!important;margin-inline:13px 0!important}
    .context .universe {margin-right:auto}
  }
  @container(min-width:710px) and (max-width:1120px){.context .inputs {column-gap:10px!important}}
  strong { font-size:19px;letter-spacing:-.03em;color:var(--tx-text); }
  small { font-size:11px;padding:3px 6px;background:color-mix(in srgb,var(--tx-accent) 12%,transparent);border-radius:5px; }
  .inputs { margin:8px 0 12px;column-gap:18px;overflow-wrap:anywhere; }
  b { color:var(--tx-text);font-weight:550; }
  .metrics { display:grid;grid-template-columns:1.55fr 1fr 1.18fr 1.08fr 1.15fr .8fr;align-items:center;gap:10px;padding:14px clamp(12px,1.5cqw,22px);
    border:1px solid var(--tx-line);border-radius:10px;background-color:color-mix(in srgb,var(--tx-text) 3%,var(--tx-background));
    background-image:linear-gradient(105deg,color-mix(in srgb,var(--tone,transparent) 7%,transparent),transparent 48%); }
  .loss { --tone:#ff818f; }.gain { --tone:#63d5b3; }
  dl { margin:0;display:grid;gap:5px; }
  dd { margin:0;color:var(--tx-text);font-size:clamp(18px,3.35cqw,36px);font-weight:650;line-height:1.15;letter-spacing:-.035em; }
  .sub { font-size:clamp(11px,1.25cqw,13px);color:var(--tx-muted);font-weight:400;letter-spacing:normal;line-height:1.35; }
  .primary dt { display:flex;align-items:center;gap:6px;min-width:60px;height:16px; }
  .hint { position:relative;display:flex; }
  .info { width:14px;height:14px;padding:0;border-radius:50%;border:1px solid currentColor;background:none;color:var(--tx-muted);font-size:10px;font-weight:600;line-height:1;cursor:help; }
  .info:hover,.info:focus-visible { color:var(--tx-accent); }
  .notes { position:absolute;z-index:5;bottom:calc(100% + 7px);left:-42px;width:max-content;max-width:min(224px,100cqw - 76px);
    border:1px solid var(--tx-line);border-radius:6px;padding:6px 9px;background:var(--tx-control);color:var(--tx-text);font-size:12px;line-height:1.4;box-shadow:0 3px 12px #0003;overflow-wrap:anywhere; }
  .notes::after { content:'';position:absolute;inset:100% 0 -8px; }
  .notes span { display:block; }
  .notes span+span { margin-top:4px; }
  .primary dd:first-of-type { font-size:clamp(30px,5.1cqw,46px);color:var(--tone,var(--tx-text)); }
  .red { color:#ff818f; }
  .primary .sub { color:var(--tx-text);font-weight:550; }
  .interval-bar { gap:4px;margin-top:10px; }
  .interval-bar b { border-right:1px solid var(--tx-line);padding-right:10px;margin-right:6px;font-size:13px;font-weight:650; }
  .interval-bar .back {margin-left:auto;background:color-mix(in srgb,var(--tx-accent) 88%,var(--tx-background));border:1px solid transparent;font-weight:700;padding:5px 16px;color:var(--tx-background)}
  .interval-bar button:disabled {opacity:.48;cursor:not-allowed}
  .interval-bar span { margin-left:auto;color:var(--tx-accent); }
  button { font:inherit;font-weight:550;background:transparent;color:inherit;padding:5px 8px;border:0;border-radius:5px;cursor:pointer; }
  button:hover,button[aria-pressed=true] { color:var(--tx-accent);background:color-mix(in srgb,var(--tx-accent) 16%,transparent); }
  @container(max-width:710px) {
    .metrics { grid-template-columns:repeat(3,1fr);gap:14px 8px;font-size:11px; }
    .primary dd:first-of-type { font-size:clamp(20px,5.9cqw,30px); }
    dd { font-size:clamp(18px,5.1cqw,26px); }
    .primary dd { margin:0; }
    header,.inputs { gap:5px 10px; }
    strong { font-size:16px; }
    .interval-bar { font-size:11px;gap:2px; }
    .interval-bar b { font-size:12px;padding-right:6px;margin-right:3px; }
    .sample span { order:-2; } .sample b { order:-3;border:0; }
    .sample::before { content:'';flex-basis:100%;order:-1; }
    button { padding:5px; }
  }

  @container(max-width:370px) { .metrics { grid-template-columns:repeat(2,1fr); } }
</style>
