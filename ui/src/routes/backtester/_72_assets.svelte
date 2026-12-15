<script lang="ts">
 import {runErrors} from './_92_run_error.svelte';
 const notify=runErrors();
 import {readBacktestJson} from './_1_candle_response';
 import {resolve} from '$app/paths';
 import type {Basket} from '../../../../src/_5_demo/_6_form';
 import {getTokenIcons,tint} from './_39_tokens';
 import MarketLink from './_49_market_link.svelte';
 import './_73_assets.css';
 type Row={mint:string;pool:string;symbol:string;name:string;created:number;volume:number|null;labels:string[];icon:string|null};
 type Index={rows:Row[];counts:[string,number][];total:number};
 let {start,end,addresses,rule,disabled,onselect}:{start:number;end:number;addresses:string[];rule?:Basket;disabled:boolean;onselect:(rule:Basket|undefined,values:string[])=>void}=$props();
 const empty=():Basket=>({categories:[],age:'',minimum:0,percent:0,except:[],search:''});
 const icons=getTokenIcons(),size=60,fmt=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2});
 let data=$state.raw<Index>(),error=$state(''),query=$state(''),page=$state(0),only=$state(false);
 let draft=$state<Basket>(),key=$state<'volume'|'created'|'symbol'>('volume'),direction=$state(-1);
 const uid=$props.id();
 let amount=$state<number>(),unit=$state('d'),operator=$state('<=');
 const presets:Record<string,string>={hour:'<=1h',day:'<=1d',week:'<=7d',month:'<=30d',older:'>=30d'};
 function filters(reset=false){
   const b=reset||!rule?empty():rule;
   const value=presets[b.age]??b.age;
   amount=value?Number(value.slice(2,-1)):undefined;
   unit=value.endsWith('h')?'h':'d';
   operator=value.startsWith('>=')?'>=':'<=';
   draft={...b,categories,except:[],search:''};
 }
 const invalidAge=$derived(amount!==undefined&&(!Number.isInteger(amount)||amount<1||amount>999999));
 const categories=$derived(rule?rule.categories:[]);
 let chips=$state<[string,number][]>([]);
 let reload=$state(0);
 const request=$derived(new URLSearchParams({mode:'picker',start:String(start),end:String(end),basket:JSON.stringify({...rule??empty(),except:[]})}).toString());
 $effect(()=>{
   void reload;
   const url=resolve('/backtester/run')+'?'+request,controller=new AbortController();
   error='';data=undefined;page=0;
   fetch(url,{signal:controller.signal}).then(async res=>{
     const result=await readBacktestJson(res);
     if(!res.ok)throw new Error(result.message);
     if(!controller.signal.aborted){
       data=result;
       chips=[['All',result.total],...result.counts];
     }
   }).catch(e=>{if(!controller.signal.aborted){const message=e instanceof Error?e.message:'Could not load assets.';if(!notify('Assets',message,()=>reload++))error=message}});
   return ()=>controller.abort();
 });
 const selected=$derived(new Set(rule?rule.except:addresses));
 const checked=(r:Row)=>rule?!selected.has(r.pool):selected.has(r.pool);
 const count=$derived(rule?data?.rows.filter(checked).length:addresses.length);
 const rows=$derived.by(()=>{
   const term=query.trim().toLowerCase();
   return data?.rows.filter(r=>(!only||checked(r))&&(!term||[r.symbol,r.name,r.pool,r.mint,...r.labels].some(v=>v?.toLowerCase().includes(term))))
    .sort((a,b)=>{
      const x=a[key],y=b[key];
      if(x===y)return a.symbol.localeCompare(b.symbol);
      if(x===null||y===null)return x===null?1:-1;
      return direction*(x<y?-1:1);
    })??[];
 });
 const n=$derived(rows.filter(checked).length),all=$derived(n>0&&n===rows.length);
 const last=$derived(Math.max(0,Math.ceil(rows.length/size)-1)),index=$derived(Math.min(page,last));
 function select(b?:Basket){
   draft=undefined;query='';page=0;only=false;error='';onselect(b,[]);
 }
 function toggle(r:Row){
   const next=new Set(selected);
   if(!next.delete(r.pool))next.add(r.pool);
   if(rule&&next.size>240||!rule&&next.size>100){
     const message=rule?'Up to 240 exclusions. Narrow your filters.':'Use Filters or Select all for more than 100 assets.';if(!notify('Assets',message))error=message;return;
   }
   error='';
   if(checked(r)&&count===1)return select();
   if(rule)onselect({...rule,except:[...next]},[]);
   else onselect(undefined,[...next]);
 }
 function category(name:string){
   const list=categories;
   const next=name==='All'?[]:list.includes(name)?list.filter(x=>x!==name):[...list,name];
   if(name!=='All'&&!next.length)return select();
   select({...rule??empty(),categories:next,except:[],search:''});
 }
 const date=(time:number)=>new Date(time*1000).toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
 const age=(r:Row)=>r.created>start?'New':Math.floor((start-r.created)/86400)+'d';
</script>
{#snippet info(text:string)}
 <button type="button" class="hint" aria-label={text}>ⓘ<span role="tooltip">{text}</span></button>
{/snippet}
{#snippet sort(name:string,k:typeof key)}
 <button type="button" onclick={()=>{direction=k===key?-direction:k==='volume'?-1:1;key=k;page=0}}>{name}{key===k?(direction===1?' ↑':' ↓'):''}</button>
{/snippet}
<fieldset class="asset-picker studio-assets" {disabled} onkeydown={e=>{if(draft&&e.key==='Escape'){e.stopPropagation();draft=undefined}}}>
 <input type="hidden" name="includeDead" value="1"/>
 <div class="asset-tools">
  <input type="search" placeholder="Search tokens" aria-label="Search tokens" maxlength="100" bind:value={query} oninput={()=>page=0} onkeydown={e=>{if(e.key==='Enter')e.preventDefault()}}/>
  <button type="button" aria-label="Filters" aria-expanded={!!draft} onclick={()=>{if(draft)draft=undefined;else filters()}}>☷　Filters{rule?.age||rule?.minimum||rule?.percent?' •':''}</button>
 </div>
 {#if error}<p role="alert">{error} {#if !data}<button type="button" onclick={()=>reload++}>Retry</button>{/if}</p>{/if}
 {#if draft}
 <div class="sheet">
  <div class="bar"><strong>Filters</strong><button type="button" onclick={()=>filters(true)}>Reset</button><button type="button" aria-label="Close filters" onclick={()=>draft=undefined}>×</button></div>
  <div class="options">
   <div>Age {@render info('Pool age at each backtest decision. Only pools already created at that time qualify.')}
    <div class="age-input">
     <select aria-label="Age comparison" bind:value={operator}><option value="<=">≤</option><option value=">=">≥</option></select>
     <input aria-label="Age" type="number" min="1" max="999999" step="1" placeholder={unit==='h'?'e.g. 12':'e.g. 7'} list={uid+'age'} bind:value={amount}/>
     <datalist id={uid+'age'}>{#each unit==='h'?[1,6,12,24]:[1,7,30] as v}<option value={v}></option>{/each}</datalist>
     <select aria-label="Age unit" bind:value={unit}><option value="d">Days</option><option value="h">Hours</option></select>
    </div>
   </div>
   <div>Min. 24h Trading Vol {@render info('USD volume for the previous full UTC day, updated each backtest day.')}
    <input aria-label="Min. 24h Trading Vol" type="number" min="0" max="1000000000000" step="any" placeholder="e.g. 10000" value={draft.minimum||''} oninput={e=>{if(draft)draft.minimum=Number(e.currentTarget.value)}}/>
   </div>
   <div>Top 24h Trading Vol {@render info('Ranks matching pools each day by the previous UTC day’s volume.')}
    <label class="percent"><input type="number" aria-label="Top 24h Trading Vol" min="0" max="100" step="any" placeholder="e.g. 7.5" list={uid+'pct'} value={draft.percent||''} oninput={e=>{if(draft)draft.percent=Number(e.currentTarget.value)}}/>
     <datalist id={uid+'pct'}>{#each [1,5,10,25,50] as v}<option value={v}></option>{/each}</datalist>
    </label>
   </div>

  </div>
  {#if invalidAge||draft.percent<0||draft.percent>100||draft.minimum<0}<small role="alert">{invalidAge?'Enter a positive whole age up to 999999.':draft.percent<0||draft.percent>100?'Enter a percentage from 0 to 100.':'Enter a nonnegative volume.'}</small>{/if}
  <button type="button" class="apply" disabled={!data||invalidAge||draft.minimum<0||draft.percent<0||draft.percent>100} onclick={()=>{if(draft)select({...draft,age:amount===undefined?'':operator+amount+unit})}}>Apply</button>
 </div>
 {:else}
 <section aria-label="Categories" class="categories">
  {#each chips as [name,num] (name)}
   <button type="button" data-category={name} aria-pressed={name==='All'?!categories.length:categories.includes(name)} onclick={()=>category(name)}>{name} <small>({num.toLocaleString('en-US')})</small></button>
  {/each}
 </section>
 <div class="bar selection">
  <button type="button" aria-pressed={only} disabled={!count} title="Show selected assets only" onclick={()=>{only=!only;page=0}}>{count===undefined?'…':count.toLocaleString('en-US')} selected</button>
  {#if rule||count}<button type="button" class="clear" onclick={()=>select()}>Clear</button>{/if}
  {#if last>0}
   <nav aria-label="Asset pages">
    <button type="button" aria-label="Previous page" disabled={!index} onclick={()=>page=index-1}>‹</button>
    {index+1} / {last+1}
    <button type="button" aria-label="Next page" disabled={index>=last} onclick={()=>page=index+1}>›</button>
   </nav>
  {/if}
 </div>
 {#key index}
 <div class="scroll">
  <table><thead><tr><th><div class="coin">
    <input type="checkbox" aria-label="Select all matching tokens" disabled={!rows.length} checked={all} indeterminate={n>0&&!all}
     onchange={()=>select(all?undefined:{...rule??empty(),categories,except:[],search:query.trim()||rule?.search||''})}/>
    {@render sort('Token','symbol')}</div></th>
   <th><div class="metric">{@render sort('Current Vol','volume')}{@render info('USD volume for the latest 24 hours in Studio. Backtest filters use historical volume each day.')}</div></th>
   <th><div class="metric">{@render sort('Age','created')}{@render info(`Pool age at the start of ${date(start)} UTC. New means the pool launched during the backtest.`)}</div></th></tr></thead>
  <tbody>{#each rows.slice(index*size,(index+1)*size) as r (r.pool)}
   <tr data-token-mint={r.mint} class:selected={checked(r)}>
    <td><div class="coin"><input type="checkbox" aria-label={'Select '+r.symbol} checked={checked(r)} onchange={e=>{toggle(r);queueMicrotask(()=>{(e.target as HTMLInputElement).checked=checked(r)})}}/>
     <span class="avatar" style:--tint={tint(r.mint)}>{r.symbol.slice(0,1)}
      {#if r.icon}<img loading="lazy" src={r.icon} alt="" referrerpolicy="no-referrer" onload={()=>{if(r.icon)icons.set(r.mint,r.icon)}} onerror={e=>e.currentTarget.setAttribute('hidden','')}/>{/if}
     </span>
     <div class="token-name"><b><MarketLink address={r.mint} label={r.symbol}/></b><small title={r.labels.join(' · ')}>{r.labels.join(' · ')}</small></div>
    </div></td>
    <td>{r.volume===null?'—':'$'+fmt.format(r.volume)}</td><td>{age(r)}</td>
   </tr>
  {/each}</tbody></table>
  {#if !rows.length&&!error}<p>{data?'No matching tokens':'Loading tokens…'}</p>{/if}
 </div>
 {/key}
 {/if}
</fieldset>
