<script lang="ts">
 import {remember} from "./_58_session.svelte";
 import {compileFormula} from '../../../../src/_3_engine/_2_formula';
 import {describeFormula} from '../../../../src/_3_engine/_2_formula/_3_describe';
 import {untrack} from 'svelte';
 import {presets,title} from './_53_notes';
 let {controls,middle,error,sample,interval,change,custom,seconds=$bindable(),edit }:{controls:import('svelte').Snippet;middle:import('svelte').Snippet;error:string;sample:boolean;interval:number;change:(name:string,entry:string,exit:string)=>void;custom:boolean;seconds:number;edit:()=>void}=$props();
 const initialSample=untrack(()=>sample);
 let index=$state(initialSample?0:-1),look=$state(initialSample?3:20),move=$state(1),tp=$state(initialSample?6:10),sl=$state(initialSample?4:5);
 let expanded=$state(false);
 let dialog:HTMLDialogElement,about=$state(0),picker=$state<HTMLDivElement>();
 const initial=untrack(()=>Math.max(0,seconds));
 let hours=$state(Math.floor(initial/3600)),minutes=$state(Math.floor(initial/60)%60),sec=$state(initial%60);
 let trailing=$state(false),trail=$state(5);
 let options=$state<Record<number,{seconds:number;trailing:boolean;trail:number}>>({});
 remember('builder',()=>({index,look,move,tp,sl,options,trailing,trail}),data=>{
   ({index,look,move,tp,sl}=data);
   if(data.options)({options,trailing,trail}=data);
   if(!initialSample&&presets[index]?.name==='Liquidity growth')index=-1;
 });
 const unit=$derived(interval===86400?'d':interval===3600?'h':interval===60?'m':'× '+(interval>=3600?interval/3600+'h':interval/60+'m'));
 const current=$derived(presets[index]);
 const entry=$derived(!current?"":current.rule(look,move));
 const families=[...new Set(presets.map(p=>p.family))];
 const guideId=$props.id();
 let tree=$state<HTMLDivElement>();
 let group=$state('');
 const matches=$derived(presets.map((p,i)=>({...p,i})).filter(p=>sample||p.name!=='Liquidity growth'));
 $effect(()=>{if(!sample&&!custom&&index<0&&error.includes('Historical liquidity'))sync()});
 function toggle(){group=current.family;expanded=!expanded}
 const exit=$derived('pnl_pct >= '+tp+' or pnl_pct <= -'+sl+(trailing?' or close <= peak_since_entry * (1 - '+trail+' / 100)':''));
 function setTime(value:number){
   seconds=value;hours=Math.floor(value/3600);minutes=Math.floor(value/60)%60;sec=value%60;
 }
 export function sync(){if(index<0)change('','','');else change(title(index),entry,exit)}
 function choose(i:number){
   if(index>=0)options[index]={seconds:Math.max(0,seconds),trailing,trail};
   const saved=options[i];
   setTime(saved?saved.seconds:0);trailing=saved?saved.trailing:false;trail=saved?saved.trail:5;
   index=i;look=presets[i].period;move=presets[i].threshold;expanded=false;
   sync()
 }
 export function compare(i:number,take:number,stop:number){
   tp=take;sl=stop;
   choose(i);
   setTime(0);trailing=false;sync();
 }
 function timeChange(){
   seconds=hours*3600+minutes*60+sec;
   if(!Number.isInteger(hours)||!Number.isInteger(minutes)||!Number.isInteger(sec)||hours<0||minutes<0||sec<0||minutes>=60||sec>=60||seconds>2592000||seconds<1)seconds=-1;
   edit()
 }
 function explain(i:number){about=i;dialog.showModal()}
</script>
<svelte:window onclick={e=>{if(!picker?.contains(e.target as Node)&&!dialog?.open)expanded=false}} onkeydown={e=>{if(e.key==='Escape'&&!dialog?.open)expanded=false}}/>
{#snippet help(id:string,label:string,text:string)}
 <button type="button" data-time-help aria-label={label} aria-describedby={guideId+id}>ⓘ<span id={guideId+id} role="tooltip">{text}</span></button>
{/snippet}
{#snippet item(i:number,head:boolean)}
 <div class="pickrow" class:selected={i===index}>
  <button type="button" data-picker={head?'':undefined} data-template={head?undefined:i} aria-expanded={head?expanded:undefined} onclick={()=>head?toggle():choose(i)}>
   <svg viewBox="0 0 45 20" aria-hidden="true"><polyline points={presets[i].curve} fill="none" stroke="currentColor" stroke-width="2"/></svg>
   <span>{#if head}<b>{presets[i].family}</b><span class="child"> · {presets[i].name}</span>{:else}{presets[i].name}{/if}</span><span class="mark">{head?'⌄':i===index?'✓':''}</span>
  </button>
  <button type="button" data-info aria-label={'About '+title(i)} onclick={()=>explain(i)}>ⓘ</button>
 </div>
{/snippet}
<details class="fold" open>
 <summary><span>01</span>Strategy<small>{custom?'Custom':current?title(index):''}</small></summary>
 <div class="builder">
 {@render controls()}
{#if !custom}
 <div class="pickwrap" bind:this={picker}>
  {#if current}{@render item(index,true)}{/if}
  {#if expanded||!current}
   <div class="choices" class:empty={!current}>

    <div class="tree" bind:this={tree}>
     {#each families as name}
      {@const children=matches.filter(p=>p.family===name)}
      {@const open=group===name}
      {#if children.length}
       <button type="button" class="family" aria-expanded={open} onclick={()=>{group=open?'':name;if(tree)tree.scrollTop=0}}>
        <span aria-hidden="true">{open?'⌄':'›'}</span><svg width="32" height="16" viewBox="0 0 45 20" aria-hidden="true"><polyline points={children[0].curve} fill="none" stroke="currentColor" stroke-width="2"/></svg>{name}<small>{children.length}</small>
       </button>
       {#if open}<div class="branch">{#each children as child}{@render item(child.i,false)}{/each}</div>{/if}
      {/if}
     {/each}
     {#if !matches.length}<p>No matching strategies</p>{/if}
    </div>
   </div>
  {/if}
 </div>
 {#if current}
 <div class="row section"><b class="buy">↗ Buy when</b></div>
 <div class="rule">
  <strong>{current.label.replace('EMA','Exponential moving average')}</strong>
  {#if current.unit}<input aria-label="Threshold" type="number" max={current.name==='Dual average'?256:['Buy the dip','Mean discount','Trend pullback','First pullback'].includes(current.name)?100:10000} min={current.name==='Dual average'?2:0.1} step={current.name==='Dual average'?1:0.1} required bind:value={move} oninput={()=>queueMicrotask(sync)}/>{current.unit}{/if}
  {#if current.unit}{current.name==='Dual average'||current.name==='Trend pullback'?' · ':' over '}{/if}<input aria-label="Lookback" type="number" min="1" max={current.name==='Dual average'?Math.floor(256/move):256} required bind:value={look} oninput={()=>queueMicrotask(sync)}/>{unit}
 </div>
 {#if error}<small class="sell">{error}</small>{:else}<code>{entry}</code>{/if}
 {/if}
{/if}
 </div>
</details>
{@render middle()}
<details class="fold">
 <summary><span>04</span>Exit rules<small>{custom?'Custom formula':current?'TP '+tp+'% · SL '+sl+'%':'Choose a template'}</small></summary>
 <div class="builder">
 {#if custom}<small>Edit Sell when in Strategy.</small>
 {:else if !current}<small>Select a template in Strategy first.</small>
 {:else}
 {#each ['Take profit','Stop loss'] as name,i}
 <div class="rule limit">
  <strong>{name}</strong>
  <input type="number" aria-label={name} min="0.1" max={i?100:10000} step="0.1" required value={i?sl:tp}
   oninput={e=>{if(i)sl=e.currentTarget.valueAsNumber;else tp=e.currentTarget.valueAsNumber;sync()}}/>%
 </div>
 {/each}
 <div class="rule">
  <strong>Trailing stop  {@render help('trail','Explain trailing stop',`The stop follows the highest price since entry. If a candle closes ${trail??'the selected percentage'}${trail==null?'':'%'} or more below that peak, the strategy sells at the next available open.`)}</strong>
  {#if trailing}
   <input type="number" aria-label="Trailing stop percent" min="0.1" max="99.9" step="0.1" required bind:value={trail} oninput={()=>queueMicrotask(sync)}/>%
  {/if}
  <button type="button" class="toggle" aria-label="Trailing stop" aria-pressed={trailing} onclick={()=>{trailing=!trailing;sync()}}>{trailing?'On':'Off'}</button>
 </div>
 {/if}
 {#if sample||(!custom&&current)}
 <div class="rule holding">
  <strong>Max hold  {@render help('hold','Explain max holding time','The timer starts when the buy fills. If the position is still open at the first candle close at or after the limit, the strategy sells at the next available open.')}</strong>
  {#if seconds!==0}
  <label><input aria-label="Holding hours" type="number" required min="0" max="720" bind:value={hours} oninput={()=>queueMicrotask(timeChange)}/>h</label>
  <label><input aria-label="Holding minutes" type="number" required min="0" max="59" bind:value={minutes} oninput={()=>queueMicrotask(timeChange)}/>m</label>
  <label><input aria-label="Holding seconds" type="number" required min="0" max="59" bind:value={sec} oninput={()=>queueMicrotask(timeChange)}/>s</label>
  {/if}
  <button type="button" class="toggle" aria-label="Max hold" aria-pressed={seconds!==0} onclick={()=>{setTime(seconds===0?interval:0);edit()}}>{seconds===0?'Off':'On'}</button>
 </div>
 {#if seconds<0}<small class="sell">Choose a duration from 1 second to 720 hours.</small>{/if}
 {#if !sample&&seconds>0}<small>Checked at candle close{seconds%interval?' · First eligible close after '+Math.ceil(seconds/interval)*interval/60+' min':''}</small>{/if}
 {/if}
 {#if !custom&&current}<details><summary>View formulas</summary><code>{entry}</code><code>{exit}{sample||seconds<=0?'':' or bars_held >= '+Math.ceil(seconds/interval)}</code></details>{/if}
 </div></details>
 <dialog class="builder-guide" bind:this={dialog} aria-labelledby={guideId}>
  <header><h3 id={guideId}>{title(about)}</h3><button type="button" aria-label="Close" onclick={()=>dialog.close()}>×</button></header>
  <div class="guide">
   <h4>Definition</h4>
   {#if presets[about]}
    {@const template=presets[about]}
    {@const formula=template.rule(template.period,template.threshold)}
    <p>{template.description}.</p>
    <div class="example"><b>Default entry</b><p>{describeFormula(compileFormula(formula,'entry'))}</p><code>{formula}</code></div>
    <h4>Exit rules</h4>
    <p>Take profit at {tp}% or stop at a {sl}% loss. {#if about===index&&trailing}Trail the peak since entry by {trail}%.{/if}
     {#if about===index&&seconds>0}Maximum hold is {hours}h {minutes}m {sec}s.{:else if about!==index&&options[about]?.seconds}Maximum hold is {options[about].seconds} seconds.{:else}No time limit.{/if}</p>
    <p>Price rules use the selected interval. Fills occur at the next available open.</p>
   {/if}
  </div>
 </dialog>
<style>
.builder,.builder-guide{--panel:var(--tx-control);--line:var(--tx-line);--accent:var(--tx-accent);--muted:var(--tx-muted);--text:var(--tx-text);--green:#63d5b3;--red:#ff818f;min-width:0;font-size:13px}.builder{display:grid;align-content:start;gap:8px}
.builder *{box-sizing:border-box}
button{color:inherit;background:none;border:0;cursor:pointer;font:inherit;padding:0}
.row,header,.rule{display:flex;align-items:center;justify-content:space-between;gap:6px}
.row{margin-top:5px}
.rule{font-size:12px;padding:8px;background:var(--panel);border-radius:8px;border:1px solid var(--line);min-height:44px}
.rule strong{margin-right:auto;font-weight:500}
input,select{min-width:0;max-width:52px;color:inherit;background:var(--tx-background);border:1px solid var(--line);border-radius:6px;font:inherit;text-align:center;padding:5px 1px;appearance:textfield}
input::-webkit-inner-spin-button{appearance:none}
select{max-width:none;appearance:auto}
small{font-size:11px;color:var(--muted)}
.buy{color:var(--green)}.sell{color:var(--red)}
.add,summary{font-size:12px;color:var(--accent);text-align:left;cursor:pointer}
code{display:block;font-size:11px;overflow-wrap:anywhere;margin-top:8px}
dialog h3{margin:0}
.pickwrap{position:relative}.pickrow{display:flex;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:9px;padding-right:4px}
.pickrow [data-picker],.pickrow [data-template]{flex:1;display:flex;align-items:center;gap:10px;padding:10px;text-align:left}
.child,.branch [data-template]{color:#b4b4c1}.selected [data-template]{color:var(--text)}.pickrow svg{width:37px;flex-shrink:0;color:var(--accent)}
.pickrow [data-info],dialog button{width:34px;height:34px;color:var(--muted);font-size:17px;border-radius:7px}
.pickrow [data-info]:hover,dialog button:hover{background:#393648;color:white}
.mark{margin-left:auto;color:var(--accent)}.choices{position:relative;width:100%;padding:5px;border:1px solid #47454e;background:#1a1a1f;border-radius:10px;box-shadow:0 12px 32px #000b;z-index:3}
.choices.empty{position:static;padding:0;background:transparent;border:0;box-shadow:none}.empty .tree{max-height:none}
.choices .pickrow{border:0;background:none}.choices .pickrow.selected{background:#312b44}.choices .pickrow:hover{background:#292931}
dialog{background:#161619;border:1px solid #404047;border-radius:15px;width:min(540px,94vw);max-height:88dvh;padding:0;color:var(--text);box-shadow:0 20px 70px #0008}
dialog::backdrop{background:#06060ad4}
dialog header{position:sticky;top:0;padding:14px 20px;background:#1c1c21;flex-wrap:nowrap}
dialog h3{letter-spacing:-.4px;font-size:19px}
.guide{padding:0 20px 20px}.guide h4{font-size:15px;margin:17px 0 6px}
.guide p{font-size:13px;line-height:1.55;color:#bcbcce}
.guide .example{background:#262334;padding:11px 13px;border-radius:8px;margin:12px 0}
.example p{color:#dfdaf5}.example b{color:var(--accent);font-size:12px}
[data-time-help]{font-size:15px;color:var(--muted);padding:0 3px;vertical-align:middle}
@media(max-width:420px){.guide{padding:0 14px 16px}dialog header{padding:10px 14px}}
.rule.limit{display:grid;grid-template-columns:minmax(0,1fr) 64px 12px;gap:8px}
.limit input[type=number]{width:100%;max-width:none;padding:5px 1px;font-weight:600}
.limit strong{font-weight:550;margin:0}
.holding label{display:flex;gap:3px;align-items:center;font-size:11px}
.holding label input{width:34px;padding:5px 0;font-size:12px}
.holding label:first-of-type input{width:42px}
@container(max-width:310px){.rule.holding{gap:3px;padding-inline:5px}.holding label input{width:27px}.holding label:first-of-type input{width:32px}.holding label{gap:1px}.holding strong{font-size:10px}.holding [data-time-help]{padding:0}}
.rule:has([data-time-help]){position:relative}
[data-time-help] [role=tooltip]{display:none;position:absolute;z-index:6;left:0;bottom:calc(100% + 2px);width:min(310px,100%);white-space:normal;
 pointer-events:none;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:6px;box-shadow:0 3px 12px #0004;
 font:400 12px/1.45 BacktestInter,Inter,sans-serif;text-align:left;padding:8px 10px}
[data-time-help]:is(:hover,:focus-visible) [role=tooltip]{display:block}
.holding{flex-wrap:wrap}
.rule input[aria-label="Trailing stop percent"]{padding-block:4px}
.toggle{color:var(--muted);background:var(--tx-background);border:1px solid var(--line);border-radius:6px;min-width:36px;padding:4px}
.toggle[aria-pressed=true]{color:var(--accent);border-color:var(--accent)}
@container(max-width:335px){.holding:has(label) strong{flex-basis:100%}}

@container(max-width:310px){.rule{font-size:11px;gap:4px}.rule input[type=number]{max-width:41px}}
.section{border-top:1px solid var(--line);padding-top:10px;margin-top:3px}
.choices input{width:100%;max-width:none;padding:9px 10px;text-align:left}
.tree{scrollbar-width:thin;margin-top:4px}
.family{display:flex;width:100%;gap:8px;align-items:center;font-weight:600;padding:5px 10px}
.family span{color:var(--accent);width:12px;font-size:16px;line-height:1}
.family small{margin-left:auto;font-weight:400}
.family:hover{background:#27272f;border-radius:6px}
.branch{margin-left:15px;border-left:1px solid #554b70;padding-left:12px}
.branch .pickrow{position:relative}
.branch .pickrow:before{content:'';position:absolute;left:-13px;width:12px;height:1px;background:#554b70}
.branch [data-template]{padding:8px;gap:7px}
.branch svg{width:26px;color:inherit}

.pickrow [data-info]{flex:none}
@media(max-height:810px){.section{padding-top:6px;margin-top:1px}}
@container(max-width:365px){.pickrow svg{width:23px}.pickrow b{font-size:12px}.rule input[type=number]{max-width:43px}}
</style>
