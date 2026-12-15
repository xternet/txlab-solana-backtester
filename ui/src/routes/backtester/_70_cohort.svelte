<script lang="ts">
 let {ranking=$bindable(),change}:{ranking:{cohort?:'curve'|'post'|'launch'|'recent';volumeRank:'daily'|'start'};change:()=>void}=$props();
</script>
<label>Launch history
 <select aria-label="Launch history" value={ranking.cohort??''} onchange={event=>{
  const next=event.currentTarget.value;
  ranking={...ranking,cohort:next==='curve'||next==='post'||next==='launch'||next==='recent'?next:undefined};
  change();
 }}>
  <option value="">All tokens</option>
  <option value="curve">Pre-grad pools</option>
  <option value="post">Post-grad</option>
  <option value="recent">Graduated in last 7 days</option>
  <option value="launch">Launched in last 7 days</option>
 </select>
</label>
<small>Uses recorded launches, curve pools and migrations {ranking.volumeRank==='daily'?'at each daily cutoff':'at the start'}. Coverage varies by date.</small>
<style>
 label{display:flex;align-items:center;justify-content:space-between;font-size:12px;gap:8px}
 select{min-width:0;background:var(--tx-control);color:var(--tx-text);border:1px solid var(--tx-line);border-radius:5px;padding:7px;font:inherit}
 small{color:var(--tx-muted);line-height:1.45}
</style>
