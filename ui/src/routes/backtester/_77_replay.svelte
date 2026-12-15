<script lang="ts">
 import {runErrors} from './_92_run_error.svelte';
 const notify=runErrors();
 import {page} from '$app/state';
 import type {Snippet} from 'svelte';
 import type {Fill,Result} from '../../../../src';
 type Row={id:number;fill:Fill;pnl?:number};
 let {rows,result,checks,busy,verify,asset}:{
   rows:Row[];result:Omit<Result,'attribution'>;checks:{fillId:string;expectedOut:string;outputMint:string}[];
   busy:boolean;verify?: (selection:string)=>Promise<void>;asset:Snippet<[string,boolean]>
 }=$props();
 const modes=['Random 20','Largest 20','Worst 20 exits','All fills'];
 let mode=$state('Random 20'),single=$state(0),error=$state(''),running=$state(false);
 const byId=$derived(new Map(checks.map(check=>[check.fillId,check])));
 const selected=$derived.by(()=>{
   if(mode==='All fills')return rows;
   if(mode==='Individual')return rows.filter(r=>r.id===single);
   if(mode==='Worst 20 exits')return rows.filter(r=>r.fill.side==='sell'&&r.pnl!==undefined).sort((a,b)=>a.pnl!-b.pnl!).slice(0,20);
   const list=rows.slice();
   if(mode==='Largest 20')return list.sort((a,b)=>Math.abs(b.fill.cashDeltaUsd)-Math.abs(a.fill.cashDeltaUsd)).slice(0,20);
   for(let i=0;i<Math.min(20,list.length);i++){
     const j=i+Math.floor(Math.random()*(list.length-i));
     [list[i],list[j]]=[list[j],list[i]];
   }
   return list.slice(0,20).sort((a,b)=>a.id-b.id);
 });
 const available=$derived(page.data.replayAvailable);
 const report=$derived(result.replay);
 const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'UTC'});
 const number=new Intl.NumberFormat('en-US',{maximumSignificantDigits:7});
 async function run(){
   if(!verify||busy||running||!available||!selected.length)return;
   error='';running=true;
   try{await verify(mode==='All fills'?'all':selected.map(r=>r.id).join(','))}
   catch(issue){const message=issue instanceof Error?issue.message:'Unable to verify fills.';if(!notify('SVM replay',message))error=message}
   finally{running=false}
 }
</script>
<div class="tools">
 <strong>SVM Replay</strong>
 <select aria-label="Fills to replay" bind:value={mode} disabled={busy}>
  {#each modes as name}<option>{name}</option>{/each}
  {#if mode==='Individual'}<option value="Individual">Fill {single}</option>{/if}
 </select>
 <span>{selected.length} of {rows.length} fills</span>
 <span title="At most one CoinGecko quote lookup per fill. Time assumes 1s per simulation and 30 uncached quotes per minute.">≤ {selected.length} CG credits · ~{selected.length<20?selected.length*3+'s':Math.ceil(selected.length/20)+' min'}</span>
 <button class="verify" disabled={!available||!verify||busy||!selected.length} onclick={run}>{running?'Verifying…':'Verify execution'}</button>
</div>
{#if error}<p role="alert">{error}</p>
{:else if !verify}<p>Run the backtest again to enable verification.</p>{/if}
{#if report}
 <p>{report.counts.verified} verified · {report.verifiedCoveragePct?.toFixed(1)}% coverage
 {#if report.correctedPnlUsd!==null} · Estimated adjusted return {(100*report.correctedPnlUsd/result.initialCashUsd).toFixed(2)}%{/if}</p>
{/if}
{#if selected.length}
<table aria-label="Replay checks">
 <thead><tr><th>ID</th><th>Time (UTC)</th><th>Token</th><th>Side</th><th>Size</th><th>Modeled price</th><th>Expected out</th><th>Measured out</th><th>Difference</th><th>Status</th></tr></thead>
 <tbody>{#each selected as {id,fill} (fill.id)}
  {@const out=report?.fills[fill.id]}
  {@const expected=byId.get(fill.id)}
  {@const measured=out?.actualOut}
  <tr>
   <td><button title="Select this fill" aria-label={'Select fill '+id} disabled={busy} onclick={()=>{single=id;mode='Individual'}}>{id}</button></td>
   <td>{date.format(fill.time*1000)}</td><td>{@render asset(fill.pool,false)}</td>
   <td class:buy={fill.side==='buy'} class:sell={fill.side==='sell'}>{fill.side==='buy'?'Buy':'Sell'}</td>
   <td>${Math.abs(fill.cashDeltaUsd).toFixed(2)}</td><td>${number.format(fill.priceUsd)}</td>
   <td title={expected?.outputMint}>{expected?number.format(Number(expected.expectedOut)):'—'}</td>
   <td title={expected?.outputMint}>{measured?number.format(Number(measured)):'—'}</td>
   <td>{measured&&expected?((Number(measured)/Number(expected.expectedOut)-1)*100).toFixed(2)+'%':'—'}</td>
   <td title={out&&'reason' in out?out.reason:undefined}>{out?.status==='verified'?'Verified':out?.status==='unsupported'?'Unsupported':measured?'Estimated':'Not checked'}</td>
  </tr>
 {/each}</tbody>
</table>
{:else}<p>No closed trades in this run.</p>{/if}
<style>
 .tools{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:8px 0;font-size:12px}
 select,button{font:inherit;background:var(--tx-control);border:1px solid var(--tx-line);border-radius:5px;color:var(--tx-text);cursor:pointer;padding:5px 8px}
 button:disabled{opacity:.55;cursor:not-allowed}
 .verify{margin-left:auto;font-weight:600}
 p,span{font-size:11px;color:var(--tx-muted)}
 p{margin:0 0 8px}
 table{width:100%;font-size:11px;text-align:left;border-collapse:collapse;white-space:nowrap}
 td,th{padding:5px 9px;border-bottom:1px solid var(--tx-line)}
 th{color:var(--tx-muted);background:var(--tx-control);position:sticky;top:0;z-index:1}
 tr:hover{background:var(--tx-control)}
 td button{padding:2px 6px}
 .buy{color:#63d5b3}.sell,[role=alert]{color:#f18a9a}
 @media(max-width:600px){.tools,p{position:sticky;left:0}.tools{gap:5px 8px}}
</style>
