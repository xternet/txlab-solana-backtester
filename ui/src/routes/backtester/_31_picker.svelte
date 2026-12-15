<script lang="ts">
 import {readBacktestJson} from './_1_candle_response';
 import Assets from './_72_assets.svelte';
 import AssetTags from './_69_asset_tags.svelte';
 import Cohort from './_70_cohort.svelte';
 import {remember} from "./_58_session.svelte";
  import "./_56_picker.css";
  import Filters from './_50_universe_filters.svelte';
  import { category } from './_48_markets';
  import MarketLink from './_49_market_link.svelte';
  import { resolve } from '$app/paths';
  import { untrack,onDestroy } from 'svelte';
  import type { PoolChoice } from '../../../../src/_2_data/_1_pools';
  import { MAX_FORM_POOLS } from '../../../../src/_5_demo/_6_form';
  import { getTokenIcons,tint } from './_39_tokens';
  const icons=getTokenIcons(),prefix=$props.id();
  type TokenPool=PoolChoice & {facts?:{tags:string[];launch:number|null;graduation:number|null;origin:string};pricePool?:string;firstRank?:number;rankDays?:number;category?:string;iconUrl?:string;quoteIconUrl?:string};
  type Choices={groups?:Record<string,string[]>;categories?:string[];total?:number;cutoff?:number;rows:TokenPool[];scope:string;page:number;hasMore:boolean};
  let {start,ranking=$bindable(),extend,sampleTime,rows=[],addresses,end,defaultDead,disabled,onChoose,onChange}:{start:number;ranking:{basket?:import("../../../../src/_5_demo/_6_form").Basket;cohort?:'curve'|'post'|'launch'|'recent';volumeRank:'daily'|'start';top?:number}|undefined;extend:(until:number)=>void;sampleTime?:number;rows?:TokenPool[];addresses:string[];end:number;
    defaultDead:boolean;disabled:boolean;onChoose:(addresses:string[])=>void;onChange:()=>void}=$props();
  let query=$state(''),kind=$state<'top'|'new'>('top'),age=$state('');
  let liquidity=$state<number>(),volume=$state<number>(),dead=$state(untrack(()=>defaultDead));
  let remote=$state<Choices>(),saved=$state<TokenPool[]>([]),waiting=$state(false),error=$state('');
  let cleared=$state<string[]>([]);
  let searching=$state(false),only=$state(false),categories=$state<string[]>([]);
  const available=$derived(sampleTime?['Meme','DeFi']:remote?.categories??['Layer 1','Launchpad','DeFi','Stablecoin','Unclassified']);
  let mode=$state<'browse'|'reserve'|'new'>('browse');
  let timer:ReturnType<typeof setTimeout>,controller:AbortController;
  const dollar=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2});
  const money=(n:number|null)=>n===null?'—':dollar.format(n);
  const symbol=(row:PoolChoice)=>row.symbol || row.label.split(' / ')[0];
  const venue=(row:PoolChoice)=>row.dexName || row.dex.split('-').map(x=>x[0]?.toUpperCase()+x.slice(1)).join(' ');
  const days=(row:PoolChoice)=>Math.max(0,((studio?end:(sampleTime??Date.now()/1000))-row.createdAt)/86400);
  const ageText=(row:PoolChoice)=>studio&&row.createdAt>=end?'—':days(row)<1/24?Math.floor(days(row)*1440)+'m':days(row)<1?Math.floor(days(row)*24)+'h':Math.floor(days(row))+'d';
  const known=$derived(new Map([...saved,...rows,...(remote?.rows ?? [])].map(row=>[row.address,row])));
  const picked=$derived(addresses.map(address=>known.get(address)).filter(row=>row!==undefined));
  const studio=$derived(remote?.total!==undefined);
  const candidates=$derived(studio&&remote?remote.rows:!sampleTime && remote && (query.trim().length>=2 && !categorySearch() || kind==='new')?remote.rows:
    [...new Map([...rows,...(remote?.rows ?? [])].map(row=>[row.address,row])).values()]);
  function byToken(rows:TokenPool[]){
    const grouped=new Map<string,TokenPool>();
    const logos=new Map(rows.flatMap(row=>row.iconUrl?[[row.baseMint,row.iconUrl] as const]:[]));
    const rank=(row:TokenPool)=>addresses.includes(row.address)?2:row.createdAt<end?1:0;
    for(const row of rows){
      const token=grouped.get(row.baseMint);
      if(!token || rank(row)>rank(token) || (rank(row)===rank(token) && (row.reserveUsd ?? -1)>(token.reserveUsd ?? -1)))
        grouped.set(row.baseMint,row);
    }
    return [...grouped.values()].map(row=>({...row,iconUrl:logos.get(row.baseMint)}));
  }
  const columns=[
    {key:'symbol',label:'Token',title:'Token symbol'},
    {key:'reserveUsd',label:'Liquidity',title:'Current liquidity in the price pool'},
    {key:'volume24hUsd',label:'24h vol',title:'24-hour volume in the price pool'},
    {key:'createdAt',label:'Age',title:'Age of the price pool'},
  ] as const;
  type Column=typeof columns[number]['key'];
  let sortKey=$state<Column>('volume24hUsd'),ascending=$state(false);
  let list:HTMLDivElement;
  function rankBy(key:Column) {
    ascending=sortKey===key ? !ascending : key==='symbol'||key==='createdAt';
    sortKey=key;if(studio)refresh(0);
    list.scrollTop=0;
  }
  remember('assets',()=>({dead,age,liquidity,volume,categories,sortKey,ascending,kind,mode,only}),data=>{({dead,age,liquidity,volume,categories,sortKey,ascending,kind,mode,only}=data)});
  function compare(a:TokenPool,b:TokenPool,key:Column) {
    const direction=ascending?1:-1;
    if(key==='symbol')return direction*symbol(a).localeCompare(symbol(b),'en',{numeric:true,sensitivity:'base'});
    const left=a[key],right=b[key];
    if(left===null||right===null)return Number(left===null)-Number(right===null);
    return direction*(key==='createdAt'?right-left:left-right);
  }
  const shown=$derived.by(()=>{
    if(ranking)return rows;
    if(only)return picked;
    if(studio)return candidates;
    const searchTerm=query.trim().toLowerCase();
    const matched=byToken(candidates.filter(row=>
      (!categories.length||categories.includes(category(row.baseMint))) &&(dead || row.status!=='dead')
      && (liquidity===undefined || row.reserveUsd!==null && row.reserveUsd>=liquidity)
      && (volume===undefined || row.volume24hUsd!==null && row.volume24hUsd>=volume)
      && (!age || (age==='older'?days(row)>=30:days(row)<=Number(age)))
      && (!searchTerm || category(row.baseMint).toLowerCase().includes(searchTerm)
        || remote&&query.trim().length>=2&&!only&&!categorySearch() || row.baseMint.toLowerCase()===searchTerm
        || row.address.toLowerCase()===searchTerm || row.label.toLowerCase().includes(searchTerm) || row.tokenName?.toLowerCase().includes(searchTerm))));
    const ranked=mode==='reserve'?matched.filter(row=>row.reserveUsd!==null).sort((a,b)=>b.reserveUsd!-a.reserveUsd!).slice(0,10):matched;
    return ranked.sort((a,b)=>compare(a,b,sortKey));
  });
  $effect(()=>{
    const selected=rows.filter(row=>addresses.includes(row.address));
    if (selected.length) saved=[...new Map([...untrack(()=>saved),...selected].map(row=>[row.address,row])).values()];
  });
  function select(address:string) {
    if(addresses.length===1&&addresses.includes(address))only=false;
    const row=known.get(address);
    if (!row) return;
    if (addresses.includes(address)) onChoose(addresses.filter(id=>id!==address));
    else if (addresses.length<MAX_FORM_POOLS) {
      if(row.createdAt>=end){
        const until=remote?.cutoff;
        if(!until||row.createdAt>=until||!confirm(symbol(row)+' launched after your end date. Extend the backtest through '+new Date((until-1)*1000).toISOString().slice(0,10)+' UTC and turn off out-of-sample exclusion?')){
          const box=document.getElementById(prefix+row.baseMint) as HTMLInputElement|null;
          if(box)box.checked=false;
          return;
        }
        extend(until);
      }
      saved=[...new Map([...saved,row].map(item=>[item.address,item])).values()];
      onChoose([...addresses,address]);
      if (query.trim()===address) {query='';refresh();}
    }
  }
  const additions=$derived.by(()=>{const seen=new Set(picked.map(r=>r.pricePool??r.address));
    return shown.filter(r=>{const key=r.pricePool??r.address;if(seen.has(key)||r.createdAt>=end||addresses.includes(r.address))return false;seen.add(key);return true}).slice(0,Math.max(0,MAX_FORM_POOLS-addresses.length))});
  function selectAll(){
    saved=[...new Map([...saved,...additions].map(r=>[r.address,r])).values()];
    onChoose([...addresses,...additions.map(r=>r.address)]);
  }
  function clear(){
    categories=[];only=false;query='';age='';liquidity=undefined;volume=undefined;mode='browse';kind='top';
    if(dead!==defaultDead){dead=defaultDead;include();}else refresh(0);
  }
  function include() {
    const allowed=dead?addresses:addresses.filter(id=>known.get(id)?.status!=='dead');
    if (allowed.length!==addresses.length) onChoose(allowed);else onChange();
    refresh();
  }
  function refresh(delay=225,page=1) {
    if(sampleTime)return;
    if(page===1&&list)list.scrollTop=0;
    clearTimeout(timer);controller?.abort();
    const request=controller=new AbortController();
    const term=!studio&&categorySearch()?'':query.trim();
    const searchKind=kind;
    waiting=true;error='';
    timer=setTimeout(async()=>{
      try {
        const params=new URLSearchParams({mode:'picker',query:term.length>=1?term:'',kind:searchKind,dead:dead?'1':'0'});
        params.set('sort',sortKey);params.set('asc',ascending?'1':'0');params.set('end',String(end));
        if(age)params.set('age',age);
        if(volume!==undefined)params.set('volume',String(volume));
        for(const name of categories)params.append('category',name);
        if(page>1)params.set('page',String(page));
        const answer=await fetch(resolve('/backtester/run')+'?'+params,{signal:request.signal});
        const payload=await readBacktestJson(answer);
        if (!answer.ok) throw new Error(payload.message);
        if (!request.signal.aborted) {
          for(const row of payload.rows as TokenPool[]){
            if(row.iconUrl&&!icons.has(row.baseMint))icons.set(row.baseMint,row.iconUrl);
            if(row.quoteIconUrl&&!icons.has(row.quoteMint))icons.set(row.quoteMint,row.quoteIconUrl);
          }
          if(payload.groups&&categories.some(n=>!n.includes(':')))categories=categories.flatMap(n=>n.includes(':')?[n]:Object.keys(payload.groups).filter(k=>payload.groups[k].includes(n)).map(k=>k+':'+n));
          remote=page===1?payload:{...payload,rows:[...new Map(
            [...(remote?.rows ?? []),...payload.rows].map((row:TokenPool)=>[row.address,row])).values()]};
        }
      } catch (issue) {
        if (!request.signal.aborted) {error=issue instanceof Error?issue.message:'Coin search is unavailable.';remote=undefined;}
      } finally {if (!request.signal.aborted) waiting=false;}
    },delay);
  }
  function categorySearch(){return !!query.trim()&&available.some(name=>name.toLowerCase()===query.trim().toLowerCase());}
  function search(delay=225){mode='browse';only=false;kind=age&&Number(age)<=7?'new':'top';refresh(delay);}
  function quick(value:'reserve'|'new') {sortKey=value==='reserve'?'reserveUsd':'createdAt';ascending=value==='new';mode=value;query='';age=value==='new'?'7':'';kind=value==='new'?'new':'top';refresh(0);}
  function changeAge() {kind=age&&Number(age)<=7?'new':'top';mode='browse';refresh();}
  export function open() { if (!remote && !waiting) refresh(0); }
  let lastFilters='';
  $effect(()=>{
    const key=JSON.stringify([end,categories,volume]);
    if(lastFilters&&key!==lastFilters&&untrack(()=>studio))untrack(()=>refresh());
    lastFilters=key;
  });
  function more(){ if(!ranking&&studio&&!only&&!waiting&&remote?.hasMore&&list.scrollHeight-list.scrollTop-list.clientHeight<200)refresh(0,remote.page+1);
  }
  onDestroy(()=>{clearTimeout(timer);controller?.abort();});
</script>
{#snippet avatar(row:TokenPool)}
  {@const src=icons.get(row.baseMint) ?? row.iconUrl}
  <span class="avatar" style:--tint={tint(row.baseMint)} aria-hidden="true">{symbol(row).slice(0,1)}
    {#if src}<img {src} alt="" width="24" height="24" loading="lazy" referrerpolicy="no-referrer" onerror={e=>e.currentTarget.setAttribute('hidden','')}/>{/if}
  </span>
{/snippet}
{#if ranking?.basket||(studio&&!ranking)}
  <Assets {start} {end} {addresses} rule={ranking?.basket} {disabled} onselect={(basket,values)=>{ranking=basket?{volumeRank:'daily',basket}:undefined;onChoose(values)}}/>
{:else}<fieldset class="asset-picker" {disabled} class:searching onfocusout={e=>{if(!(e.relatedTarget instanceof Node && list.contains(e.relatedTarget)))searching=false}}>
  {#if !sampleTime}
    <div class="select-mode">
      <select aria-label="Asset selection" value={ranking?.volumeRank??'manual'} onchange={e=>{
        const mode=e.currentTarget.value;
        ranking=mode==='daily'||mode==='start'?{volumeRank:mode,top:ranking?.top??20,cohort:ranking?.cohort}:undefined;
        searching=false;only=false;list.scrollTop=0;onChange();
      }}>
        <option value="manual">Manual selection</option>
        <option value="start">Top volume · At start</option>
        <option value="daily">Top volume · Daily</option>
      </select>
      {#if ranking}<label>Top <input aria-label="Top N" type="number" min="1" max="100" step="1" required bind:value={ranking.top} oninput={()=>queueMicrotask(onChange)} /></label>{/if}
    </div>
  {/if}
  {#if ranking}
    <Cohort bind:ranking change={onChange}/>
    <p>{ranking.volumeRank==='daily'?'Re-rank at 00:00 UTC each day. Open trades keep their exit rules.':'Keep the same basket for the full run.'} Ranked by the previous UTC day’s USD volume, including delisted tokens.</p>
    <input type="hidden" name="includeDead" value="1"/>
    <small class="scope">{rows.length?rows.length+' pools · Prior volume at first inclusion':'Waiting for volume rankings…'}</small>
  {:else}
  <Filters {studio} groups={remote?.groups} {end} bind:searching onSearchFocus={()=>{list.scrollTop=0}} bind:query bind:age bind:liquidity bind:volume bind:dead bind:categories
    {available} {mode} {include} {changeAge} {quick} {search} {clear}/>
  <div class="actions">
    <button type="button" aria-pressed={only} title={only?'Show all tokens':'Show selected tokens'} onclick={()=>{only=!only;list.scrollTop=0}}>{addresses.length} selected{only?' · Show all':''}</button>
  {#if picked.length&&addresses.length<=3&&!only}<div class="chips" aria-live="polite">
    {#each picked as row (row.address)}<button type="button" aria-label={'Remove '+symbol(row)} title={row.label+' · '+venue(row)} onclick={()=>select(row.address)}>{@render avatar(row)}<span class="ticker">{symbol(row)}</span> <span aria-hidden="true">×</span></button>{/each}
  </div>{/if}
    {#if additions.length}<button type="button" onclick={selectAll}>{additions.length===shown.length?'Select all':'Add'} ({additions.length})</button>{/if}
    {#if addresses.length}
      <button type="button" onclick={()=>{cleared=[...addresses];only=false;onChoose([]);}}>Clear</button>
    {:else if cleared.length}
      <button type="button" title="Restore cleared assets" onclick={()=>onChoose([...cleared])}>Restore</button>
    {/if}
  </div>
  {/if}
  <div class="scroll" bind:this={list} onscroll={more}><table aria-label="Solana tokens"><thead><tr>
    {#if ranking}<th>Token</th><th>First in</th><th>Days</th><th>Prior vol</th>{:else}
    {#each columns.filter(c=>!studio||c.key!=='reserveUsd') as column}
      <th scope="col" aria-sort={sortKey===column.key?(ascending?'ascending':'descending'):undefined}>
        <button type="button" disabled={studio&&column.key==='reserveUsd'} title={column.title} onclick={()=>rankBy(column.key)}>{studio&&column.key==='volume24hUsd'?'Latest 24h':column.label}</button>
      </th>
    {/each}
    {/if}
  </tr></thead>
    <tbody>{#each shown as row (row.address)}
      {@const id=prefix+row.baseMint}
      <tr class:selected={addresses.includes(row.address)} data-token-mint={row.baseMint}>
      {#if ranking}
        <th scope="row"><span class="coin">{@render avatar(row)}{symbol(row)}</span></th>
        <td>{row.firstRank?new Date(row.firstRank*1000).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'}):'—'}</td><td>{row.rankDays}</td><td>{money(row.volume24hUsd)}</td>
      {:else}
      <th scope="row"><label class="coin"><input {id} type="checkbox" aria-label={'Select '+symbol(row)} checked={addresses.includes(row.address)}
        disabled={!addresses.includes(row.address) && (addresses.length>=MAX_FORM_POOLS || row.createdAt>=(remote?.cutoff??end))} onchange={()=>select(row.address)}>
        {@render avatar(row)}
        <span class="token-name" title={row.label+' · '+venue(row)}><b><MarketLink address={row.baseMint} label={symbol(row)}/></b>{#if row.facts}<AssetTags facts={row.facts}/>{:else}<small>{row.category ?? category(row.baseMint)}</small>{/if}
          {#if row.status==='dead'&&!row.facts}<small>Inactive</small>{:else if row.createdAt>=end}<small>After your end date{studio?' · Select to extend':''}</small>{/if}</span></label></th>
      {#if !studio}<td><label for={id}>{money(row.reserveUsd)}</label></td>{/if}<td><label for={id}>{money(row.volume24hUsd)}</label></td><td><label for={id}>{ageText(row)}</label></td>
      {/if}
    </tr>{/each}</tbody></table>
    {#if !ranking&&waiting}<p role="status">Searching coins…</p>
    {:else if !ranking&&error}<p role="status">{error}</p>
    {:else if !ranking&&!shown.length}<p role="status">No coins match these filters.</p>{/if}
  </div>
  {#if !studio && !only && remote?.hasMore && mode!=='reserve'}<button class="more" type="button" disabled={waiting} onclick={()=>refresh(0,(remote?.page ?? 1)+1)}>Load more tokens</button>{/if}
  {#if !ranking}<small class="scope">{mode==='reserve'?'Ranked within this list. ':''}{sampleTime?'Synthetic sample':remote?.scope ?? 'Selected tokens'} · {remote?.total!==undefined?remote.total.toLocaleString('en-US')+' tokens':'Metrics from the price pool'} · Up to {MAX_FORM_POOLS} per run</small>{/if}
</fieldset>{/if}
