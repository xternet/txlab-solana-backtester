<script lang="ts">
  import type {Snippet} from 'svelte';
  import type {Result} from '../../../../src';
  import Distribution from "./_83_distribution.svelte";
  import Returns from './_45_returns.svelte';
  import {byToken,drawdowns,stats} from './_44_analytics';
  let {result,tab,pools,asset,token}:{token:(address:string)=>string;result:Omit<Result,'attribution'>;tab:string;pools:Map<string,{baseMint:string}>;asset:Snippet<[string,boolean,boolean?]>}=$props();
  const money=(n:number|null)=>n===null?'—':n.toLocaleString('en-US',{style:'currency',currency:'USD'}).replace('-','−');
  const pct=(n:number|null)=>n===null?'—':n.toFixed(2)+'%';
  const date=(n:number)=>new Date(n*1000).toLocaleString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
  const duration=(n:number|null)=>n===null?'—':n>=86400?(n/86400).toFixed(1)+'d':n>=3600?(n/3600).toFixed(1)+'h':n>=60?Math.round(n/60)+'m':Math.round(n)+'s';
  const groups=$derived(byToken(result.trades,pools));
  const risk=$derived(drawdowns(result));
  const totals=$derived(stats(result.trades));
  let distribution=$state(false);
</script>
{#if tab==='Returns'}
  <Returns {result}/>
{:else if tab==='Risk'}
  <table><thead><tr><th>Drawdown</th><th>Peak (UTC)</th><th>Trough</th><th>Recovered</th><th>Underwater</th></tr></thead>
  <tbody>{#each risk as episode}
    <tr><td class="loss">−{pct(episode.depth)}</td><td>{date(episode.peak)}</td><td>{date(episode.trough)}</td>
      <td>{episode.recovery===null?'Ongoing':date(episode.recovery)}</td>
      <td>{duration((episode.recovery===null?result.end:episode.recovery)-episode.peak)}</td></tr>
  {:else}<tr><td colspan="5">No drawdowns in this run.</td></tr>{/each}</tbody></table>
{:else if tab==='Trade analysis'}
  <table><thead><tr><th>Closed trades</th><th>Win rate</th><th>Avg. win</th><th>Avg. loss</th><th>Expectancy</th><th>Profit factor</th><th>Avg. hold</th></tr></thead>
    <tbody><tr><td>{totals.closed}</td><td>{pct(totals.winRate)}</td><td class="gain">{money(totals.avgWin)}</td>
    <td class="loss">{money(totals.avgLoss)}</td><td>{money(totals.expectancy)}</td>
    <td>{totals.factor===null?'—':totals.factor.toFixed(2)}</td><td>{duration(totals.hold)}</td></tr></tbody></table>
{:else}
  {@const costs=tab==='Execution'}
  {#if !costs}
    <div class="views" role="group" aria-label="Asset view">
      <button type="button" aria-pressed={!distribution} onclick={()=>distribution=false}>Table</button>
      <button type="button" aria-pressed={distribution} onclick={()=>distribution=true}>Distribution</button>
    </div>
  {/if}
  {#if !costs && distribution}
    {#if groups.length}{#key result}<Distribution {groups} {token} {asset} {money}/>{/key}
    {:else}<p>No fills in this run.</p>{/if}
  {:else}
  <table><thead><tr><th>Asset</th>
    {#if costs}<th>Fills</th><th>Fees</th><th>Est. slippage</th><th>Total cost</th>
    {:else}<th>Net P&amp;L</th><th>Trades</th><th>Open</th><th>Win rate</th><th>Profit factor</th><th>Avg. hold</th>{/if}
  </tr></thead><tbody>
    {#each groups as g}
      <tr><td>{@render asset(g.address,false)}</td>
        {#if costs}<td>{g.fills}</td><td>{money(g.fees)}</td><td>{money(g.slippage)}</td><td>{money(g.fees+g.slippage)}</td>
        {:else}<td class:gain={g.net>0} class:loss={g.net<0}>{money(g.net)}</td><td>{g.count}</td><td>{g.count-g.closed}</td>
          <td>{pct(g.winRate)}</td><td>{g.factor===null?'—':g.factor.toFixed(2)}</td><td>{duration(g.hold)}</td>{/if}
      </tr>
    {:else}<tr><td colspan={costs?5:7}>No fills in this run.</td></tr>{/each}
  </tbody></table>
  {/if}
  {#if !costs && !distribution}<p>Net P&amp;L includes open positions at their last mark. Win rate, profit factor and holding time use closed trades.</p>{/if}
{/if}
<style>
  .views {display:flex;width:fit-content;gap:3px;padding:5px 0;position:sticky;top:0;left:0;background:var(--tx-background);z-index:3}
  .views button {border:0;border-radius:4px;padding:4px 10px;line-height:16px;background:transparent;color:var(--tx-muted);font-size:12px;cursor:pointer}
  .views button[aria-pressed=true],.views button:hover {background:var(--tx-control);color:var(--tx-text)}
  .views + table th {top:34px}
  table { width:100%;font-size:12px;border-spacing:0;white-space:nowrap;font-variant-numeric:tabular-nums slashed-zero; }
  th,td { text-align:right;padding:7px 8px;border-bottom:1px solid var(--tx-line); }
  th:first-child,td:first-child { text-align:left; }
  th { position:sticky;top:0;z-index:2;color:var(--tx-muted);background:color-mix(in srgb,var(--tx-text) 9%,var(--tx-background));font-size:11px; }
  tbody tr:hover { background:color-mix(in srgb,var(--tx-accent) 10%,var(--tx-background)); }
  .gain { color:#63d5b3; }.loss { color:#ff818f; }
  p { color:var(--tx-muted);margin:7px 0;font-size:11px; }
</style>
