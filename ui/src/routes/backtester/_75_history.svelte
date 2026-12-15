<script lang="ts">
 import {readBacktestJson} from './_1_candle_response';
 let modal:HTMLDialogElement;
 let pages=$state(0),step=$state(300),remaining=$state(0),running=$state(false);
 let resolve:(yes:boolean)=>void;
 export async function send(url:string,init:RequestInit){
   let allowance=0;
   const controller=new AbortController();
   function cancel(){controller.abort();resolve(false)}
   modal.addEventListener('cancel',cancel);
   try{
     while(true){
       const headers=new Headers(init.headers);
       if(allowance){headers.set('x-fill-pages',String(allowance));headers.set('x-fill-step',String(step))}
       const res=await fetch(url,{...init,headers,signal:controller.signal});
       const data=await readBacktestJson(res);
       if(!res.ok)throw new Error(data.message);
       if(!data.estimate)return data;
       const estimate=data.estimate;
       if(estimate.fetched){
         allowance-=estimate.fetched;
         remaining=allowance;
         continue;
       }
       pages=estimate.pages;
       step=estimate.step;
       running=false;
       if(!modal.open)modal.showModal();
       const yes=await new Promise<boolean>(accept=>resolve=accept);
       if(!yes)throw new Error('History download cancelled.');
       running=true;
       remaining=allowance=pages;
     }
   }finally{
     modal.removeEventListener('cancel',cancel);
     modal.close();
   }
 }
</script>
<dialog bind:this={modal} aria-label="Historical candle estimate">
 <strong>{step===1?'1-second':'5-minute'} history</strong>
 {#if running}
  <p>Loading historical candles · {pages-remaining} / {pages} windows</p>
  <progress max={pages} value={pages-remaining}></progress>
 {:else}
  <p>{pages} missing {pages===1?'window':'windows'} · Estimated {pages} CoinGecko {pages===1?'credit':'credits'}</p>
  <small>Only missing history is fetched and saved. Additional windows require another confirmation.</small>
 {/if}
 <footer><button type="button" onclick={()=>modal.dispatchEvent(new Event("cancel"))}>Cancel</button>
 {#if !running}<button class="accept" type="button" onclick={()=>resolve(true)}>Fetch &amp; run</button>{/if}</footer>
</dialog>
<style>
 dialog{width:min(360px,85vw);box-sizing:border-box;padding:20px;border:1px solid var(--tx-line);border-radius:12px;background:var(--tx-surface);color:var(--tx-text);font-size:13px}
 dialog::backdrop{background:#0009;backdrop-filter:blur(4px)}
 strong{font-size:16px}
 small{font-size:12px;color:var(--tx-muted);line-height:1.5}
 footer{display:flex;gap:8px;justify-content:flex-end;margin-top:18px}
 button{background:var(--tx-control);color:var(--tx-text);border:1px solid var(--tx-line);border-radius:6px;padding:8px 14px;cursor:pointer}
 button.accept{background:var(--tx-text);color:var(--tx-background)}
 progress{width:100%;accent-color:var(--tx-text)}
</style>
