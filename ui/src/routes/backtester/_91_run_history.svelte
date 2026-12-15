<script lang="ts">
 import {savedStrategies,type SavedStrategy} from './_58_session.svelte';
 let {select}:{select:(saved:SavedStrategy)=>Promise<void>}=$props();
 const id=$props.id();
 let trigger:HTMLButtonElement,list:HTMLElement;
 let rows=$state<SavedStrategy[]>([]),loading=$state(false),restoring=$state(false),expanded=$state(false);
 let top=$state(0),left=$state(0);
 async function opened(event:ToggleEvent){
   expanded=event.newState==='open';
   if(!expanded)return;
   const rect=trigger.getBoundingClientRect();
   top=rect.bottom+6;
   left=Math.max(8,Math.min(rect.left,window.innerWidth-328));
   loading=true;
   rows=await savedStrategies();
   loading=false;
 }
 async function pick(row:SavedStrategy){
   restoring=true;
   list.hidePopover();
   try{await select(row)}
   finally{restoring=false}
 }
 const time=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
</script>
<button type="button" class="trigger" bind:this={trigger} popovertarget={id} aria-expanded={expanded} aria-controls={id} aria-label="Strategy history" title="Strategy history">
 History <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"/></svg>
</button>
<section class="history" bind:this={list} {id} popover ontoggle={opened} style:top={top+'px'} style:left={left+'px'} aria-label="Strategy history">
 {#if loading}<p role="status">Loading strategies…</p>
 {:else if rows.length===0}<p>No saved strategies</p>
 {:else}
 <ul aria-label="Saved strategies">
  {#each rows as row (row.id)}
   <li><button type="button" class="saved" disabled={restoring} onclick={()=>pick(row)}>
    <span>{row.alias||row.name}</span>
    {#if row.time}<small>{time.format(row.time)}</small>{/if}
   </button></li>
  {/each}
 </ul>
 {/if}
</section>
<style>
 .trigger,.saved{font:inherit;color:var(--tx-muted);background:none;border:0;cursor:pointer}
 .trigger{flex:none;display:flex;align-items:center;gap:4px;padding:5px 8px;border:1px solid var(--tx-line);border-radius:6px;font-size:12px}
 .trigger:hover,.trigger[aria-expanded=true]{color:var(--tx-text);background:var(--tx-control)}
 .history{position:fixed;inset:auto;margin:0;padding:4px;width:min(320px,calc(100vw - 16px));max-height: min(440px,65vh);box-sizing:border-box;overflow:auto;background:var(--tx-surface,#131316);color:var(--tx-text);border:1px solid var(--tx-line,#303034);border-radius:8px;box-shadow:0 12px 32px #0008;font-size:13px}
 ul{list-style:none;padding:0;margin:0}
 p{margin:0;padding:10px;color:var(--tx-muted)}
 .saved{padding:9px 8px;width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;border-radius:5px;text-align:left;color:var(--tx-text)}
 .saved:hover{background:var(--tx-control)}
 .saved span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 .saved small{white-space:nowrap;color:var(--tx-muted);font-size:11px}
</style>
