<script lang="ts">
  import type { BacktestTab } from './index';
  let {prefix,selected,onSelect}:{prefix:string;selected:BacktestTab;onSelect:(tab:BacktestTab)=>void}=$props();
  const tabs: [BacktestTab,string][]=[
    ['time','Setup'],['universe','Assets'],['ai','AI']
  ];
  let tablist:HTMLDivElement;
  function navigate(event:KeyboardEvent,index:number){
    const step=event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0;
    if(!step && event.key!=='Home' && event.key!=='End')return;
    event.preventDefault();
    const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+step+tabs.length)%tabs.length;
    onSelect(tabs[next][0]);
    tablist.querySelectorAll('button')[next]?.focus();
  }
</script>

<div class="tabs" role="tablist" aria-label="Backtest inputs" bind:this={tablist}>
  {#each tabs as [id,label],i (id)}
    <button type="button" id={prefix+'tab-'+id} role="tab" aria-controls={prefix+id}
      tabindex={selected===id?0:-1} aria-selected={selected===id}
      onclick={()=>onSelect(id)} onkeydown={event=>navigate(event,i)}>{label}</button>
  {/each}
</div>

<style>
  .tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:2px;border-bottom:1px solid var(--tx-line)}
  button{font:inherit;font-size:clamp(10px,3.8cqi,12px);padding:8px 0;color:var(--tx-muted);background:none;border:0;border-bottom:2px solid transparent;cursor:pointer;white-space:nowrap}
  button[aria-selected="true"]{color:var(--tx-text);border-color:var(--tx-accent)}
  button:focus-visible{outline:2px solid var(--tx-accent);outline-offset:-2px}
</style>
