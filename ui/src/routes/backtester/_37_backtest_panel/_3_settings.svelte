<script lang="ts">
 import {remember} from "../_58_session.svelte";
 import type { StrategySpec } from "../../../../../src/_1_contract";
 import { untrack } from "svelte";
 let {sample,example,sizeMode=$bindable(),busy,edit}:{sample:boolean;example:StrategySpec;sizeMode:string;busy:boolean;edit:()=>void}=$props();
 const initial=untrack(()=>example);
 let cash=$state(initial.initialCashUsd),amount=$state(initial.sizeUsd),percent=$state(initial.sizePct===undefined?100*initial.sizeUsd/initial.initialCashUsd:initial.sizePct);
 let auto=$state(initial.autoSlippage===true);
 let fee=$state(initial.feeBps/100),slip=$state(initial.slippageBps/100);
 let liquidity=$state(initial.universe.minLiquidityUsd),volume=$state(initial.universe.minVolumeUsd);
  remember('settings',()=>({cash,amount,percent,fee,slip,auto,liquidity,volume}),data=>{({cash,amount,percent,fee,slip,auto,liquidity,volume}=data)});
 const usd=$derived(sizeMode==='pct'?cash*percent/100:amount);
 function change(){queueMicrotask(edit)}
 function toggle(){
  if(sizeMode==='usd'){percent=Math.min(100,Math.round(10000*amount/cash)/100);sizeMode='pct'}
  else{amount=Math.round(usd*100)/100;sizeMode='usd'}
  change()
 }
</script>
{#snippet balance()}
 <div class="field"><input aria-label="Starting balance" max="1000000000" min="0.01" step="any" type="number" required name="initialCashUsd" bind:value={cash}/><span>$</span></div>
{/snippet}
{#snippet position()}
 <div class="field units">
 {#if sizeMode==='pct'}
 <input type="number" aria-label="Position size" name="sizePct" bind:value={percent} min="0.01" max="100" step="any" required/>
 <input type="hidden" name="sizeUsd" value={usd}/>
 {:else}
 <input aria-label="Position size" name="sizeUsd" type="number" bind:value={amount} min="0.01" max={cash>0?Math.min(cash,1000000000):1000000000} step="any" required/>
 {/if}
 <button type="button" title="Percent of equity" aria-pressed={sizeMode==='pct'} onclick={()=>{if(sizeMode!=='pct')toggle()}}>%</button>
 <button type="button" title="Fixed USD amount" aria-pressed={sizeMode==='usd'} onclick={()=>{if(sizeMode!=='usd')toggle()}}>$</button></div>
{/snippet}
{#snippet cost(label:string,value:string)}
 <div class="control">{label}<div class="field">
 {#if value==='fee'}<input aria-label="Fee" type="number" min="0" max="99.99" step="0.01" required bind:value={fee}/>
 {:else}<input aria-label="Slippage" type="number" min="0" max="99.99" step="0.01" required bind:value={slip}/>{/if}
 <span>%</span></div></div>
{/snippet}
<details class="fold"><summary><span>05</span>Capital<small>${cash?.toLocaleString('en-US')} · {sizeMode==='pct'?percent+'%':'$'+amount}</small></summary>
<fieldset disabled={busy} oninput={change}>
 <input type="hidden" name="sizeMode" value={sizeMode}/>
 <input type="hidden" name="feeBps" value={Math.round(100*fee)}/>
 <input type="hidden" name="slippageBps" value={auto&&!Number.isFinite(slip)?initial.slippageBps:Math.round(100*slip)}/>
 {#if auto}<input type="hidden" name="autoSlippage" value="true"/>{/if}
  <div class="control">Starting balance{@render balance()}</div>
  <div class="control">Position size{@render position()}</div>
</fieldset></details>
<details class="fold"><summary><span>06</span>Execution<small>{fee}% fee · {auto?'Auto slippage':slip+'% slip'}</small></summary>
<fieldset disabled={busy} oninput={change}>
  {#if sample||liquidity}<label class="control">Min. liquidity at entry<span class="field"><input name="minLiquidityUsd" type="number" min="0" max="1000000000000" step="any" placeholder="Any" bind:value={liquidity}/><span>$</span></span></label>{/if}
  <label class="control">Min. candle volume<span class="field"><input name="minVolumeUsd" type="number" min="0" max="1000000000000" step="any" placeholder="Any" bind:value={volume}/><span>$</span></span></label>
  {@render cost('Fee per side','fee')}
  <div class="control">
    <span>Slippage <button type="button" class="help" aria-label="How Auto slippage works">ⓘ</button>
    <span role="tooltip">Auto estimates each buy and sell using order size, the last completed candle’s USD volume and up to six candles of volatility. Larger orders and lower volume increase the estimate. Fees are separate.</span></span>
    <div class="field units modes">
      <button type="button" aria-pressed={!!auto} onclick={()=>{auto=true;change()}}>Auto</button>
      <button type="button" aria-pressed={!auto} onclick={()=>{auto=false;change()}}>Fixed</button>
    </div>
  </div>
  {#if auto}<small>Experimental · Estimated separately for each fill</small>
  {:else}{@render cost('Fixed per side','slip')}{/if}
</fieldset></details>
<style>
 fieldset{margin:0;padding:10px 0 4px;min-width:0;flex:none;border:0;display:grid;gap:4px;font-size:12px;color:#b1b1bd}
 .control{gap:6px;min-width:0}
 .field{min-width:0;display:flex;align-items:center;gap:6px;box-sizing:border-box;border:1px solid #39393f;background:#1e1e23;border-radius:8px;height:40px;padding:0 10px}
 .field>span{flex:0 0 14px;text-align:center}
 .field:focus-within{border-color:#b6a2ff}
 input{appearance:textfield;min-width:0;width:100%;padding:0;border:0;background:transparent;color:#eeeef3;font:550 14px Inter,sans-serif;outline:0}
 input::-webkit-inner-spin-button{appearance:none}
 button{background:none;border:0;color:inherit;cursor:pointer;font:inherit;padding:0}
 button:hover{color:white}
 .control{display:flex;align-items:center;justify-content:space-between;font-size:13px;font-weight:450;color:#d4d4de}
 .field{width:44%;height:31px;border-radius:6px;padding:0 9px;background:#1e1e23;border-color:#32323a}
 input{text-align:right;font-size:13px}
 .units{padding:2px;gap:0}
 .modes button{flex:1}
 .control{position:relative}
 .help{color:var(--tx-muted);padding:3px}
 [role=tooltip]{display:none;position:absolute;bottom:100%;left:0;max-width:275px;z-index:3;font-size:12px;line-height:1.45;padding:10px 12px;border-radius:6px;color:var(--tx-text);background:var(--tx-control);border:1px solid var(--tx-line);box-shadow:0 6px 24px #0006}
 .help:is(:hover,:focus)+[role=tooltip]{display:block}
 fieldset small{font-size:11px;color:var(--tx-muted);text-align:right}
 .units input{flex:1;padding-right:6px}
 .units button{font-size:12px;padding:4px 8px;min-width:32px;border-radius:4px;color:var(--tx-muted)}
 .units button[aria-pressed=true]{color:#eeeef3;background:#3d3d43}
 @media(max-height:760px){fieldset{gap:3px;padding-top:6px}.field{height:27px}}
</style>
