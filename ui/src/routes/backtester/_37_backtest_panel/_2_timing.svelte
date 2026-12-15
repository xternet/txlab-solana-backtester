<script lang="ts">
 import {remember} from "../_58_session.svelte";
  import type { Interval } from '$lib/_1_strategy';
  import {dateInput} from '$lib/_1_strategy/_1_request';
  import {formIntervals} from '../../../../../src/_5_demo/_6_form';
  import {historyStart} from '../_40_sample/_1_provider';
  let {example,busy,start=$bindable(),finish=$bindable(),hold=$bindable(),interval=$bindable(),menu,review,latest,end,sample}:{
    busy:boolean;start:string;finish:string;hold:number;interval:Interval;
    example:{maxPositions?:number};menu:readonly Interval[];review:()=>void;latest:number;end:string;sample:boolean
  }=$props();
  const day=86400000;
  import {untrack} from 'svelte';
  const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const last=$derived(Date.parse(finish)+day);
  const total=$derived((last-Date.parse(start))/day);
  const days=$derived(total-hold);
  const valid=$derived(Number.isInteger(days)&&days>0&&last<=latest*1000);
  const span=$derived(sample?(latest-historyStart)/86400:Math.max(365,valid?total:0));
  type Mode='Off'|'Manual'|'Percentage';
  let mode=$state<Mode>(untrack(()=>hold?'Percentage':'Off'));
  let manual=$state(untrack(()=>hold||7)),pct=$state(20),all=$state(false);
  remember('timing',()=>({mode,manual,pct,all}),data=>{({mode,manual,pct,all}=data)});
  const count=(n:number)=>n+(n===1?' day':' days');
  function refresh(auto=true){
    if(total>=1){
      const exclude=mode==='Off'?0:mode==='Manual'?manual:Math.ceil(total*pct/100);
      hold=Math.min(total-1,exclude);
      if(auto){
        const choices=sample?menu:formIntervals(Date.parse(start)/1000,(last-hold*day)/1000,latest);
        if(choices.length)interval=Math.min(...choices) as Interval;
      }
    }
    review();
  }
  function pick(n:number,isAll:boolean){
    all=isAll;start=dateInput(last/1000-n*86400);refresh();
  }
  export function extend(until:number){
    finish=dateInput(until-86400);hold=0;mode='Off';all=false;
  }
  export function shortcut(n:number,value:Interval){
    if(!sample){
      interval=value;start=dateInput(Date.parse(end)/1000-n*86400);
      mode=hold?'Manual':'Off';manual=hold;all=value===86400;
      return;
    }
    finish=dateInput(latest-86400);interval=value;mode='Off';all=n===span;start=dateInput(latest-n*86400);refresh(false);
  }
  function right(n:number){
    if(n>0)manual=n;
    mode=n?'Manual':'Off';refresh();
  }
  let drag:'left'|'right'|undefined;
  function move(e:PointerEvent & {currentTarget:HTMLDivElement}){
    if(!drag)return;
    const r=e.currentTarget.getBoundingClientRect();
    const n=Math.max(0,Math.min(span,Math.round((r.right-e.clientX)/r.width*span)));
    if(drag==='left')pick(Math.max(mode==='Manual'?hold+1:1,n),false);
    else right(Math.min(total-1,n));
  }
  function begin(e:PointerEvent & {currentTarget:HTMLDivElement}){
    if(busy||!valid||e.button!==0)return;
    const r=e.currentTarget.getBoundingClientRect();
    drag=(r.right-e.clientX)/r.width*span>(total+hold)/2?'left':'right';
    e.currentTarget.setPointerCapture(e.pointerId);move(e);
  }
</script>
<div>
 <fieldset class="rows" disabled={busy}>
  <div class="row"><strong>Period · <span class="duration">{valid?count(total):'—'}</span></strong>
   <div class="quick">
    {#each [7,30,90,365,span] as n,i}
     <button type="button" aria-pressed={total===n&&(i===4?all:!all)} onclick={()=>pick(n,i===4)}>{['1W','30D','90D','1Y','ALL'][i]}</button>
    {/each}
   </div>
  </div>
  <div role="group" aria-label="Period" class="timeline" class:tight={days/span<.05} class:split={hold>0}
    style:--left={(valid?100*(1-total/span):0)+'%'} style:--right={(valid?100*(1-hold/span):100)+'%'}
    onpointerdown={begin} onpointermove={move} onlostpointercapture={()=>drag=undefined}>
    <input type="range" aria-label="Backtest start" min="0" max={span-(mode==='Manual'?hold:0)-1} value={span-total}
      aria-valuetext={start} oninput={e=>pick(span-e.currentTarget.valueAsNumber,false)}/><i></i>
    <input type="range" aria-label="Backtest end" min={span-total+1} max={span} value={span-hold}
      aria-valuetext={valid?date.format(last-(hold+1)*day):'—'} oninput={e=>right(span-e.currentTarget.valueAsNumber)}/><i></i>
  </div>
   <div class="fields compact">
    <label>Start date<input type="date" name="start" min={sample?dateInput(historyStart):undefined} max={dateInput(last/1000-86400)}
     required value={start} onchange={e=>{start=e.currentTarget.value;all=false;refresh()}}/></label>
    <label>End date<input type="date" min={start} max={finish} required value={valid?dateInput(last/1000-(hold+1)*86400):''}
     onchange={e=>{if(e.currentTarget.validity.valid)right((last-e.currentTarget.valueAsNumber)/day-1);else e.currentTarget.value=valid?dateInput(last/1000-(hold+1)*86400):''}}/></label>
    <div class="oosline">Out of sample
     <div class="reserve">
      <input type="number" aria-label="Out of sample" min="0" max={mode==='Percentage'?99:total-1} required value={mode==='Percentage'?pct:hold}
       onchange={e=>{const el=e.currentTarget;if(!el.reportValidity())return;
         if(mode==='Percentage'){pct=el.valueAsNumber;refresh()}else right(el.valueAsNumber)}}/>
      <button type="button" aria-pressed={mode==='Percentage'} onclick={()=>{mode='Percentage';refresh()}}>%</button>
      <button type="button" aria-pressed={mode!=='Percentage'} onclick={()=>right(hold)}>Days</button>
     </div>
    </div>
   </div>
   <input type="hidden" name="maxPositions" value={example.maxPositions}/>
  <input type="hidden" name="end" value={end}/><input type="hidden" name="interval" value={interval}/>
 </fieldset>
</div>
<style>
 fieldset{margin:0;padding:10px 0;border:none;min-width:0;font-size:12px}
 .row,.quick{display:flex;align-items:center;justify-content:space-between}
 .row{gap:4px;flex-wrap:wrap}
 strong{font-size:14px;letter-spacing:-.3px}
 .duration{color:var(--tx-accent)}
 button,input{font:inherit;box-sizing:border-box;cursor:pointer;min-width:0}
 button{background:none;color:inherit;border:0;border-radius:6px}
 button:hover{background:var(--tx-control);color:var(--tx-text)}
 .quick button{padding:6px 4px;color:var(--tx-muted);font-size:11px}
 button[aria-pressed=true]{color:var(--tx-accent);background:color-mix(in srgb,var(--tx-accent) 15%,transparent)}
 .timeline{position:relative;margin:12px 0 8px;height:28px;touch-action:none;cursor:pointer}
 .timeline:before{content:'';position:absolute;inset:11px 0;border-radius:5px;background:linear-gradient(to right,var(--tx-line) var(--left),var(--tx-accent) var(--left) var(--right),#b9b9c3 var(--right))}
 .timeline input{position:absolute;inset:0;width:100%;margin:0;pointer-events:none;opacity:0}
 i{position:absolute;top:50%;width:12px;height:12px;border:2px solid var(--tx-background);transform:translate(-50%,-50%);border-radius:50%;background:var(--tx-accent);box-shadow:0 0 0 3px #ab93ff20}
 i:first-of-type{left:var(--left)}i:last-of-type{left:var(--right)}
 .split i:last-of-type{background:#b9b9c3;box-shadow:0 0 0 3px #b9b9c320}
 input:focus-visible+i{outline:2px solid var(--tx-text);outline-offset:3px;z-index:1}
 .tight i:first-of-type{margin-left:-5px}.tight i:last-of-type{margin-left:5px}
 .fields input{margin-top:7px;background:var(--tx-control);color:var(--tx-text);border:1px solid var(--tx-line);border-radius:7px;width:100%;padding:0 6px;height:38px}
 fieldset.rows{padding:4px 0 0}
 .rows .timeline{margin:2px 11px 6px}
 .compact{padding-bottom:10px;display:grid;grid-template-columns:1fr;gap:4px}
 .compact>label,.oosline{display:flex;align-items:center;justify-content:space-between;font-size:13px;color:#d4d4de;font-weight:450}
 .compact>label input{margin:0;width:44%;height:31px;border-radius:6px;background:#1e1e23;border-color:#32323a;text-align:right;font-size:13px;padding:0 8px}
 .reserve{box-sizing:border-box;display:flex;width:44%;align-items:center;background:#1e1e23;border:1px solid #32323a;border-radius:6px;padding:2px;height:31px}
 .compact .reserve input{min-width:0;flex:1;background:none;margin:0;height:25px;border:0;text-align:right;font-size:13px;appearance:textfield}
 .reserve input::-webkit-inner-spin-button{appearance:none}
 .reserve button{font-size:12px;padding:4px 8px;color:var(--tx-muted);border-radius:4px}
 .reserve button[aria-pressed=true]{color:#eeeef3;background:#3d3d43}
 @container(max-width:365px){.compact>label input{font-size:12px;padding:0 4px}}
</style>
