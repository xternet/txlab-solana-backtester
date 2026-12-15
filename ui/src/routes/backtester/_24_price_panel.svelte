<script lang="ts">
  import type { PoolSeries,Trade } from '../../../../src';
  let {series,trades,sync,selected}:{series:PoolSeries;trades:Trade[];selected?:Trade['entry'];sync?:{from:number;to:number;cursor?:number;onCursor:(at:number)=>void;interval:number}}=$props();
  const fills=$derived(selected?[selected]:trades.flatMap(t=>t.exit?[t.entry,t.exit]:[t.entry]));
  const limit=150;
  const subset=$derived.by(()=>{
    const rows=series.candles;
    if (sync) return rows.filter(row=>row.time>=sync.from && row.time<=sync.to);
    if (rows.length<=limit) return rows;
    if (!fills.length) return rows.slice(-limit);
    const first=rows.findIndex(c=>c.time>=fills[0].time);
    const last=rows.findIndex(c=>c.time>=fills.at(-1)!.time);
    if (first<0 || last<0 || last-first>=limit-30) return rows;
    const from=Math.min(rows.length-limit,Math.max(0,Math.floor((last+first-limit)/2)));
    return rows.slice(from,from+limit);
  });
  const first=$derived(sync?.from ?? subset[0]?.time ?? 0),last=$derived(sync?.to ?? subset.at(-1)?.time ?? 0);
  const markers=$derived(fills.filter(f=>f.time>=first && f.time<=last));
  const low=$derived(subset.reduce((m,p)=>Math.min(m,p.low),Infinity));
  const high=$derived(subset.reduce((m,p)=>Math.max(m,p.high),-Infinity));
  const x=(t:number)=>last===first?500:(sync?0:15)+(sync?1000:970)*(t-first)/(last-first);
  const y=(n:number)=>high===low?70:18+100*(high-n)/(high-low);
  const date=$derived(new Intl.DateTimeFormat('en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:selected?'2-digit':undefined,timeZone:'UTC'}));
  function hover(event:PointerEvent & {currentTarget:HTMLButtonElement}) {
    if (!sync) return;
    const rect=event.currentTarget.getBoundingClientRect();
    const at=first+(last-first)*(event.clientX-rect.left)/rect.width;
    sync.onCursor(Math.max(first,Math.min(last,Math.round(at/sync.interval)*sync.interval)));
  }
  const usd=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:n<1?8:2}).format(n);
</script>

{#if subset.length}
  <div class="price-panel" class:synced={sync!==undefined} data-price-panel>
    <button class="surface" type="button" aria-label="Inspect pool candles" onpointermove={hover}>
    <svg viewBox="0 0 1000 140" preserveAspectRatio="none" role="img" aria-label={'Price candles for '+series.pool.label}>
      {#each [20,55,90,125] as row (row)}<path d={'M0 '+row+'H1000'} stroke="var(--tx-line)" vector-effect="non-scaling-stroke" />{/each}
      {#each subset as candle (candle.time)}
        {@const at=x(candle.time)}
        {@const ink=candle.close>=candle.open?'#50bea0':'#ed788b'}
        <path d={'M'+at+' '+y(candle.high)+'V'+y(candle.low)} stroke={ink} vector-effect="non-scaling-stroke" />
        <rect x={at-Math.min(5,400/subset.length)} width={Math.min(10,800/subset.length)}
          y={Math.min(y(candle.open),y(candle.close))} height={Math.max(2,Math.abs(y(candle.open)-y(candle.close)))} fill={ink} />
      {/each}
      {#each markers as mark (mark.id)}
        {@const at=x(mark.time)}{@const top=Math.max(16,Math.min(124,y(selected?mark.referencePriceUsd:mark.priceUsd)))}
        {@const buy=mark.side==='buy'}
        <path data-trade-marker={mark.side} d={buy?'M'+at+' '+(top+9)+'v-7m-3 3 3 -3 3 3':'M'+at+' '+(top-9)+'v7m-3 -3 3 3 3 -3'}
          stroke={buy?'#63e1ba':'#ff8294'} stroke-width="1" vector-effect="non-scaling-stroke" fill="none">
          <title>{buy?'Buy':'Sell'} {usd(mark.priceUsd)} · {date.format(mark.time*1000)} UTC</title>
        </path>
      {/each}
      {#if sync?.cursor!==undefined}<path data-crosshair={sync.cursor} d={'M'+x(sync.cursor)+' 0V140'} stroke="var(--tx-muted)" stroke-dasharray="3 2" vector-effect="non-scaling-stroke" />{/if}
    </svg></button>
    <div class="axis"><span>{usd(high)}</span><span>{usd(low)}</span></div>
    <div class="clock"><span>{date.format(first*1000)}</span><span>{date.format(last*1000)} UTC</span></div>
  </div>
{:else}<p class="empty">No candles for this pool.</p>{/if}

<style>
  .price-panel { display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 6px; }
  .surface {display:block;width:100%;min-width:0;padding:0;border:0;background:transparent;cursor:crosshair;}
  .synced {grid-template-columns:minmax(0,1fr) 55px;gap:3px 4px;}
  .synced svg {height:clamp(175px,34vh,330px);}
  svg { display:block;width:100%;height:clamp(115px,20vh,175px); }
  .axis { display:flex;flex-direction:column;justify-content:space-between;padding:8px 0; }
  .clock { display:flex;justify-content:space-between; }
  .axis,.clock,.empty { font-size:10px;color:var(--tx-muted); }
</style>
