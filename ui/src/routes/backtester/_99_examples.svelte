<script lang="ts">
  import {clearRun,getBase,remember} from "./_58_session.svelte";
  let {single=$bindable()}:{single:boolean}=$props();
  const base=getBase();
  remember("sampleChoice",()=>single,saved=>{single=saved});
  // A saved run would otherwise be restored over the newly chosen sample.
  function choose(next:boolean){
    if(next===single)return;
    clearRun(base);
    single=next;
  }
</script>
    <div class="examples">Synthetic sample
      <button type="button" onclick={()=>choose(false)} aria-pressed={!single}>3 coins</button>
      <button type="button" onclick={()=>choose(true)} aria-pressed={single}>1 coin sample</button>
      <a href="https://txlab.co/backtester">Use real pools ↗</a>
    </div>
<style>
  .examples { display:flex;gap:12px;align-items:center;font-size:13px;flex-wrap:wrap }
  .examples a {color:inherit}
  .examples button { font:inherit;cursor:pointer;background:none;border:0;color:var(--tx-muted);padding:4px 9px;border-radius:4px }
  .examples button:hover,.examples button[aria-pressed=true] { background:var(--tx-control);color:var(--tx-text) }
</style>
