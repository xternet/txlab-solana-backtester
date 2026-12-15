<script lang="ts">
 let {facts}:{facts:{listing?:string;tags:string[];launch:number|null;graduation:number|null;origin:string}}=$props();
 const labels=$derived(facts.tags.filter(tag=>tag!==facts.listing).join(' · '));
 const stamp=(time:number)=>new Date(time*1000).toISOString().slice(0,16).replace('T',' ')+' UTC';
 const tip=$derived([facts.tags.join(' · '),facts.launch?'Launched '+stamp(facts.launch):'',facts.graduation?'Graduated '+stamp(facts.graduation):'',facts.origin].filter(Boolean).join('\n'));
</script>
<small class="metadata" title={tip}>
 {#if labels}<span>{labels}</span>{/if}
 {#if facts.listing && facts.listing!=='Unknown'}<span>{labels?'· ':''}{facts.listing}</span>{/if}
</small>
<style>
 small.metadata{display:flex;gap:4px;white-space:nowrap;line-height:1.35;font-size:11.5px;font-weight:500;color:color-mix(in srgb,var(--tx-text) 50%,var(--tx-muted))}
 span{overflow:hidden;text-overflow:ellipsis}
 span+span{flex:none}
</style>
