<script lang="ts">
 import {cache,read,write,clearRun,loadReport,loadSaved,importSaved,renameSaved,type SavedStrategy} from "./_58_session.svelte";
 import RunError,{registerRunError} from './_92_run_error.svelte';
 import History from './_91_run_history.svelte';
 import type {ReportData} from './_80_periods';
 import FormPage from './_16_form_page.svelte';
 import {onMount,tick} from 'svelte';
 import {SvelteSet} from 'svelte/reactivity';
 let notice=$state<{area:string;message:string;retry?:()=>void}>();
 registerRunError(issue=>{notice=issue});
 const mounted=new SvelteSet([1]);
 let ready=$state(false);
 let reports:Record<number,unknown>={};
 let next=1,generation=$state(0);
 let runs=$state([{id:1,alias:'',name:'',busy:false}]);
 let blank=$state(false);
 let active=$state(1),previous=$state<number>();
 function activate(id:number){
   mounted.add(id);
   if(id!==active){previous=active;active=id}
 }
 const backTab=$derived(runs.find(r=>r.id===previous&&r.id!==active)??runs.find(r=>r.id!==active));
 function exitSetup(){
   if(backTab)activate(backTab.id);
   else window.parent.location.assign('/');
 }
 function escapeSetup(node:HTMLButtonElement){
   if(document.activeElement===document.body)node.focus({preventScroll:true});
   function escape(e:KeyboardEvent){
     if(e.key!=='Escape'||e.repeat||e.defaultPrevented||e.isComposing||node.disabled)return;
     const panel=node.closest('aside');
     if(document.querySelector('dialog[open],:popover-open')||panel?.querySelector('[data-picker][aria-expanded=true],.asset-picker.searching'))return;
     e.preventDefault();
     exitSetup();
   }
   window.addEventListener('keydown',escape);
   return {destroy:()=>window.removeEventListener('keydown',escape)};
 }
 onMount(()=>{
   const saved=read<{blank?:boolean;active:number;runs:{id:number;alias?:string;name?:string}[]}>('tabs');
   if(!saved?.runs?.some(r=>r.id===saved.active)){ready=true;return}
   runs=saved.runs.map(r=>({id:r.id,alias:r.alias||'',name:r.name??read<{strategyName:string}>(r.id+':realRun')?.strategyName??'',busy:false}));
   blank=saved.blank===true;
   active=saved.active;mounted.clear();mounted.add(active);next=Math.max(...runs.map(r=>r.id));
   const savedRuns=runs.flatMap(({id,alias,name})=>{
     const pointer=read<string>(id+':report');
     return pointer?[{id:pointer,alias,name:name||'Strategy '+id}]:[];
   });
   Promise.all([importSaved(savedRuns),...runs.map(async r=>{reports[r.id]=await loadReport(r.id+':')})]).then(()=>ready=true);
 });
 $effect(()=>{if(ready)write('tabs',{active,blank,runs:runs.filter(r=>r.id===active||r.name).map(({id,alias,name})=>({id,alias,name}))})});
 $effect(()=>{if(blank&&runs[0].name)blank=false});
 $effect(()=>{if(cache.warning){notice={area:'Saved strategies',message:cache.warning};cache.warning=''}});
 function add(){
   if(blank){blank=false;return}
   activate(++next);
   runs.push({id:active,alias:'',name:'',busy:false});
 }
 async function archive(source:number,report:unknown,settings:Record<string,unknown>){
   const id=++next;
   for(const [key,value] of Object.entries(settings))write(id+':'+key,value);
   reports[id]=report;
   const pointer=read<string>(source+':report');
   if(pointer){write(id+':report',pointer);clearRun(source+':report')}
   const index=runs.findIndex(run=>run.id===source);
   const previous=runs[index];
   runs.splice(index,0,{id,alias:previous.alias,name:previous.name,busy:false});
 }
 function close(i:number){
   if(runs[i].busy)return;
   const key=runs[i].id+':';
   mounted.delete(runs[i].id);
   clearRun(key);delete reports[runs[i].id];
   if(runs.length===1){
     previous=editing=undefined;
     generation++;active=next=1;mounted.add(active);
     blank=true;
     runs=[{id:1,alias:'',name:'',busy:false}];
     return;
   }
   if(active===runs[i].id)activate(runs[i===0?1:i-1].id);
   runs.splice(i,1);
 }
 let editing=$state<number>(),draft=$state('');
 let switchedAt=0;
 function rename(run:typeof runs[number]){
   draft=run.alias||run.name||'Strategy '+run.id;
   editing=run.id;
 }
 function selectTab(run:typeof runs[number],event:MouseEvent){
   if(active!==run.id){activate(run.id);switchedAt=event.timeStamp}
   else if(event.detail&&switchedAt&&event.timeStamp-switchedAt<450)rename(run);
 }
 function commitName(run:typeof runs[number]){
   if(editing!==run.id)return;
   run.alias=draft.trim();
   void renameSaved(run.id+':',run.alias);
   editing=undefined;
 }
 async function reopen(saved:SavedStrategy){
   const existing=runs.find(run=>read<string>(run.id+':report')===saved.id);
   if(existing){activate(existing.id);return}
   const report=await loadSaved(saved.id) as ReportData|undefined;
   if(!report)return;
   const id=++next;
   for(const [key,value] of Object.entries(report.panel??{}))if(value!==undefined)write(id+':'+key,value);
   write(id+':report',saved.id);
   reports[id]=report;
   if(blank){mounted.delete(active);clearRun(active+':');runs=[];blank=false}
   runs.push({id,alias:saved.alias,name:saved.name,busy:false});
   activate(id);
 }
 let strip=$state<HTMLElement>();
 let overflow=$state(false),left=$state(false),right=$state(false);
 function measure(){
   if(!strip)return;
   const needsArrows=strip.scrollWidth>strip.parentElement!.clientWidth+1;
   if(needsArrows!==overflow){
     overflow=needsArrows;
     void tick().then(()=>strip?.querySelector('.tab.active')?.scrollIntoView({block:'nearest',inline:'nearest'}));
   }
   left=strip.scrollLeft>1;
   right=strip.scrollLeft+strip.clientWidth<strip.scrollWidth-1;
 }
 function watchStrip(node:HTMLElement){
   const observer=new ResizeObserver(measure);
   observer.observe(node);
   observer.observe(node.firstElementChild!);
   return {destroy:()=>observer.disconnect()};
 }
 function scroll(direction:number){
   strip?.scrollBy({left:direction*strip.clientWidth*.85,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 }
 function middleClose(node:HTMLElement, id:number){
   function middle(e:MouseEvent){
     if(e.button!==1)return;
     e.preventDefault();
     if(e.type==='auxclick'){
       const index=runs.findIndex(run=>run.id===id);
       if(index>=0)close(index);
     }
   }
   node.addEventListener('mousedown',middle);
   node.addEventListener('auxclick',middle);
   return {destroy:()=>{node.removeEventListener('mousedown',middle);node.removeEventListener('auxclick',middle)}};
 }
 function focusName(node:HTMLInputElement){node.focus();node.select()}
 function reveal(node:HTMLElement){node.scrollIntoView({block:'nearest',inline:'nearest'})}
</script>
{#snippet exitButton()}
 <button type="button" class="exit-setup" use:escapeSetup disabled={runs.find(r=>r.id===active)?.busy}
   title={backTab?'Return to previous strategy (Esc)':'Back to Studio Home (Esc)'} aria-label="Exit setup" aria-keyshortcuts="Escape" onclick={exitSetup}>
   <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
 </button>
{/snippet}
{#snippet tabs()}
 <nav class="runs" aria-label="Strategy runs">
  <History select={reopen}/>
  <div class="scroll-tabs">
   {#if overflow}<button type="button" class="arrow" class:edge={!left} aria-label="Scroll strategies left" title="Scroll strategies left" onclick={()=>scroll(-1)}>‹</button>{/if}
   <div class="strip" bind:this={strip} use:watchStrip onscroll={measure}>
    <div class="track">
   {#each (blank?[]:runs) as run,i (run.id)}
    {@const [parent,child]=run.name.split(' · ')}
    {@const label=run.alias||run.name||'Strategy '+run.id}
    {@const number=1+runs.slice(0,i).filter(r=>(r.alias||r.name||'Strategy '+r.id)===label).length}
    <div class="tab" class:active={active===run.id} use:middleClose={run.id}>
     {#if editing===run.id}
     <input use:focusName aria-label="Rename strategy" maxlength="64" bind:value={draft}
       onblur={()=>commitName(run)}
       onkeydown={e=>{
         if(e.key==='Escape'){editing=undefined;e.preventDefault()}
         if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}
       }}/>
     {:else}
     <button type="button" class="switch" aria-pressed={active===run.id} title={label+(number>1?' ('+number+')':'')+' · Double-click to rename'}
       onclick={e=>selectTab(run,e)} ondblclick={()=>rename(run)}
       onkeydown={e=>{if(e.key==='F2'){e.preventDefault();activate(run.id);rename(run)}}}>
      <span>{run.alias||parent || 'Strategy '+run.id}{#if !run.alias&&child}<span class="child"> · {child}</span>{/if}</span>
      {#if number>1}<b>({number})</b>{/if}
      {#if run.busy}…{/if}
     </button>
     {/if}
     <button type="button" class="close" title="Close strategy" disabled={run.busy} aria-label={'Close strategy '+run.id} onclick={()=>close(i)}>×</button>
     {#if active===run.id}<i use:reveal></i>{/if}
    </div>
   {/each}
    </div>
   </div>
   {#if overflow}<button type="button" class="arrow" class:edge={!right} aria-label="Scroll strategies right" title="Scroll strategies right" onclick={()=>scroll(1)}>›</button>{/if}
  </div>
  <button type="button" class="new" title="New strategy" aria-label="New strategy" onclick={add}>+</button>
 </nav>
{/snippet}
{#if ready}
{#key generation}
{#each runs as run (run)}
 {#if mounted.has(run.id)}<div hidden={active!==run.id}>
  <FormPage exitButton={active===run.id?exitButton:undefined} {archive} bind:alias={run.alias} runId={run.id} cached={reports[run.id]} tabs={active===run.id?tabs:undefined} bind:busy={run.busy} bind:runName={run.name}/>
 </div>{/if}
{/each}
{/key}
{/if}
<RunError {notice} close={()=>{notice=undefined}} />

<style>
 .exit-setup{display:grid;place-items:center;width:28px;height:28px;border-radius:5px;margin-left:4px}
 .exit-setup:hover{background:var(--tx-control)}
 .runs,.scroll-tabs,.strip,.track,.tab{display:flex;align-items:center;min-width:0;gap:4px}
 .runs{flex:1}
 .scroll-tabs{flex:0 1 auto}
 .strip{flex:1;overflow-x:auto;scrollbar-width:none}
 .strip::-webkit-scrollbar{display:none}
 .track{flex:none}
 .arrow{display:grid;place-items:center;flex:none;width:24px;height:28px;border-radius:6px;font-size:21px}
 .arrow:hover{background:var(--tx-control)}
 .edge{visibility:hidden}
 .tab{position:relative;flex:none;border-radius:7px;gap:0}
 .active{background:#292636}
 button{font-weight:500;font-family:inherit;font-size:12px;background:none;border:0;color:var(--tx-muted);cursor:pointer;padding:0}
 button:hover,.active .switch{color:var(--tx-text)}
 .tab input{width:160px;box-sizing:border-box;font:inherit;font-size:12px;padding:6px 9px;border-radius:5px;border:1px solid var(--tx-accent);background:var(--tx-control);color:var(--tx-text)}
 .switch{display:flex;padding:7px 10px;max-width:235px;text-align:left}
 .switch b{margin-left:4px;font-weight:600}
 .switch>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .child{color:var(--tx-muted);font-weight:400}
 .close,.new{width:26px;height:28px;flex:none;border-radius:6px;font-size:16px}
 .new{font-size:20px}
 .close:hover,.new:hover{background:#34323f}
 i{position:absolute;inset:0;pointer-events:none}
 @media(max-width:720px){.runs{width:100%;order:2;flex-basis:100%}.switch{max-width:180px}}
</style>
