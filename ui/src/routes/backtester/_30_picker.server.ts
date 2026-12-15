import {studioEnabled,searchStudio} from './_66_studio.server';
import { json } from '@sveltejs/kit';
import { base58Bytes } from 'txlab-kit/wire';
import { listPoolChoices, listPools, type PoolChoice } from '../../../../src/_2_data/_1_pools';
import { readDatasetManifest } from '../../../../src';
import { tradingMarket, tradingMarketLimited } from '$lib/_4_trading_live.server';
import { datasetRoot } from './_0_dataset';

const PAGE_SIZE=20, MAX_PAGE=10;
function tokenIcon(value:unknown){
  if(typeof value!=='string' || value.length>2048 || !URL.canParse(value))return undefined;
  const url=new URL(value);
  return url.protocol==='https:' && ['coin-images.coingecko.com','assets.geckoterminal.com'].includes(url.host) && !url.username && !url.password ? url.href : undefined;
}

export async function pickerRequest(params:URLSearchParams) {
  const query=(params.get('query') ?? '').trim();
  const kind=params.get('kind')==='new'?'new':'top';
  const includeDead=params.get('dead')==='1';
  const page=Number(params.get('page') ?? '1');
  if(!Number.isSafeInteger(page) || page<1 || page>(studioEnabled()?1000:MAX_PAGE))return json({message:'Invalid token list page.'},{status:400});
  if (query.length>100 || /[\u0000-\u001f]/.test(query)) return json({message:'Enter a coin symbol, name or pool address.'},{status:400});
  try {
    if(studioEnabled())return json(await searchStudio(query,page,kind==='new',includeDead,params));
    const manifest=await readDatasetManifest(datasetRoot());
    const local=manifest.pools.map(row=>({...row.pool,reserveUsd:row.reserveUsd,volume24hUsd:row.volume24hUsd}));
    const exact=base58Bytes(query,32);
    const saved=exact?local.find(row=>row.address===query):undefined;
    if (saved) return json({rows:!includeDead && saved.status==='dead'?[]:[saved],scope:'Saved CoinGecko catalog',hasMore:false,page});
    const source=await tradingMarket();
    if (!source) return json({message:'Live coin search is unavailable.'},{status:503});
    const icons=new Map<string,string>();
    let size=0;
    async function discover(){
      const rows=await listPoolChoices({get:async(path,query,ttl)=>{
        const result=await source!.get(path,page>1?{...query,page}:query,ttl);
        const body=result as { data?:unknown[];included?:{id?:string;attributes?:{image_url?:unknown}}[] };
        size=Array.isArray(body?.data)?body.data.length:0;
        if(Array.isArray(body?.included))for(const item of body.included){
          const icon=tokenIcon(item?.attributes?.image_url);
          if(icon && typeof item?.id==='string' && item.id.startsWith('solana_'))icons.set(item.id.slice(7),icon);
        }
        return result;
      }},query,kind);
      return rows;
    }
    let rows:(PoolChoice & {iconUrl?:string})[];
    if (exact && page===1) {
      const address=await listPools(source,{poolAddresses:[query],maxPages:1});
      rows=address.pools;
      if (!rows.length) rows=await discover();
    } else rows=await discover();
    const dead=local.filter(row=>row.status==='dead');
    const savedDead=new Set(dead.map(row=>row.address));
    if (includeDead) for (const pool of dead) {
      if (rows.some(row=>row.address===pool.address) || (query && !pool.label.toLowerCase().includes(query.toLowerCase()))) continue;
      rows.push(pool);
    }
    rows=rows.filter(row=>includeDead || !savedDead.has(row.address))
      .map(row=>savedDead.has(row.address)?{...row,status:'dead'}:row);
    const scope=query?'CoinGecko search':kind==='new'?'Latest CoinGecko tokens':'Active CoinGecko tokens';
    return json({rows:rows.map(row=>({...row,iconUrl:icons.get(row.baseMint),quoteIconUrl:icons.get(row.quoteMint)})),scope,page,hasMore:size===PAGE_SIZE && page<MAX_PAGE});
  } catch (issue) {
    if (tradingMarketLimited(issue)) return json({message:'CoinGecko’s request limit was reached; try later.'},{status:429});
    console.error('Backtester coin search failed',{kind:issue instanceof Error?issue.name:'unknown'});
    return json({message:'CoinGecko coin search is unavailable. You can still use the current selection.'},{status:503});
  }
}
