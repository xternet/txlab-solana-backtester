<script lang="ts">
  import {page} from '$app/state';
  import Replay from './_77_replay.svelte';
  import MarketLink from './_49_market_link.svelte';
  import type { Snippet } from 'svelte';
  import type { Fill,PoolSeries,Result } from '../../../../src';
  import { getTokenIcons } from './_39_tokens';
  const icons=getTokenIcons();
  type Check={fillId:string;expectedOut:string;outputMint:string};
  import type Charts from "./_27_backtest_charts.svelte";
  import FillDialog from './_96_fill_dialog.svelte';
  import {dollars,type Change,type Apply} from './_95_adjust';
  let dialog=$state<ReturnType<typeof FillDialog>>();
  let {apply,changes={},split,verify,busy=false,selectedId,chart,result,series,checks=[],actions,openPrice,inspect}:{apply?:Apply;changes?:Record<string,Change>;split?:number;verify?:(rows:string)=>Promise<void>;busy?:boolean;selectedId?:string;chart?:ReturnType<typeof Charts>;result:Omit<Result,'attribution'>;series:PoolSeries[];checks?:Check[];actions?:Snippet;openPrice?:(pool:string)=>void;inspect?:(fill:Fill)=>void}=$props();
  const hintId=$props.id();
  let hint:HTMLDivElement,hintText=$state('');
  function showHint(button:HTMLButtonElement,fill:Fill){
    if(!apply||changes[fill.id]||replayOpen)return;
    const rect=button.getBoundingClientRect();
    hintText='Replay to refine the '+(fill.side==='buy'?'entry':'exit')+' time to the second.';
    hint.style.right=Math.max(8,window.innerWidth-rect.right)+'px';
    hint.style.bottom=window.innerHeight-rect.top+7+'px';
    hint.showPopover();
  }
  let replayOpen=false;
  function showReplay(fill:Fill){
    if(!apply){focusFill(fill);return}
    hint.hidePopover();replayOpen=true;
    dialog?.open(fill,label(fill.pool),pools.get(fill.pool)?.dex);
  }
  function resumeHover(){
    window.addEventListener('pointermove',()=>replayOpen=false,{once:true});
  }
  const active=$derived(inspect?selectedId:chart?.selectedId());
  function focusFill(fill:Fill){if(inspect)inspect(fill);else chart?.focusTrade(fill);}
  import Analytics from './_46_analysis.svelte';
  const tabs=['Trades','By Asset','Returns','Risk','Execution','Trade analysis','Replay'] as const;
  let tab=$state<typeof tabs[number]>('Trades');
  const replay=$derived(tab==='Replay');
  let scroll=$state<HTMLDivElement>();
  const hoveredId=$derived(chart?.cursorFill());
  const hoveredTime=$derived(chart?.cursorTime());
  const columns=[['id','ID'],['time','Time (UTC)'],['token','Token'],['pool','Pool'],['side','Side'],['price','Price'],['size','Size'],['pnl','PnL'],['reason','Reason']] as const;
  type Key=typeof columns[number][0];
  let sort=$state<{key:Key;asc:boolean}>({key:'time',asc:true});
  const setSort=(key:Key)=>sort={key,asc:sort.key===key?!sort.asc:true};
  const date=$derived(new Intl.DateTimeFormat('en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:result.trades.some(t=>t.entry.time%60||(t.exit&&t.exit.time%60))?'2-digit':undefined,timeZone:'UTC'}));
  const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
  const price=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumSignificantDigits:6});
  const reasons={stopLoss:'Stop loss',takeProfit:'Take profit',timeStop:'Time stop',signal:'Signal'};
  const pools=$derived(new Map(series.map(({pool})=>[pool.address,pool])));
  const label=(address:string)=>pools.get(address)?.label ?? address;
  const token=(address:string)=>label(address).split(' / ')[0];
  const rows=$derived(result.trades.flatMap(trade=>{
    const position=trade.id;
    const buy={position,fill:trade.entry,pnl:trade.exit?undefined:trade.pnlUsd,reason:'Entry signal'};
    return trade.exit?[buy,{position,fill:trade.exit,pnl:trade.pnlUsd,reason:trade.exitReason?reasons[trade.exitReason]:'Signal'}]:[buy];
  }).sort((a,b)=>a.fill.time-b.fill.time).map((row,id)=>({...row,id})));
  type Row=typeof rows[number];
  const value=({id,fill,pnl,reason}:Row,key:Key)=>{
    switch (key) {
      case 'id':return id;
      case 'time':return fill.time;
      case 'token':return token(fill.pool);
      case 'pool':return label(fill.pool);
      case 'side':return fill.side;
      case 'price':return fill.priceUsd;
      case 'size':return fill.quantity*fill.priceUsd;
      case 'pnl':return pnl;
      case 'reason':return reason;
    }
  };
  const sorted=$derived([...rows].sort((a,b)=>{
    const left=value(a,sort.key),right=value(b,sort.key);
    if (left===undefined) return right===undefined?0:1;
    if (right===undefined) return -1;
    const difference=typeof left==='number' && typeof right==='number'?left-right:String(left).localeCompare(String(right));
    return sort.asc?difference:-difference;
  }));
  const rowHeight=42;
  let offset=$state(0),viewport=$state(0);
  const large=$derived(sorted.length>80);
  const start=$derived(large?Math.max(0,Math.min(sorted.length-1,Math.floor(offset/rowHeight/6)*6)-10):0);
  const end=$derived(large?Math.min(sorted.length,start+Math.ceil(viewport/rowHeight)+22):sorted.length);
  const bucket=(fill:Fill)=>Math.floor(fill.time/result.interval)*result.interval;
  const positions=$derived.by(()=>{
    const index=new Map<number,Map<string,number>>();
    sorted.forEach(({fill},i)=>{
      const time=bucket(fill);
      if(!index.has(time))index.set(time,new Map());
      index.get(time)!.set(fill.id,i);
    });
    return index;
  });
  $effect(()=>{
    const node=scroll;
    if(!node||tab!=='Trades'||hoveredTime===undefined)return;
    const matches=positions.get(hoveredTime);
    if(!matches)return;
    const target=(hoveredId===undefined?undefined:matches.get(hoveredId))??matches.values().next().value;
    if(typeof target!=='number')return;
    const frame=requestAnimationFrame(()=>{
      if(replayOpen)return;
      const available=node.clientHeight-node.querySelector('thead')!.offsetHeight;
      const top=target*rowHeight;
      if(top<node.scrollTop||top+rowHeight>node.scrollTop+available){
        node.scrollTop=top-(available-rowHeight)/2;
        offset=node.scrollTop;
      }
    });
    return ()=>cancelAnimationFrame(frame);
  });
</script>
{#snippet asset(address:string,showPair:boolean,iconOnly=false)}
  {@const pool=pools.get(address)}
  {#if pool}
    <span class="icons" aria-hidden="true">{#each (showPair?[pool.baseMint,pool.quoteMint]:[pool.baseMint]) as mint,index}
      {@const src=icons.get(mint)}
      <span class="coin">{pool.label.split(' / ')[index]?.slice(0,1)}
        {#if src}<img src={src} alt="" width="16" height="16" loading="lazy" referrerpolicy="no-referrer" onerror={e=>e.currentTarget.setAttribute('hidden','')}/>{/if}
      </span>
    {/each}</span>
    {#if !iconOnly}<MarketLink address={showPair?pool.address:pool.baseMint} pool={showPair} label={showPair?label(address):token(address)}/>{/if}
  {:else}{label(address)}{/if}
{/snippet}
<div popover="manual" role="tooltip" class="replay-hint" id={hintId} bind:this={hint}>{hintText}</div>
{#if apply}<FillDialog bind:this={dialog} {resumeHover} {changes} {apply}/>{/if}
<div class="table-head"><div class="tabs" role="tablist" aria-label="Results tables">
  {#each tabs as name}
    {#if name!=='Replay'||(page.data.replayAvailable&&verify)}
      <button type="button" role="tab" aria-selected={tab===name} onclick={()=>{if(tab!==name){offset=0;if(scroll)scroll.scrollTop=0;tab=name}}}>{#if name==='Replay'}<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 10a8 8 0 1 1 1 7M4 5v5h5M12 8v5l3 2"/></svg> {/if}{name}</button>
    {/if}
  {/each}
</div>{@render actions?.()}</div>
{#if tab!=='Trades'&&tab!=='Replay'}
  <div class="scroll" role="tabpanel" aria-label={tab}>
    <Analytics {token} {tab} {result} {pools} {asset}/>
  </div>
{:else if !rows.length}<p>No trades matched. Try a wider date range.</p>
{:else}
  <div bind:this={scroll} bind:clientHeight={viewport} onscroll={e=>{offset=e.currentTarget.scrollTop;hint.hidePopover()}} class="scroll" role="tabpanel" aria-label={replay?'Replay fills':'Trade fills'}>
    {#if replay}
      <Replay {rows} {result} {verify} {busy} {checks} {asset}/>
    {:else}
      <table class:large aria-rowcount={sorted.length+1} aria-label="Trade fills"><thead><tr>{#each columns as [key,title] (key)}
        <th scope="col" aria-sort={sort.key===key?(sort.asc?'ascending':'descending'):undefined}>
          <button type="button" onclick={()=>setSort(key)}>{title}{#if sort.key===key}<span aria-hidden="true"> {sort.asc?'↑':'↓'}</span>{/if}</button></th>
      {/each}<th class="view" scope="col" >Fill replay</th></tr></thead>
        <tbody>
        {#if start}<tr aria-hidden="true"><td class="spacer" colspan="10" style:height={start*rowHeight+'px'}></td></tr>{/if}
        {#each sorted.slice(start,end) as {id,position,fill,pnl,reason},local (fill.id)}
          {@const i=start+local}
          {@const selected=active===fill.id}
          {@const change=changes[fill.id]}
          {@const action=selected?'Back to previous view':'View trade'}
          {@const phase=split===undefined?undefined:fill.time>=split?'OOS':'Train'}
          <tr class="trade" aria-rowindex={i+2} style:height={rowHeight+'px'} class:matched={hoveredTime===bucket(fill)} class:focused={hoveredId===fill.id} data-period={phase} class:boundary={split!==undefined&&i>0&&sort.key==='time'&&(sorted[i-1].fill.time>=split)!==(fill.time>=split)} data-fill={fill.id} data-time={bucket(fill)} data-side={fill.side} class:selected onpointerenter={()=>chart?.preview(fill)} onpointerleave={()=>chart?.preview()}
            onpointerup={e=>{if(e.button===0 && e.target instanceof Element && !e.target.closest('button,a'))focusFill(fill);}}>
            <td class="trade-id" title={"Position "+position}>{id}</td>
            <td><button type="button" class="time" title={action} onclick={()=>focusFill(fill)}>{date.format(fill.time*1000)}</button>{#if phase}<span class="phase">{phase}</span>{/if}</td><td class="token">{@render asset(fill.pool,false)}</td><th scope="row">{@render asset(fill.pool,true)}
            {#if openPrice}<button type="button" class="candles" title="Open this pool's candles" aria-label={'Chart for '+label(fill.pool)} onclick={()=>openPrice?.(fill.pool)}>
              <svg width="14" height="14" viewBox="0 0 16 16" stroke="currentColor" fill="none" aria-hidden="true"><path d="M1 12l5-6 3 3 6-7M1 14h14"/></svg>
            </button>{/if}</th>
            <td class:up={fill.side==='buy'} class:down={fill.side==='sell'}>{fill.side==='buy'?'Buy':'Sell'}</td><td title={String(fill.priceUsd)}>{price.format(fill.priceUsd)}</td><td>{money.format(fill.quantity*fill.priceUsd)}</td>
            <td class:up={pnl!==undefined&&pnl>0} class:down={pnl!==undefined&&pnl<0}>{pnl===undefined?'—':money.format(pnl).replace('-','−')}{fill.side==='buy' && pnl!==undefined?' open':''}</td><td>{reason}</td>
            <td class="view">
              <button type="button" class:replayed={!!change} disabled={busy}
                aria-describedby={apply&&!change?hintId:undefined}
                onpointerenter={e=>{if(e.pointerType!=='touch')showHint(e.currentTarget,fill)}} onpointerleave={()=>hint.hidePopover()}
                onfocus={e=>{if(e.currentTarget.matches(':focus-visible'))showHint(e.currentTarget,fill)}} onblur={()=>hint.hidePopover()}
                onkeydown={e=>{if(e.key==='Escape')hint.hidePopover()}}
                aria-label={change?(change.proof?'SVM replay ':'1s estimate ')+dollars(change.delta):undefined} onclick={()=>showReplay(fill)}>
                {#if change}
                  {#if change.proof}<b class="check" aria-hidden="true">✓</b>{:else}1s{/if} <span class:gain={change.delta>0} class:loss={change.delta<0}>{dollars(change.delta)}</span>
                {:else}{apply?'Replay':'View'}{/if}
              </button>
            </td></tr>
        {/each}
        {#if end<sorted.length}<tr aria-hidden="true"><td class="spacer" colspan="10" style:height={(sorted.length-end)*rowHeight+'px'}></td></tr>{/if}
        </tbody></table>
    {/if}
  </div>
{/if}
<style>
  .replay-hint {position:fixed;inset:auto;margin:0;padding:7px 10px;max-width:calc(100vw - 32px);pointer-events:none;background:#202023;color:#f5f5f6;border:1px solid #404044;border-radius:6px;box-shadow:0 4px 14px #0006;font:12px/1.45 system-ui}
  @media(min-width:1000px) and (min-height:720px){.scroll:has(> :global(.histogram)){container-type:size}}
  .trade { cursor:pointer;white-space:nowrap; }
  .scroll {overflow-anchor:none}
  .spacer {padding:0;border:0}
  .large {table-layout:fixed;min-width:1060px}
  table.large[aria-label="Trade fills"] thead th:first-child {width:48px}
  .large thead th:nth-child(2),.large thead th:nth-child(4) {width:155px}
  .large thead th:nth-child(5) {width:50px}
  .large .trade :is(td,th) {overflow:hidden;text-overflow:ellipsis}
  .candles { margin-left:6px;vertical-align:middle;color:var(--tx-muted); }
  .trade-id { color:var(--tx-muted);font-variant-numeric:tabular-nums slashed-zero; }
  .phase{margin-left:7px;font-size:10px;color:var(--tx-muted)}
  .trade[data-period=OOS] .phase{color:#87aff2;font-weight:600}
  .trade.boundary :is(th,td){border-top:1px dashed #87aff2}
  .trade-id,table[aria-label="Trade fills"] thead th:first-child { width:1%;white-space:nowrap; }
  tbody tr:not(.trade):hover { --row:color-mix(in srgb,var(--tx-accent) 18%,var(--tx-background)); }
  .trade[data-side=buy] { --side:#63d5b3; }
  .trade[data-side=sell] { --side:#ff818f; }
  .trade.matched { --row:color-mix(in srgb,var(--side) 24%,var(--tx-background)); }
  .trade.focused,.trade:hover,.trade:active,.trade.selected,.trade:has(:focus-visible) {
    --row:color-mix(in srgb,var(--side) 39%,var(--tx-background));
  }
  .trade.matched td:first-child,.trade:is(:hover,:active,.selected,:has(:focus-visible)) td:first-child {
    box-shadow:inset 3px 0 var(--side);
  }
  tbody tr,.trade .view { background:var(--row,var(--tx-background)); }
  .view { position:sticky;right:0;width:123px;text-align:center;padding:0; }
  thead .view { z-index:4; }
  .trade .view button {font:inherit;font-size:12px;color:#eee;background:#19191c;border:1px solid #38383b;padding:2px 8px;border-radius:5px;cursor:pointer}
  .trade .view button:not(.replayed):hover {background:#323235}
  .trade .view button.replayed {background:transparent;color:var(--tx-text);border:0;box-shadow:none;text-decoration:none;font-weight:650;font-variant-numeric:tabular-nums}
  .replayed .check {color:#56d9b2;font-size:14px;line-height:1;font-weight:800;margin-right:2px}
  .replayed .gain {color:#63d5b3}
  .replayed .loss {color:#f18a9a}
  .trade .time { text-decoration:none; }
  .table-head {display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:7px;border-bottom:1px solid var(--tx-line);}
  .tabs { display:flex;gap:3px;overflow-x:auto;max-width:100%;white-space:nowrap;scrollbar-width:thin; }
  .tabs button { background:transparent;border:0;border-bottom:2px solid transparent;padding:4px 7px;font-size:12px;color:var(--tx-muted);cursor:pointer; }
  .tabs [aria-selected=true] { border-color:var(--tx-accent);color:var(--tx-text); }
  .scroll { overflow:auto;max-height:230px; }
  table { width:100%;border-collapse:collapse;font-size:11px;text-align:left; }
  th,td { padding:5px;border-bottom:1px solid var(--tx-line); }
  thead th { position:sticky;top:0;z-index:3;background:color-mix(in srgb,var(--tx-text) 9%,var(--tx-background));
    color:var(--tx-muted);box-shadow:inset 0 -1px var(--tx-line); }
  thead th button { color:inherit; }
  table button { padding:0;background:transparent;border:0;color:var(--tx-text);font:inherit;cursor:pointer;text-align:left; }
  tbody th,tbody button,.token { white-space:nowrap; }
  tbody button { text-decoration:underline; }
  .up { color:#63d5b3; }
  .down { color:#f18a9a; }
  .icons { display:inline-flex;vertical-align:middle;margin-right:5px; }
  .coin { display:grid;place-items:center;position:relative;width:16px;height:16px;overflow:hidden;border-radius:50%;
    background:var(--tx-control);color:var(--tx-muted);font-size:9px;box-shadow:0 0 0 1px var(--tx-background); }
  .coin + .coin { margin-left:-3px; }
  .coin img { position:absolute;inset:0;background:var(--tx-background); }
  [aria-sort] button { color:var(--tx-accent); }
  p { color:var(--tx-muted);margin:7px 0 0;font-size:12px; }
  @media(min-width:1000px) and (min-height:720px) { .scroll { flex:1;min-height:0;max-height:none; } }
  @media(max-width:600px) { table { min-width:630px; } }
</style>
