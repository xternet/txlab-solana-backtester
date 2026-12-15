<script lang="ts">
 import type {Fill} from '../../../../src';
 import {ORCA_SOL_USDC} from '../../../../src/_1_contract/_1_native_fill';
 import {dollars,type Change,type Mode,type Apply} from './_95_adjust';
 let {changes,apply,resumeHover}:{resumeHover:()=>void;changes:Record<string,Change>;apply:Apply}=$props();
 let dialog:HTMLDialogElement,selected=$state.raw<Fill>(),pair=$state(''),supported=$state(false),loading=$state(false),error=$state('');
 let step=$state('five');
 const steps=$derived([
   ['five','Find the 5m candle'],['second','Locate the first traded second'],
   ...(supported&&step!=='fallback'?[['slot','Resolve the historical slot'],['svm','Run SVM simulation']]:[]),
   step==='fallback'?['fallback','Apply 1s estimate']:['report','Update portfolio']
 ]);
 const index=$derived(steps.findIndex(([id])=>id===step));
 const change=$derived(selected&&changes[selected.id]);
 const stamp=(n:number)=>new Date(n*1000).toISOString().replace('T',' ').slice(0,19)+' UTC';
 const price=(n:number)=>'$'+n.toLocaleString('en-US',{maximumSignificantDigits:9});
 export function open(fill:Fill,label:string,dex?:string){
   selected=fill;pair=label;error='';
   supported=dex==='pumpswap'||dex==='orca'||fill.pool===ORCA_SOL_USDC;
   dialog.showModal();
 }
 async function run(mode:Mode){
   if(!selected||loading)return;
   step='five';loading=true;error='';
   try{await apply(selected,mode,next=>step=next)}
   catch(e){error=e instanceof Error?e.message:'Replay failed.'}
   finally{loading=false}
 }
</script>
<dialog bind:this={dialog} onclose={resumeHover} aria-label="Replay fill" oncancel={e=>{if(loading)e.preventDefault()}}>
 {#if selected}
   {@const original=change?.original??selected}
   <header>{selected.side==='buy'?'Buy':'Sell'} · {pair}<button type="button" aria-label="Close" disabled={loading} onclick={()=>dialog.close()}>×</button></header>
   <div>{stamp(original.time)} <b>{price(original.priceUsd)}</b></div>
   {#if change}
     <div><strong>{change.proof?'Simulated':'1s estimate'}</strong> <b>{price(change.fill.priceUsd)}</b></div>
     <div>{stamp(change.fill.time)} {#if change.proof}<span>Slot {change.proof.slot}</span>{/if}</div>
     <div>P&amp;L change <b style:color={change.delta<0?'#ff808c':'#56d9b2'}>{dollars(change.delta)}</b></div>
   {:else if loading}
     <ol aria-label="Replay progress" aria-live="polite">
       {#each steps as [id,label],i (id)}
         <li class:done={i<index} aria-current={i===index?'step':undefined}>
           <span aria-hidden="true">{i<index?'✓':''}</span>{label}
         </li>
       {/each}
     </ol>
   {:else}
     {#if supported}
       <p>Refine execution to 1s and replay against historical blockchain state.</p>
       <p class="note">Falls back to a 1s estimate if replay is unavailable.</p>
     {:else}
       <p>SVM replay is unavailable for this pool. Apply a 1s estimate.</p>
     {/if}
     <button type="button" class="action primary" onclick={()=>run(supported?'svm':'second')}>
       Replay
     </button>
   {/if}
   {#if error}<p role="alert">{error}</p>{/if}
 {/if}
</dialog>
<style>
 dialog{margin:auto;width:min(390px,92vw);height:min(286px,92dvh);overflow:auto;box-sizing:border-box;padding:21px;border-radius:12px;background:#101012;border:1px solid #38383c;color:#eee;font:13px/1.5 system-ui;box-shadow:0 12px 50px #0009}
 dialog::backdrop{background:#0009}
 header,div{display:flex;align-items:center;justify-content:space-between;gap:8px}
 header{font-size:17px;font-weight:650;margin-bottom:16px}
 header button{font-size:21px;color:#ccc}
 div,p{color:#aaaab1;margin:10px 0;font-variant-numeric:tabular-nums}
 .note{font-size:12px;font-style:italic}
 b,strong{color:white}
 button{background:none;border:0;cursor:pointer;color:inherit}
 .action{border-radius:6px;border:1px solid #444;font-weight:600;width:100%;margin-top:6px;padding:9px}
 .primary{background:white;color:#111}
 button:enabled:hover{opacity:.8}
 [role=alert]{color:#ff808c}
 ol{margin:18px 0 0;padding:0;list-style:none}
 li{display:flex;align-items:center;gap:12px;position:relative;color:#86868e;font-size:13px}
 li+li{margin-top:14px}
 li+li::before{content:'';position:absolute;left:8px;bottom:calc(50% + 9px);height:16px;width:1px;background:#39393e}
 li span{box-sizing:border-box;display:grid;place-items:center;width:17px;height:17px;border-radius:50%;border:1px solid #44444a;font:600 11px/1 system-ui}
 .done{color:#c0c0c6}
 .done span{color:#56d9b2;background:#14332b;border-color:#235846}
 li[aria-current]{color:white;font-weight:600}
 li[aria-current] span{border:2px solid #47474c;border-top-color:white;animation:spin .8s linear infinite}
 @media(prefers-reduced-motion:reduce){li[aria-current] span{animation:none}}
 @keyframes spin{to{transform:rotate(360deg)}}
</style>
