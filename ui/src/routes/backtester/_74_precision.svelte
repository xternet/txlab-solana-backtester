<script lang="ts">
 let {precision=$bindable(),single,busy,sample,edit}:{
  precision:string;single:boolean;busy:boolean;sample:boolean;edit:()=>void
 }=$props();
 const modes=['Standard','Precise'];
 const selected=$derived(precision==='ultra'?'Precise':'Standard');
 function choose(mode:string){
  if(mode===selected)return;
  precision=mode==='Standard'?'standard':'ultra';
  edit();
 }
</script>
<div class="precision">
 <div class="label">Fill precision <button type="button" class="info" aria-label="About fill precision">ⓘ</button>
  <div role="tooltip">
   <b>Standard</b> · Stored candles, no CoinGecko credits or replay.<br/>
   <b>Precise</b> · 5m and 1s candles. {sample?'Synthetic data.':'One manually selected pool. Uncached data requires server access and approval.'}

  </div>
 </div>
 <div role="group" aria-label="Fill precision">
 {#each modes as mode}
  <button type="button" aria-pressed={selected===mode} disabled={busy||mode==='Precise'&&!single} title={mode==='Precise'&&!single?'Select one pool manually for Precise':undefined} onclick={()=>choose(mode)}>{mode}</button>
 {/each}
 </div>
</div>
<style>
 .precision [role=group] button{white-space:nowrap}
 .precision{grid-column:1/-1;position:relative;display:flex;align-items:center;justify-content:space-between;gap:5px 8px;flex-wrap:wrap;font-size:12px}
 .label{display:flex;align-items:center;font-weight:550;gap:5px;color:var(--tx-text)}
 [role=group]{display:flex;flex:1;padding:2px;max-width:185px;background:var(--tx-control);border-radius:7px;border:1px solid var(--tx-line)}
 .precision button{font:inherit;font-size:11px;height:27px;border:none;border-radius:5px;flex:1;cursor:pointer;background:none;color:var(--tx-muted);padding:0 4px}
 .precision button:disabled{opacity:.45;cursor:default}
 .precision button:enabled:hover{color:var(--tx-text)}
 .precision button[aria-pressed=true]{color:var(--tx-text);background:color-mix(in srgb,var(--tx-text) 12%,var(--tx-control))}
 .precision button.info{padding:0;font-size:14px}
 [role=tooltip]{display:none;position:absolute;bottom:100%;left:0;max-width:295px;z-index:7;color:var(--tx-text);font-size:12px;font-weight:400;line-height:1.45;background:var(--tx-surface);border:1px solid var(--tx-line);border-radius:8px;padding:12px}
 .info:is(:hover,:focus)+[role=tooltip]{display:block}
 @container(max-width:305px){.precision [role=group]{flex-basis:100%;max-width:none}}
</style>
