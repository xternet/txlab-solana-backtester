<script module lang="ts">
 import {getContext,setContext} from 'svelte';
 const key=Symbol('backtester errors');
 type Notice={area:string;message:string;retry?:()=>void};
 export function registerRunError(report:(notice:Notice)=>void){
   setContext(key,report);
 }
 export function runErrors(){
   const report=getContext<((notice:Notice)=>void)|undefined>(key);
   return (area:string,message:string,retry?:()=>void)=>{
     if(!report)return false;
     report({area,message,retry});
     return true;
   };
 }
</script>
<script lang="ts">
 import {copyReport} from './_20_report_actions';
 import {fly} from 'svelte/transition';
 let {notice,close}:{notice:Notice|undefined;close:()=>void}=$props();
 let copied=$state('');
 let paused=$state(false);
 function present(node:HTMLElement){
   const modal=document.querySelector('dialog:modal');
   if(modal)modal.append(node);
   const escape=(event:KeyboardEvent)=>{
     if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close()}
   };
   window.addEventListener('keydown',escape,true);
   modal?.addEventListener('close',close);
   return {destroy(){
     window.removeEventListener('keydown',escape,true);
     modal?.removeEventListener('close',close);
     if(modal)node.remove();
   }};
 }
 $effect(()=>{
   if(!notice)return;
   copied='';paused=false;
 });
 $effect(()=>{
   if(!notice||paused)return;
   const timer=setTimeout(close,15000);
   return ()=>clearTimeout(timer);
 });
 async function copy(){
   if(!notice)return;
   try{await copyReport(notice.message);copied='Copied'}
   catch(error){console.warn('Backtester could not copy the error',error);copied='Select text to copy'}
 }
 function slide(node:HTMLElement){
   return fly(node,matchMedia('(prefers-reduced-motion: reduce)').matches?{duration:0}:{duration:180,y:-8});
 }
</script>

{#key notice}
 {#if notice}
 <section use:present transition:slide aria-label={notice.area}
   onpointerenter={()=>paused=true} onpointerleave={()=>paused=false}
   onfocusin={()=>paused=true} onfocusout={()=>paused=false}>
  <div role="alert">
   <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
    <circle cx="10" cy="10" r="8"/><path d="M10 6v5m0 3h.01"/>
   </svg>
   <strong>{notice.area}</strong>
   <p>{notice.message}</p>
  </div>
  <button class="dismiss" type="button" aria-label="Close error" onclick={close}>×</button>
  <footer>
   <span role="status">{copied}</span>
   <button type="button" onclick={copy}>Copy error</button>
   {#if notice.retry}
    {@const retry=notice.retry}
    <button class="retry" type="button" onclick={()=>{close();retry()}}>Retry</button>
   {/if}
  </footer>
 </section>
 {/if}
{/key}

<style>
 section{position:fixed;z-index:10000;top:calc(44px + env(safe-area-inset-top));right:16px;width:min(368px,calc(100vw - 32px));box-sizing:border-box;padding:14px;background:#19191c;color:#f5f5f6;border:1px solid #3b3b40;border-radius:10px;box-shadow:0 10px 32px #0007;text-align:left}
 div{display:grid;grid-template-columns:18px 1fr;gap:6px 10px}
 svg{color:#ff858f}
 strong{font-size:13px;line-height:18px;padding-right:24px}
 p{grid-column:2;margin:0;color:#d0d0d5;font-weight:400;font-family:inherit;font-size:13px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;max-height:35vh;overflow:auto;user-select:text}
 footer{display:flex;align-items:center;gap:6px;margin:12px 0 0 28px}
 span{margin-right:auto;font-size:12px;color:#b9bbc2}
 button{background:transparent;color:inherit;cursor:pointer;border:1px solid #44444a;border-radius:5px;font:inherit;font-size:12px;padding:5px 9px}
 button:hover{background:#333337}
 .retry{background:#eee;color:#161616}
 .dismiss{position:absolute;top:8px;right:8px;width:28px;height:28px;padding:0;border:0;color:#ccc;font-size:18px}
</style>
