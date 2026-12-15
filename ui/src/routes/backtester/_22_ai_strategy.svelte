<script lang="ts">
  import {runErrors} from './_92_run_error.svelte';
  const notify=runErrors();
  import {presets} from "./_53_notes";
  import { FORM_API,readFormDocument,strategyPrompt,type FormDocument } from '../../../../src/_5_demo/_9_document';
  import { cutoff,markets,windows,historyStart,sampleAvailable } from './_40_sample/_1_provider';
  import { copyReport } from './_20_report_actions';
  let {current,apply,busy,sample,preset}: {current:()=>FormDocument;apply:(strategy:FormDocument)=>void;busy:boolean;sample:boolean;preset?:FormDocument}=$props();
  let text=$state(''), status=$state(''), error=$state(''), manual=$state('');
  const pools=markets.map(m=>m.pool.address);
  function promptFor(doc:FormDocument) {
    const prompt=strategyPrompt(doc);
    if(!sample)return 'This setup may be incomplete. Ask for missing rules or assets. Do not invent addresses. Historical liquidity is unavailable. Use formulas for custom strategies or one of these template entry formulas with its name omitted from the JSON. '+presets.filter(p=>p.name!=='Liquidity growth').map(p=>p.family+' / '+p.name+' = '+p.rule(p.period,p.threshold)).join('; ')+'. '+prompt;
    const rules=prompt.slice(prompt.indexOf('Set entry'),prompt.indexOf('Replay only'));
    return 'Edit a synthetic TxLab long-only backtest. Return one raw JSON object with the same keys. Preserve unspecified values. '
      +'Use only filters.poolAddresses (nonempty subset of '+pools.join(', ')+') and filters.includeDead (TIDE inactive). No replay, verify must be false. '
      +'Match both start/end pairs (midnight Unix seconds UTC, end exclusive, latest '+cutoff+') and both includeDead settings. '
      +'Allowed intervals in seconds and earliest starts: '+windows.map(w=>w.interval+' from '+historyStart).join(', ')+' (up to 2400 candles per token)'+'. '
      +'Omit maxHoldSeconds unless a time exit is requested. If set, use 1 to 2592000 whole seconds from entry fill. Price signals at candle close fill on a later observed open. Costs in basis points per side. '+rules+'\n\nCurrent strategy\n'+JSON.stringify(doc,null,2);
  }
  let copied=$state(false);
  let reset:ReturnType<typeof setTimeout>;
  $effect(()=>()=>clearTimeout(reset));
  export async function copy() {
    status='';error='';manual='';
    let prompt:string;
    try { prompt=promptFor(current()); }
    catch (issue) { status=issue instanceof Error?issue.message:'Enter your strategy first.';return false; }
    try { await copyReport(prompt);
      clearTimeout(reset);
      copied=true;
      reset=setTimeout(()=>copied=false,1500);
      return true; }
    catch (issue) { console.warn('Backtester clipboard unavailable',issue);manual=prompt;return false; }
  }
  function load() {
    error='';status='';
    try { text=JSON.stringify(current(),null,2); }
    catch(issue){showError(issue instanceof Error?issue.message:'Check your settings.')}
  }
  function parseSample(doc:FormDocument & {maxHoldSeconds?:number}) {
    const addresses=doc?.filters?.poolAddresses;
    if(doc?.verify!==false||!Array.isArray(addresses)||!addresses.length||new Set(addresses).size!==addresses.length||
      addresses.some(a=>!pools.includes(a))||Object.keys(doc.filters).some(k=>!['includeDead','poolAddresses'].includes(k)))
      throw new Error('Choose unique sample pools only and set verify to false.');
    if(doc.maxHoldSeconds!==undefined&&(typeof doc.maxHoldSeconds!=='number'||!Number.isSafeInteger(doc.maxHoldSeconds)||doc.maxHoldSeconds<1||doc.maxHoldSeconds>2592000))throw new Error('Max hold must be 1 to 2592000 seconds.');
    const {maxHoldSeconds,...base}=doc;
    readFormDocument({...base,filters:{includeDead:doc.filters.includeDead}},cutoff);
    if(!windows.some(w=>w.interval===doc.strategy.interval))throw new Error('Choose an available sample interval for these dates.');
    if(!sampleAvailable(doc.start,doc.end,addresses))
      throw new Error('No sample candles for this selection.');
    return doc;
  }
  function showError(message:string){if(!notify('AI strategy settings',message))error=message}
  function paste() {
    status='';error='';manual='';
    try {
      if (new TextEncoder().encode(text).length>16384) throw new Error('Use a strategy under 16 KB.');
      const doc=JSON.parse(text);
      if(doc?.verify===true)throw new Error('Set verify to false. Select fills in Replay after running the backtest.');
      apply(sample?parseSample(doc):readFormDocument(doc,Math.floor(Date.now()/1000)));
    } catch (issue) {
      showError(issue instanceof SyntaxError?'Paste one valid JSON strategy object.':issue instanceof Error?issue.message:'Could not read the strategy.');
    }
  }
</script>
<div class="ai">
  <strong>Full backtest</strong>
  <p>Copy your settings and formula rules into an AI chat. Paste the JSON reply here to replace all inputs.</p>
  <div><button type="button" disabled={busy} onclick={copy} class="copy" aria-live="polite">{copied?'Copied':'Copy for AI'}</button>
    <button type="button" disabled={busy} onclick={load}>Use current JSON</button></div>
  {#if status}<p role="status">{status}</p>{/if}
  {#if manual}<label>Prompt to copy<textarea rows="6" readonly value={manual} onfocus={event=>event.currentTarget.select()}></textarea></label>{/if}
  <textarea aria-label="Backtest JSON" placeholder="Paste JSON from AI" rows="12" bind:value={text} spellcheck="false"></textarea>
  {#if error}<p role="alert">{error}</p>{/if}
  <button class="action" type="button" disabled={busy||!text.trim()} onclick={paste}>{sample?'Apply & run sample':'Apply settings'}</button>
  {#if !sample}<div class="api">Planned API <code>POST {FORM_API}</code></div>{/if}
</div>
{#if preset&&!sample}<div id="bt-ai-payload" popover><button type="button" popovertarget="bt-ai-payload" popovertargetaction="hide">Close</button>
  <pre>{JSON.stringify(preset,null,2)}</pre></div>{/if}
<style>
  .ai{display:grid;align-content:start;gap:10px;font-size:13px;overflow:auto;min-width:0}
  .ai>div{display:flex;flex-wrap:wrap;gap:6px}
  p{margin:0;color:var(--tx-muted);line-height:1.5}p[role=alert]{color:#ff8795}
  button,textarea,[popover]{padding:8px;border-radius:6px;border:1px solid var(--tx-line);color:var(--tx-text);background:var(--tx-control)}
  button{font:inherit;cursor:pointer;font-size:12px}
  .copy{width:7.5em}
  .action{background:var(--tx-accent);color:var(--tx-background);font-weight:650}
  button:disabled{opacity:.55}
  textarea{box-sizing:border-box;width:100%;min-width:0;font:12px/1.5 monospace;resize:vertical}
  [popover]{max-width:min(460px,90vw);max-height:76vh}pre,.api{white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px}
  .api{align-items:center;color:var(--tx-muted)}
  code{user-select:all;color:var(--tx-text)}
</style>
