<script lang="ts">
  import type { PoolChoice } from '../../../../src/_2_data/_1_pools';
  let {dates,candleLabel,rows,count,ready,pending}:{dates:string;candleLabel:string;rows?:PoolChoice[];count?:number;ready:boolean;pending:boolean}=$props();
  const subject=$derived(rows?.length===1?rows[0].label:count+' matching pools');
</script>
<div data-ai-summary>
  <p role="status">{#if ready}<span class="subject" title={subject}>Test {subject}</span><span class="window"> · {candleLabel} · {dates}</span>
    {:else}{pending ? 'Checking which pools match…' : 'Review the settings before running.'}{/if}</p>
  <button type="button" popovertarget="bt-ai-payload">Show payload</button>
</div>
<style>
  div { display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;color:var(--tx-muted);font-size:12px; }
  p { display:flex;min-width:0;margin:0;white-space:nowrap; }
  .subject { overflow:hidden;text-overflow:ellipsis; }.window { flex-shrink:0;white-space:pre; }
  button { flex-shrink:0;border:0;background:transparent;color:inherit;font:inherit;text-decoration:underline;cursor:pointer;padding:2px; }
</style>
