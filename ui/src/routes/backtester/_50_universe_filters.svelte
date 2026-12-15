<script lang="ts">
  let {groups,end,studio,searching=$bindable(),onSearchFocus,query=$bindable(),age=$bindable(),liquidity=$bindable(),volume=$bindable(),dead=$bindable(),categories=$bindable(),
    available,mode,include,changeAge,quick,search,clear}:{
    groups?:Record<string,string[]>;end:number;studio:boolean;searching:boolean;onSearchFocus:()=>void;query:string;age:string;liquidity:number|undefined;volume:number|undefined;dead:boolean;categories:string[];
    available:string[];mode:string;include:()=>void;changeAge:()=>void;quick:(mode:'reserve'|'new')=>void;
    search:(delay?:number)=>void;clear:()=>void
  }=$props();
  let open=$state(false);
  const count=$derived(categories.length+Number(!!age)+Number(liquidity!==undefined)+Number(volume!==undefined)+Number(mode==='reserve'));
  const colors:Record<string,string>={'Layer 1':'#aa94ff',Launchpad:'#90baff',DeFi:'#62d6bc',Stablecoin:'#92d1ff',Meme:'#f7b172',Unclassified:'#9999aa'};
</script>
<div class="bar">
  <label class="search">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg>
    <input type="search" aria-label="Search Solana tokens" placeholder="Search tokens" title="Search by token, category or address" maxlength="100"
      onfocus={()=>{searching=true;onSearchFocus()}} onclick={()=>searching=true} bind:value={query} oninput={()=>search()} onkeydown={e=>{if(e.key==='Escape')searching=false;else if(e.key==='Enter'){e.preventDefault();search(0);}}}/>
  </label>
  <button type="button" class="filter" aria-label="Filters" aria-expanded={open} class:active={open||count>0} onclick={()=>open=!open}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h5m5 0h8M3 17h9m5 0h4"/><circle cx="10.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/></svg>
    Filters{count?' · '+count:''}
  </button>
</div>
<div class="filters" hidden={!open}>
  <div class="fields">
    <label>Pool age<select bind:value={age} onchange={changeAge}>
      <option value="">Any age</option><option value={String(1/24)}>≤ 1 hour</option>
      <option value="1">≤ 1 day</option><option value="7">≤ 7 days</option><option value="30">≤ 30 days</option><option value="older">≥ 30 days</option>
    </select></label>
    {#if !studio}<label>Liquidity ≥<input type="number" min="0" max="1000000000000" placeholder="USD" bind:value={liquidity}></label>{/if}
    <label>Volume ≥<input type="number" min="0" max="1000000000000" placeholder="USD / 24h" bind:value={volume}></label>
  </div>
  {#if studio}
    <div class="fields facets">
      {#each Object.entries(groups??{}) as [group,options]}
        <label>{group}
          <select aria-label={group} onchange={e=>{
            const value=e.currentTarget.value;
            if(value){
              categories=[...categories,group+':'+value];
              if(group==='Listing'&&!dead&&['Inactive','Delisted'].includes(value)){dead=true;include()}
            }
            e.currentTarget.value='';
          }}>
            <option value="">{categories.some(t=>t.startsWith(group+':'))?'Add another':'Any'}</option>
            {#each options as name}<option disabled={categories.includes(group+':'+name)}>{name}</option>{/each}
          </select>
        </label>
      {/each}
    </div>
    {#if categories.length}
      <div class="wrap sectors">
        {#each categories as name}
          <button type="button" aria-label={'Remove '+name} onclick={()=>categories=categories.filter(n=>n!==name)}>{name.endsWith(':Unknown')?name.replace(':',' · '):name.split(':').at(-1)} ×</button>
        {/each}
      </div>
    {/if}
    <small>Stage and age at {new Date((end-1)*1000).toLocaleDateString('en-GB',{timeZone:'UTC'})} UTC. Listing and sector labels are current.</small>
  {:else}
  <div class="wrap">{#each available as name}
    <button type="button" aria-pressed={categories.includes(name)}
      onclick={()=>categories=categories.includes(name)?categories.filter(n=>n!==name):[...categories,name]}>
      <i style:background={colors[name]}></i>{name}
    </button>
  {/each}</div>
  {/if}
  {#if !studio}<div class="wrap"><button type="button" class:active={mode==='reserve'} onclick={()=>quick('reserve')}>Top 10 by liquidity</button>
    <button type="button" class:active={mode==='new'} onclick={()=>quick('new')}>New this week</button></div>{/if}
  <div class="bar">
    <label class="dead"><input type="checkbox" name="includeDead" bind:checked={dead} onchange={include}> Include inactive tokens</label>
    <button class="clear" type="button" onclick={clear}>Clear filters</button>
  </div>
</div>
<style>
  .bar,.search,.wrap,button,.dead { display:flex;align-items:center;gap:6px; }
  .bar { justify-content:space-between; }
  .search,.filter { border-radius:8px;background:var(--tx-control);border:1px solid var(--tx-line);height:38px;box-sizing:border-box;padding:0 10px; }
  .search { flex:1;min-width:0;color:var(--tx-muted); }
  .search:focus-within { border-color:var(--tx-accent); }
  svg { width:16px;height:16px;flex:none;stroke:currentColor;fill:none;stroke-width:1.75; }
  input,select { color:var(--tx-text);min-width:0;font:inherit; }
  .search input { width:100%;border:0;background:none;outline:none;padding:0;font-size:12px; }
  button { padding:4px 8px;cursor:pointer;background:var(--tx-control);color:var(--tx-text);font:inherit;font-size:11px;border:1px solid var(--tx-line);border-radius:16px; }
  .filter { font-size:12px; }
  .filters { border:1px solid var(--tx-line);padding:10px;border-radius:9px;font-size:11px;color:var(--tx-muted); }
  .filters:not([hidden]) { display:grid;gap:9px; }
  .fields { display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px; }
  .fields:has(> :only-child),.fields:has(> :nth-child(2):last-child){grid-template-columns:repeat(2,minmax(0,1fr))}
  .sectors { max-height:80px;overflow:auto; }
  .facets{grid-template-columns:repeat(2,minmax(0,1fr))}
  .filters small{font-size:11px;line-height:1.35}
  .fields input,.fields select { box-sizing:border-box;width:100%;margin-top:4px;background:var(--tx-control);border:1px solid var(--tx-line);border-radius:5px;padding:5px; }
  .wrap { flex-wrap:wrap; }
  i { width:7px;height:7px;border-radius:50%; }
  .active,[aria-pressed=true] { border-color:var(--tx-accent);background:color-mix(in srgb,var(--tx-accent) 12%,var(--tx-background)); }
  .clear { padding:0;background:none;border:0; }
  button:hover,.clear,.active { color:var(--tx-accent); }
  input[type=checkbox] { margin:0;accent-color:var(--tx-accent); }
 @media(max-height:810px),(max-width:720px){
  .filters:not([hidden]){gap:5px;padding:6px}
 }
 @media(max-height:760px) and (min-width:721px){
  .filters:not([hidden]){grid-template-columns:1fr auto}
  .fields,.filters small,.filters .bar{grid-column:1/-1}
  .search,.filter{height:32px}
 }
</style>
