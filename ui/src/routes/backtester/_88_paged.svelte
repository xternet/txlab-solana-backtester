<script lang="ts" generics="Item">
  import type {Snippet} from 'svelte';
  let {items,children}:{items:readonly Item[];children:Snippet<[readonly Item[]]>}=$props();
  const size=50;
  let page=$state(0),start=$derived(Math.min(page,Math.max(0,Math.ceil(items.length/size)-1))*size);
  const end=$derived(Math.min(start+size,items.length));
</script>
{#if items.length>size}
  <nav aria-label="Pagination">
    <button type="button" aria-label="Previous page" disabled={start===0} onclick={()=>page=start/size-1}>‹</button>
    <span aria-live="polite">{start+1}–{end} of {items.length.toLocaleString('en-US')}</span>
    <button type="button" aria-label="Next page" disabled={end===items.length} onclick={()=>page=start/size+1}>›</button>
  </nav>
{/if}
{@render children(items.slice(start,end))}
<style>
  nav {display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 0;font-size:12px}
  button {min-width:28px;height:26px;border:1px solid var(--tx-line);border-radius:4px;background:var(--tx-control);color:var(--tx-text);cursor:pointer;font:inherit}
  button:disabled {opacity:.45;cursor:default}
</style>
