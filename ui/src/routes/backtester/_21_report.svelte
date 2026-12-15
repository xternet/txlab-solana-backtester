<script lang="ts">
  import { runNote } from './_43_run_note';
  import type { PoolSeries, Result, StrategySpec } from '../../../../src';
  import type { reportSummary } from '../../../../src/_5_demo/_7_report';
  import ReportChart from './_19_report_chart.svelte';
  import PoolChart from './_81_pool_chart.svelte';
  import { copyReport, downloadReport } from './_20_report_actions';

  type Summary=ReturnType<typeof reportSummary>;
  type Inputs={strategy:StrategySpec;filters:unknown;candles:PoolSeries[];lazyCandles?:boolean};
  let {result,summary,inputs,replayMessage=''}: {result:Result;summary:Summary;inputs:Inputs;replayMessage?:string}=$props();
  let selected=$state('');
  let feedback=$state('');
  let manual=$state('');
  const pool=$derived(inputs.candles.find(row=>row.pool.address===selected) ?? inputs.candles.find(row=>row.observations??row.candles.length));
  const formatPct=(n:number|null)=>n===null?'—':new Intl.NumberFormat('en-US',{style:'percent',maximumFractionDigits:2}).format(n/100).replace('-','−');
  const formatUsd=(n:number|null)=>n===null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:Math.abs(n)<0.01?8:2}).format(n).replace('-','−');
  const decimal=(n:number|null)=>n===null?'—':new Intl.NumberFormat('en-US',{maximumFractionDigits:2}).format(n).replace('-','−');
  const date=new Intl.DateTimeFormat('en-GB',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'UTC'});
  const at=(n:number)=>date.format(n*1000)+' UTC';
  const label=(address:string)=>inputs.candles.find(r=>r.pool.address===address)?.pool.label ?? address;
  const charts=$derived({equity:result.equity.map(row=>({time:row.time,value:row.equityUsd})),
    drawdown:result.equity.map(row=>({time:row.time,value:-Math.abs(row.drawdownPct)}))});
  const tradesByPool=$derived(Map.groupBy(result.trades,trade=>trade.pool));
  const tone=(n:number|null)=>n===null||n===0?'':n>0?'gain':'loss';
  const facts=$derived([
    ['Max drawdown',formatPct(-summary.maxDrawdownPct),tone(-summary.maxDrawdownPct)],['Sharpe',decimal(summary.sharpe),tone(summary.sharpe)],
    ['Win rate',formatPct(summary.winRatePct)],['Trades',String(summary.trades)],
    ['Profit factor',decimal(summary.profitFactor),tone(summary.profitFactor===null?null:summary.profitFactor-1)],['Time in market',formatPct(summary.exposurePct)],
    ['Best closed trade',formatUsd(summary.bestTradeUsd),tone(summary.bestTradeUsd)],['Worst closed trade',formatUsd(summary.worstTradeUsd),tone(summary.worstTradeUsd)],
    ['Modeled fees',formatUsd(summary.feesUsd)],
  ]);
  const details=$derived({summary,strategy:inputs.strategy,universeFilters:inputs.filters,tradeCounts:inputs.candles.map(row=>({pool:row.pool.address,
    label:row.pool.label,count:tradesByPool.get(row.pool.address)?.length ?? 0})),warnings:result.warnings,trades:result.trades,replay:result.replay});

  async function copy(kind:'details'|'ai') {
    const output=JSON.stringify(kind==='details'?details:{...details,equity:result.equity},null,2);
    manual='';feedback='';
    try { await copyReport(output);feedback=kind==='ai'?'Results copied.':'Details copied.'; }
    catch (issue) { console.warn('Backtester clipboard unavailable',issue);manual=output;feedback='Copy the selected results below.'; }
  }
  function download() {
    downloadReport({summary,inputs,trades:result.trades,equity:result.equity,execution:result.execution,warnings:result.warnings,
      replay:result.replay,attribution:result.attribution},'backtest-inputs-and-results.json');
  }
</script>

<section aria-label="Your backtest result" class="report">
  <header class="tx-panel summary" tabindex="-1" data-report-start>
    <h2>Strategy report</h2>
    <p class="period">{at(result.start)} to {at(result.end)}</p>
    <p class="return"><strong class={tone(summary.totalReturnPct)}>{formatPct(summary.totalReturnPct)}</strong> total return <span class={tone(summary.pnlUsd)}>({formatUsd(summary.pnlUsd)})</span></p>
    <p class="scope">Candle-based return · {summary.verifiedFills} of {summary.modeledFills} fills verified by SVM Replay</p>
    {#if replayMessage}<p role="status">{replayMessage}</p>{/if}
    <dl>{#each facts as [name,value,color] (name)}<div><dt>{name}</dt><dd class={color}>{value}</dd></div>{/each}</dl>
    <p class="note">Sharpe uses daily UTC returns and needs at least three daily returns with nonzero variation. Win rate and profit factor use closed trades only.</p>
  </header>
  <div class="actions">
    <button class="tx-button" type="button" onclick={()=>copy('ai')}>Copy results for AI</button>
    <button class="tx-button" type="button" onclick={download}>Download inputs and results</button>
  </div>
  {#if feedback}<p role="status">{feedback}</p>{/if}
  {#if manual}<textarea aria-label="Results to copy" readonly value={manual} onfocus={event=>event.currentTarget.select()}></textarea>{/if}
  <div class="charts">
    <ReportChart title="Equity" points={charts.equity} unit="USD" />
    <ReportChart title="Drawdown" points={charts.drawdown} unit="%" />
  </div>
  {#if pool}
    <label class="pool">Pool price
      <select class="tx-field" value={pool.pool.address} onchange={event=>selected=event.currentTarget.value}>
        {#each inputs.candles as row (row.pool.address)}<option value={row.pool.address}>{row.pool.label}</option>{/each}
      </select>
    </label>
    <PoolChart series={pool} trades={tradesByPool.get(pool.pool.address)??[]} window={result} lazy={inputs.lazyCandles} report/>
    {#if tradesByPool.get(pool.pool.address)?.length}<p class="note"><span class="entry">●</span> Entry &nbsp; <span class="exit">●</span> Exit · modeled fill price</p>{/if}
  {/if}
  <details class="tx-panel proof">
    <summary>Details</summary>
    <button class="tx-button" type="button" onclick={()=>copy('details')}>Copy details</button>
    {#each result.warnings as warning (warning)}<p>{runNote(warning)}</p>{/each}
    <h3>By pool</h3>
    <ul>{#each inputs.candles as row (row.pool.address)}
      {@const trades=tradesByPool.get(row.pool.address) ?? []}
      {@const net=trades.reduce((sum,trade)=>sum+trade.pnlUsd,0)}
      <li>{row.pool.label} · {trades.length} trades · <b class={tone(net)}>{formatUsd(net)}</b></li>
    {/each}</ul>
    <h3>Trades</h3>
    {#if result.trades.length}
      <table><thead><tr><th>Pool</th><th>Entered</th><th>Exited</th><th>Paper PnL</th></tr></thead>
      <tbody>{#each result.trades as trade (trade.id)}
        <tr><th scope="row">{label(trade.pool)}</th><td>{at(trade.entry.time)}</td><td>{trade.exit?at(trade.exit.time):'Open'}</td><td class={tone(trade.pnlUsd)}>{formatUsd(trade.pnlUsd)}</td></tr>
      {/each}</tbody></table>
    {:else}<p>No trades triggered.</p>{/if}
    <details><summary>Strategy settings</summary><pre>{JSON.stringify({strategy:inputs.strategy,universeFilters:inputs.filters},null,2)}</pre></details>
    {#if result.replay}<details><summary>Replay outcomes and receipts</summary><pre>{JSON.stringify(result.replay.fills,null,2)}</pre></details>{/if}
    <small><a class="credit" href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" aria-label="TradingView Lightweight Charts™ © 2025 TradingView, Inc." title="TradingView Lightweight Charts™ © 2025 TradingView, Inc.">TradingView Lightweight Charts™ © 2025 TradingView, Inc.</a></small>
  </details>
</section>

<style>
  .report,.summary { min-width:0;display:grid;gap:12px; }
  .summary,.proof { padding:clamp(12px,2vw,20px); }
  .summary h2,.summary p,.note { margin:0; }
  .period,.scope,.note { color:var(--tx-muted);font-size:12px; }
  .return { font-size:15px;display:flex;gap:8px;align-items:baseline;flex-wrap:wrap; }
  .return strong { font-size:clamp(29px,4vw,47px);line-height:1;font-variant-numeric:tabular-nums; }
  dl { display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:0; }
  dl div { border-top:1px solid var(--tx-line);padding:5px 0; }
  dt { color:var(--tx-muted);font-size:12px; }
  dd { margin:2px 0 0;font-weight:650;font-variant-numeric:tabular-nums; }
  .actions { display:flex;flex-wrap:wrap;gap:8px; }
  .charts { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px; }
  .pool { display:flex;gap:8px;align-items:center;font-size:13px; }
  .pool select { min-width:0; }
  .entry,.gain {color:#63d5b3} .exit,.loss {color:#ff818f}
  summary { cursor:pointer; }
  .proof > button { margin-top:10px; }
  table { width:100%;border-collapse:collapse;table-layout:fixed;font-size:12px; }
  th,td { text-align:left;padding:5px;overflow-wrap:anywhere;border-bottom:1px solid var(--tx-line); }
  pre { white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px; }
  textarea { width:100%;min-height:90px;box-sizing:border-box; }
  @media(max-width:620px) { .charts { grid-template-columns:1fr; } }
</style>
