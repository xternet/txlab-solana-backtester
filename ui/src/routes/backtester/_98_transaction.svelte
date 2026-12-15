<script lang="ts">
 import {resolve} from '$app/paths';
 let {loading=$bindable(false)}:{loading:boolean}=$props();
 let raw=$state(false),signature=$state(''),bytes=$state(''),slot=$state<number>(),error=$state('');
 let receipt=$state.raw<{signature?:string;slot?:number;status:string;fee:string;units:number;hash:string;logs?:string[]}>();
 async function replay(){
  error='';loading=true;receipt=undefined;
  try{
   const input=raw?{transactionBase64:bytes.trim(),slot}:{signature:signature.trim()};
   const r=await fetch(resolve('/backtester/run')+'?mode=fill',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({mode:'transaction',...input})});
   const data=await r.json();
   if(!r.ok)throw Error(data.message);
   receipt=data;
  }catch(e){error=e instanceof Error?e.message:'Could not replay transaction.'}
  finally{loading=false}
 }
</script>
<p>Replay a mainnet transaction from any program. This checks execution separately and leaves your backtest unchanged.</p>
<label>Input
 <select disabled={loading} bind:value={raw} onchange={()=>{error='';receipt=undefined}}>
  <option value={false}>Transaction signature</option>
  <option value={true}>Base64 transaction + slot</option>
 </select>
</label>
{#if raw}
 <label>Slot<input disabled={loading} type="number" min="1" bind:value={slot} oninput={()=>receipt=undefined}/></label>
 <label>Serialized transaction<textarea disabled={loading} maxlength="1644" bind:value={bytes} oninput={()=>receipt=undefined} placeholder="Base64 encoded transaction"></textarea></label>
{:else}
 <label>Signature<textarea disabled={loading} maxlength="88" bind:value={signature} oninput={()=>receipt=undefined} placeholder="Paste a Solana transaction signature"></textarea></label>
{/if}
<button type="button" disabled={loading||(raw?!bytes.trim()||!slot:!signature.trim())} onclick={replay}>{loading?'Replaying…':'Replay transaction'}</button>
{#if error}<p role="alert">{error}</p>{/if}
{#if receipt}
 <section>
  <strong>{receipt.signature?'Verification passed':'Simulated at slot '+receipt.slot}</strong>
  <p>Execution {receipt.status} · {receipt.units} CU · {receipt.fee} lamports</p>
  <details><summary>Receipt and logs</summary><pre>SHA-256 {receipt.hash}{'\n'}{receipt.logs?.join('\n')}</pre></details>
 </section>
{/if}
<style>
 p,label{color:#b4b4bc;margin:12px 0;display:block}
 input,textarea,select,button{box-sizing:border-box;width:100%;margin-top:5px;border:1px solid #444;border-radius:6px;padding:8px;background:#17171a;color:white;font:inherit}
 textarea{font:12px/1.5 monospace;min-height:78px;resize:vertical}
 button{background:white;color:#111;cursor:pointer;font-weight:600}
 button:disabled{opacity:.55}
 section{margin-top:14px}
 pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:150px;overflow:auto}
 [role=alert]{color:#ff808c}
</style>
