<script lang="ts">
  import type {Result} from '../../../../src';
  import {entryHours,matrix} from './_47_matrix';
  import {type Period} from './_44_analytics';
  let {result}:{result:Omit<Result,'attribution'>}=$props();
  const options=['Daily','Weekly','Monthly','Entry hour'] as const;
  const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  let period=$state<Period|'Entry hour'>('Daily');
  const grid=$derived(period==='Entry hour'?null:matrix(result,period));
  const display=(n:number|null)=>n===null?'—':(n>0?'+':'')+n.toFixed(1).replace('-','−')+'%';
  function tint(n:number|null,peak:number){
    if(n===null||n===0||peak===0)return 'transparent';
    const weight=9+57*Math.min(1,Math.sqrt(Math.abs(n)/peak));
    return 'color-mix(in srgb,'+(n>0?'#089b87':'#bd485a')+' '+weight+'%,var(--tx-background))';
  }
  const format=(n:number|null)=>n===null?'—':(n>0?'+':'')+n.toFixed(2).replace('-','−')+'%';
  const breakdown=$derived(entryHours(result.trades));
  const cells=$derived(breakdown.cells.map(({count,avg},i)=>({
    label:days[Math.floor(i/24)]+' '+String(i%24).padStart(2,'0')+':00 UTC · '+count+' closed',pct:avg
  })));
  const hours=$derived(breakdown.hours.flatMap((item,i)=>item.count?[i]:[]));
  const hourLabel=(h:number)=>String(h).padStart(2,'0')+':00 UTC';
  const measures=[['avg','Avg'],['median','Median'],['net','Net P&L'],['count','Trades']] as const;
  const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2});
  const calendar=$derived(period==='Entry hour');
  const peak=$derived(cells.reduce((max,c)=>c.pct===null?max:Math.max(max,Math.abs(c.pct)),0));
  let hover=$state<number>();
  const current=$derived(hover===undefined?undefined:cells[hover]);
</script>
{#snippet total(item:typeof breakdown.all,key:typeof measures[number][0],overall=false)}
  {@const percent=key==='avg'||key==='median'}
  <td class:overall colspan={overall?4:1} style:background={percent?tint(item[key],peak):undefined}>
    {#if key==='count'}{item.count}
    {:else if key==='net'}{item.count?usd.format(item.net).replace('-','−'):'—'}
    {:else}{display(item[key])}{/if}
  </td>
{/snippet}
<div class="tools">
  {#each options as option}
    <button type="button" aria-pressed={option===period} onclick={()=>{period=option;hover=undefined;}}>{option}</button>
  {/each}
  <span>{current?current.label+' · '+format(current.pct):calendar?'Avg. return per closed trade · UTC':'Portfolio return · UTC'}</span>
</div>
{#if grid}
  <div class="matrix">
    <table aria-label={period+' net returns'}>
      <thead><tr>{#each grid.headers as name}<th scope="col">{name}</th>{/each}</tr></thead>
      <tbody>
        {#each grid.rows as row}
          <tr><th scope="row">{row.label}</th>
            {#each row.cells as cell}
              {#if cell}
                <td data-heat title={cell.label+' · '+format(cell.pct)} style:background={tint(cell.pct,grid.peak)}>{display(cell.pct)}{cell.partial&&cell.pct!==null?'*':''}</td>
              {:else}<td class="empty">—</td>{/if}
            {/each}
          </tr>
        {/each}
      </tbody>
      {#if grid.rows.length>1}<tfoot><tr><th scope="row">Median</th>
        {#each grid.medians as n}<td style:background={tint(n,grid.peak)}>{display(n)}</td>{/each}
      </tr></tfoot>{/if}
    </table>
  </div>
  <p>{period==='Weekly'?'Weeks grouped by starting Monday. ':''}{#if grid.rows.some(row=>row.cells.some(c=>c?.partial))}* Partial period. {/if}{#if grid.rows.length>1}Medians use complete periods only.{/if}</p>
{:else if !hours.length}
  <p>No closed trades in this period.</p>
{:else if hours.length===1}
  <div class="matrix">
    <table class="hours single" aria-label="Closed trades by entry weekday">
      <thead><tr><th scope="col">{hourLabel(hours[0])}</th>
        {#each days as day}<th scope="col">{day}</th>{/each}<th scope="col">All</th>
      </tr></thead>
      <tbody>
        {#each measures as [key,name]}
          {#if key!=='median'||breakdown.all.count>1}
            <tr><th scope="row">{name}</th>
              {#each breakdown.days as day}{@render total(day,key)}{/each}
              {@render total(breakdown.all,key)}
            </tr>
          {/if}
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <div class="matrix">
    <table class="hours" aria-label="Average closed trade return by entry day and hour UTC">
      <thead><tr><th scope="col">UTC</th>
        {#each hours as hour}<th scope="col">{String(hour).padStart(2,'0')}</th>{/each}
        {#each measures as [,name]}<th scope="col">{name}</th>{/each}
      </tr></thead>
      <tbody>
        {#each days as day,d}
          <tr><th scope="row">{day}</th>
            {#each hours as h}
              {@const i=d*24+h}
              {@const cell=cells[i]}
              <td data-heat style:background={tint(cell.pct,peak)}>
                {#if cell.pct===null}<span>—</span>
                {:else}
                  <button type="button" aria-label={cell.label+' · '+format(cell.pct)}
                    onpointerenter={()=>hover=i} onpointerleave={()=>hover=undefined}
                    onclick={()=>hover=i} onfocus={()=>hover=i} onblur={()=>hover=undefined}>{display(cell.pct)}</button>
                {/if}
              </td>
            {/each}
            {#each measures as [key]}{@render total(breakdown.days[d],key)}{/each}
          </tr>
        {/each}
      </tbody>
      <tfoot>
        {#each measures as [key,name]}
          <tr><th scope="row">{name}</th>
            {#each hours as h}{@render total(breakdown.hours[h],key)}{/each}
            {@render total(breakdown.all,key,true)}
          </tr>
        {/each}
      </tfoot>
    </table>
  </div>
  <p>Each cell averages trades opened in that hour. A dash means no closed trades.</p>
{/if}
<style>
  .tools { position:sticky;top:0;background:var(--tx-background);display:flex;align-items:center;gap:3px;flex-wrap:wrap;padding:6px 0;z-index:1; }
  .tools button { background:none;border:0;border-radius:5px;color:var(--tx-muted);font:inherit;padding:5px 7px;cursor:pointer; }
  .tools button:hover { color:var(--tx-text); }
  .tools button[aria-pressed=true] { color:var(--tx-accent);background:color-mix(in srgb,var(--tx-accent) 14%,transparent); }
  span { margin-left:auto;color:var(--tx-muted);font-size:11px; }
  .matrix { overflow-x:auto;scrollbar-width:thin; }
  table { width:100%;border-spacing:0;font-size:11px;white-space:nowrap;font-variant-numeric:tabular-nums slashed-zero; }
  th,td { padding:5px;text-align:center;border-bottom:1px solid var(--tx-line); }
  th { background:var(--tx-background);font-weight:550; }
  thead th { background:color-mix(in srgb,var(--tx-text) 9%,var(--tx-background));color:var(--tx-muted); }
  th:first-child { position:sticky;left:0;z-index:1;text-align:left;padding-inline:8px; }
  table:not(.hours) tr>:last-child { border-left:1px solid var(--tx-muted);font-weight:650; }
  tfoot td,tfoot th { border-top:1px solid var(--tx-muted);font-weight:650; }
  .empty,p { color:var(--tx-muted); }
  p { margin:6px 0;font-size:11px; }
  .hours td { padding:5px; }
  .hours td[data-heat] { padding:0;min-width:48px; }
  .single tr>:last-child,.hours:not(.single) tr>:nth-last-child(4) { border-left:1px solid var(--tx-muted);font-weight:650; }
  .hours tfoot tr:not(:first-child)>* { border-top:0; }
  .overall::before { content:"All · ";color:var(--tx-muted);font-weight:400; }
  .hours button { width:100%;padding:5px 3px;border:0;background:none;color:inherit;font:inherit;cursor:pointer; }
  [data-heat]:hover { outline:1px solid var(--tx-text);outline-offset:-1px; }
</style>

