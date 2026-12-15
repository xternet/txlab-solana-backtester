<script lang="ts">
  import {marketUrl} from './_48_markets';
  let {address,label,pool=false}:{address:string;label:string;pool?:boolean}=$props();
  const href=$derived(marketUrl(address,pool));
</script>
{#if href}
  <a {href} target="_blank" rel="noopener noreferrer" title={'Open '+label+' on '+(href.includes('geckoterminal.com')?'GeckoTerminal':'CoinGecko')}>{label}</a>
{:else}{label}{/if}
<style>
  a { color:inherit;text-decoration:underline;text-decoration-color:var(--tx-muted);text-underline-offset:3px; }
  a:hover,a:focus-visible { color:var(--tx-accent); }
</style>
