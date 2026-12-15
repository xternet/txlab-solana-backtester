<script lang="ts" generics="T">
 import {runErrors} from './_92_run_error.svelte';
 const report=runErrors();
 import {read,write} from './_58_session.svelte';
 let {split,end,sample=false,check,show,busy=false}:{split:number;end:number;sample?:boolean;check:()=>T|Promise<T>;show:(outcome:T|undefined,both:boolean)=>void;busy?:boolean}=$props();
 const fullOnly=$derived(end<=split);
 const key=$derived('viewed:'+sample+':'+split+':'+end);
 let viewed=$state(false),loading=$state(false),error=$state(''),active=$state('Train');
 let outcome=$state.raw<T>();
 $effect(()=>{viewed=read<boolean>(key)===true});
 const date=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
 async function choose(label:string){
   if(fullOnly)return;
   loading=true;error='';
   try{
     if(label!=='Train'&&!outcome){
       outcome=await check();
       viewed=true;write(key,true);
     }
     show(label==='Train'?undefined:outcome,label==='Full');
     active=label;
   }catch(issue){
     const message=issue instanceof Error?issue.message:'Could not check the reserved period.';
     if(!report('Reserved period',message))error=message;
   }
   finally{loading=false}
 }
</script>
<div class="periods" role="group" aria-label="Results period" aria-busy={loading}>
 {#each ['Train','OOS','Full'] as label}
  <button type="button" disabled={busy||loading||(fullOnly&&label!=='Full')} aria-pressed={(fullOnly?'Full':active)===label} onclick={()=>choose(label)}
   title={fullOnly?(label==='Full'?'Full backtest':'No out-of-sample period reserved'):label==='Train'?'Training period':label==='Full'?'Adds both runs’ dollar P&L. Cash and positions reset at the split.':
   date.formatRange(new Date(split*1000),new Date(end*1000-1))+' UTC'+(viewed?' · Viewed':'')}>{label}</button>
 {/each}
 {#if error}<span role="alert">{error}</span>{/if}
</div>
<style>
 .periods{display:flex;align-items:center;gap:2px;border:1px solid var(--tx-line);border-radius:6px;padding:2px}
 button{box-sizing:border-box;width:4.1em;font:inherit;font-size:12px;cursor:pointer;background:none;border:0;color:var(--tx-muted);padding:4px 9px;border-radius:4px}
 button:disabled:not([aria-pressed=true]){opacity:.42;cursor:default}
 button:enabled:hover,button[aria-pressed=true]{background:var(--tx-control);color:var(--tx-text)}
 button[aria-pressed=true]{font-weight:600}
 span{color:#ff818f;font-size:11px;max-width:28ch}
</style>
