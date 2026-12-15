import {createHash} from 'node:crypto';
import {preciseRun} from './_73_precision.server';
import {basketStrategy,studioEnabled,studioRun} from './_66_studio.server';
import { json } from '@sveltejs/kit';
import { boundedBytes, BodyTooLarge, parseBytes } from 'txlab-kit/wire';
import { fetchPoolCandles, listPools, loadDataset, readDatasetManifest, requireAddress, runBacktest, type PoolSeries, type Result, type StrategySpec } from '../../../../src';
import { readFormDocument } from '../../../../src/_5_demo/_9_document';
import { compileFormula } from '../../../../src/_3_engine/_2_formula';
import { reportSummary } from '../../../../src/_5_demo/_7_report';
import { validateStrategy } from '../../../../src/_3_engine/_0_rules';
import { FormInputError, formIntervals, MAX_FORM_POOLS, selectCatalog, universeFilters } from '../../../../src/_5_demo/_6_form';
import { tradingMarket, tradingMarketLimited } from '$lib/_4_trading_live.server';
import { datasetRoot } from './_0_dataset';
import { resolveTokenPools } from './_34_tokens.server';

import {missingHead} from './_59_head';

let activeRuns = 0;
let packedBasketRunning = false;

function basketResponse(series:PoolSeries[],inputs:{strategy:StrategySpec;filters:unknown;lazyCandles?:boolean},report:Record<string,unknown>,request:Request,finish:()=>void) {
  const encoder=new TextEncoder();
  let index=0;
  const stream=new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(controller) {
      controller.enqueue(encoder.encode('{"inputs":'+JSON.stringify(inputs).slice(0,-1)+',"candles":['));
    },
    pull(controller) {
      if(index<series.length) {
        const separator=index===0?'':',';
        controller.enqueue(encoder.encode(separator+JSON.stringify(series[index++])));
      } else {
        controller.enqueue(encoder.encode(']},'+JSON.stringify(report).slice(1)));
        controller.close();
        finish();
      }
    },
    cancel:finish,
  });
  const headers=new Headers({'content-type':'application/json','vary':'Accept-Encoding'});
  const gzip=request.headers.get('accept-encoding')?.split(',').some(item=>item.trim().toLowerCase()==='gzip');
  if(!gzip)return new Response(stream,{headers});
  headers.set('content-encoding','gzip');
  return new Response(stream.pipeThrough(new CompressionStream('gzip')),{headers});
}


export async function strategyFormRequest(request: Request,progress?:(percent:number)=>void) {
  let admitted = false, packedBasket=false, streaming=false;
  const finish=()=>{
    if(!admitted)return;
    admitted=false;
    activeRuns--;
    if(packedBasket)packedBasketRunning=false;
  };
  try {
    const body = parseBytes(await boundedBytes(request, 16384)) as {
      schema?: string; start: number; end: number; filters: unknown; strategy?: StrategySpec; verify?: boolean;
    } | null;
    if (!body) throw new FormInputError('Enter your strategy settings.');
    const now = Math.floor(Date.now()/1000);
    const {start,end} = body;
    const intervals = formIntervals(start,end,now);
    if (!intervals.length) throw new FormInputError('Choose a completed UTC range with at least one supported candle size.');
    const filters = universeFilters(body.filters, Math.floor(now/3600)*3600);
    for (const address of filters.poolAddresses ?? []) {
      try { requireAddress(address); }
      catch { throw new FormInputError('Enter valid Solana pool addresses.'); }
    }
    for (const mint of filters.tokenMints ?? []) {
      try { requireAddress(mint); }
      catch { throw new FormInputError('Enter valid Solana token mints.'); }
    }
    const input=body.schema===undefined ? body.strategy : readFormDocument(body,now).strategy;
    if(input?.precision)throw new FormInputError('Use Standard, then replay an individual fill.');
    if (input !== undefined) {
      if (!input || input.start !== start || input.end !== end || !intervals.includes(input.interval))
        throw new FormInputError('Choose a candle size available for these dates.');
      try {
        validateStrategy(input);
        if (input.entryFormula!==undefined) compileFormula(input.entryFormula,'entry');
        if (input.exitFormula!==undefined) compileFormula(input.exitFormula,'exit');
      }
      catch (error) { throw new FormInputError(error instanceof Error ? error.message + '.' : 'Enter a valid strategy.'); }
      if(body.verify)throw new FormInputError('Use Replay on an individual fill.');
      packedBasket=!!filters.basket&&(input.interval===3600||input.interval===86400)&&!input.precision;
      if(packedBasketRunning||activeRuns>=(packedBasket?1:2))
        return json({message:'Backtester is busy. Try again shortly.'},{status:429});
      if(packedBasket)packedBasketRunning=true;
      activeRuns++;
      admitted = true;
    }
    let pools,catalog,source,series:PoolSeries[]=[],batched:Result|undefined,observations=0;
    if(!studioEnabled()&&(filters.volumeRank||(filters.poolAddresses?.length??0)>12||(filters.tokenMints?.length??0)>12))
      throw new FormInputError('Historical selection and large baskets require Studio DB.');
    if(studioEnabled()){
      const data=await studioRun(filters,start,end,input,progress);
      ({pools,catalog,series,batched}=data);
      observations=data.observations??0;
    }else{
      const root = datasetRoot();
      const manifest = await readDatasetManifest(root);
      const window = manifest.windows.historical;
      const local = manifest.pools.map(row=>({...row.pool,reserveUsd:row.reserveUsd,volume24hUsd:row.volume24hUsd}));
      const savedRange = start >= window.start && end <= window.end && (manifest.interval === 60 || input?.interval === manifest.interval);
      const snapshotOnly = savedRange && !filters.tokenMints && (!filters.poolAddresses || filters.poolAddresses.every(a=>local.some(row=>row.address===a)))
        && [filters.liquidityAbove,filters.liquidityBelow,filters.volumeAbove,filters.volumeBelow].every(n=>n===undefined);
      source = snapshotOnly ? undefined : await tradingMarket();
      if (!snapshotOnly && !source) return json({message:'CoinGecko access is unavailable for those filters or dates.'},{status:503});
      const dead = new Set(local.filter(row=>row.status==='dead').map(row=>row.address));
      const cutoff={...filters,launchedBefore:Math.min(end,filters.launchedBefore ?? end)};
      const resolved=source && filters.tokenMints ? await resolveTokenPools(source,filters.tokenMints,cutoff,local,dead) : undefined;
      const live = source && !resolved && (filters.launchedAfter === undefined || filters.launchedBefore === undefined || filters.launchedAfter < filters.launchedBefore)
        ? await listPools(source,{...filters,maxPages:1,launchedBefore:Math.min(end,filters.launchedBefore ?? end),
          reserveMinUsd:filters.liquidityAbove,reserveMaxUsd:filters.liquidityBelow,
          volume24hMinUsd:filters.volumeAbove,volume24hMaxUsd:filters.volumeBelow}) : undefined;
      const candidates = live ? new Map(live.pools.map(pool=>[pool.address,{...pool,status:dead.has(pool.address)?'dead' as const:pool.status}]))
        : new Map(local.map(pool=>[pool.address,pool]));
      if (live && filters.includeDead) for (const pool of local) {
        if (pool.status === 'dead' && !candidates.has(pool.address)) candidates.set(pool.address,pool);
      }
      pools = resolved ?? selectCatalog([...candidates.values()],cutoff);
      catalog = {count:pools.length,partial:live?.truncated ?? false,scope:snapshotOnly?'saved CoinGecko catalog':'CoinGecko catalog',
        missing:live?.missing.length ?? 0};
      if(input&&pools.length&&pools.length<=12&&!catalog.partial){
        if (snapshotOnly) {
          series = await loadDataset(root,'historical',input.interval,new Set(pools.map(p=>p.address)));
        } else if (source) {
          series = [];
          for (const pool of pools) series.push({pool,candles:await fetchPoolCandles(source,pool,input)});
        } else throw new Error('Missing live candle source');
      }
    }
    if (!input) return json({catalog:{...catalog,rows:pools}});
    if (pools.length === 0) throw new FormInputError('No pools match these filters and dates.');
    if ((!filters.volumeRank && pools.length > (studioEnabled()?MAX_FORM_POOLS:12)) || catalog.partial) throw new FormInputError('Narrow the universe or enter exact pool addresses.');
    if(!batched)series=series.map(({pool,candles})=>({pool,candles:candles.filter(({time})=>time>=start && time+input.interval<=end && time+input.interval>pool.createdAt)}));
    if(!filters.basket&&request.headers.get('x-txlab-oos')==='1'&&(filters.poolAddresses||filters.volumeRank)){
      const required=filters.volumeRank==='daily'?series.filter(s=>'atEnd' in s.pool&&s.pool.atEnd).map(s=>s.pool.address):pools.map(p=>p.address);
      if(!required.length)throw new FormInputError('No eligible observations at the end of the reserved period.');
      const missing=missingHead(required,series,end,input.interval);
      if(missing){
        const label=series.find(s=>s.pool.address===missing)?.pool.label ?? missing;
        throw new FormInputError('No completed candle for '+label+' at the end of the reserved period.');
      }
    }
    if (!observations&&!series.some(row=>row.candles.length))
      throw new FormInputError('CoinGecko has no completed candles for these pools and dates.');
    // Snapshot bounds choose the universe. Existing per-entry volume and liquidity checks remain strategy rules.
    const spec=basketStrategy(input,pools,filters.includeDead);
    if(spec.precision&&!studioEnabled())throw new FormInputError("Fine execution requires Studio DB.");
    const run=spec.precision?await preciseRun(spec,series,request):{result:batched??runBacktest(spec,series,{captureExposure:true})};
    if(!run.result)return json(run);
    const result=run.result;
    const fingerprint=createHash('sha256').update(JSON.stringify([spec,result.trades])).digest('hex');
    const inputs={strategy:spec,filters:body.filters,...(batched?{lazyCandles:true}:{} )};
    const report={fingerprint,result,summary:reportSummary(result),
      catalog:batched?{...catalog,observations}:catalog};
    if(packedBasket&&!progress){
      const response=basketResponse(series,inputs,report,request,finish);
      streaming=true;
      return response;
    }
    return json({...report,inputs:{...inputs,candles:series}});
  } catch (issue) {
    if (issue instanceof FormInputError) return json({message:issue.message},{status:422});
    if (issue instanceof BodyTooLarge || issue instanceof SyntaxError) return json({message:'Use a valid strategy under 16 KB.'},{status:400});
    if (tradingMarketLimited(issue)) return json({message:'CoinGecko’s request limit was reached; try later.'},{status:429});
    console.error('Backtester form request failed',{kind:issue instanceof Error ? issue.name : 'unknown'});
    return json({message:'Could not load CoinGecko data for these settings.'},{status:503});
  } finally { if(!streaming)finish(); }
}
