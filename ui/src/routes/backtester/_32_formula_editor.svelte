<script lang="ts">
  import { DATA,POSITION,OPERATIONS,MAX_FORMULA_SIZE } from '../../../../src/_3_engine/_2_formula';
  let {id,label,error,reading,value=$bindable(),sell=false,onEdit}:{id:string;label:string;error:string;reading:string;value:string;
    sell?:boolean;onEdit:()=>void}=$props();
  let node:HTMLTextAreaElement,menu:HTMLDivElement,search:HTMLInputElement;
  let query=$state(''),message=$state('');
  const groups=$derived([
    {label:'Market',items:DATA},{label:'Position',items:sell?POSITION:[]},
    {label:'Logic',items:['and','or','not']},{label:'Functions',items:OPERATIONS}
  ].map(g=>({...g,items:g.items.filter(name=>name.includes(query.toLowerCase().trim()))})).filter(g=>g.items.length));
  function show(button:HTMLButtonElement){
    query='';message='';
    menu.showPopover();
    const r=button.getBoundingClientRect();
    menu.style.left=Math.max(6,r.right-menu.offsetWidth)+'px';
    menu.style.top=(innerHeight-r.bottom>menu.offsetHeight+6?r.bottom+4:Math.max(4,r.top-menu.offsetHeight-4))+'px';
    search.focus({preventScroll:true});
  }
  let prefix=$state(''),cursor=$state(0);
  const suggestions=$derived(prefix?[...DATA,...(sell?POSITION:[]),...OPERATIONS,'and','or','not'].filter(n=>n.startsWith(prefix)&&n!==prefix):[]);
  function suggest(){
    prefix=node.value.slice(0,node.selectionStart).match(/[a-z_]+$/i)?.[0].toLowerCase()??'';
    cursor=0;onEdit()
  }
  function complete(name:string){
    node.setSelectionRange(node.selectionStart-prefix.length,node.selectionStart);
    prefix='';insert(name,OPERATIONS.some(x=>x===name)?'Functions':'')
  }
  function keys(e:KeyboardEvent){
    if(!suggestions.length||e.isComposing)return;
    if(e.key==='Enter'){e.preventDefault();complete(suggestions[cursor])}
    else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();cursor=(cursor+(e.key==='ArrowDown'?1:-1)+suggestions.length)%suggestions.length
    }else if(e.key==='Escape'){e.preventDefault();prefix=''}
    else if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key))prefix=''
  }
  function insert(name:string,group:string){
    const from=node.selectionStart,to=node.selectionEnd;
    const args=name.startsWith('crosses_')?'close, mean(close, 20)':name==='rank'||name==='abs'?'close':'close, 10';
    const prefix=from>0&&!/[\s(]/.test(value[from-1])?' ':'';
    const suffix=to<value.length?!/[\s),]/.test(value[to]):group==='Logic';
    const token=group==='Functions'?name+'('+args+')':name;
    const text=prefix+token+(suffix?' ':'');
    if(value.length+text.length-to+from>MAX_FORMULA_SIZE){message='Formula too long. Select text to replace.';return}
    node.setRangeText(text,from,to,'end');
    value=node.value;if(menu.matches(":popover-open"))menu.hidePopover();node.focus({preventScroll:true});
    if(group==='Functions')node.setSelectionRange(from+prefix.length+name.length+1,from+prefix.length+token.length-1);
    onEdit();
  }
  let left=$state(0),top=$state(0);
  const lines=$derived(value.split('\n').map(line=>line.split(/([A-Za-z_][A-Za-z_0-9]*|\d+(?:\.\d+)?|<=|>=|==|[<>+*/(),-])/g)));
  const lexeme=(token:string)=>OPERATIONS.some(name=>name===token)?'fn':DATA.some(name=>name===token) || POSITION.some(name=>name===token)?'field'
    : /^(and|or|not|[<>+*/(),-]|>=|<=|==)$/.test(token)?'operator':/^\d/.test(token)?'number':'';
  const align=(event:Event)=>{const area=event.currentTarget as HTMLTextAreaElement;top=area.scrollTop;left=area.scrollLeft;};
</script>
<div class="formula">
  <div class="top">
    <label for={id} class:sell>{label}</label>
    <button class="insert" type="button" aria-label={'Insert into '+(sell?'Sell':'Buy')+' formula'} onclick={e=>show(e.currentTarget)}>＋ Insert</button>
  </div>
  <div popover bind:this={menu} class="menu">
    <input type="search" bind:this={search} bind:value={query} placeholder="Search fields and functions" aria-label="Search fields and functions"/>
    <div class="results">
     {#each groups as group}
      <strong>{group.label}</strong>
      <div class="items">{#each group.items as name}
        <button type="button" onclick={()=>insert(name,group.label)}>{name}{group.label==='Functions'?'()':''}</button>
      {/each}</div>
     {:else}<p>No matches</p>{/each}
    </div>
    {#if message}<p class="error">{message}</p>{/if}
  </div>
  <div class="code" class:invalid={Boolean(error)}>
    <div class="gutter" aria-hidden="true"><div style:transform={'translateY(-'+top+'px)'}>
      {#each lines as _,i}<span data-formula-line>{i+1}</span>{/each}
    </div></div>
    <div class="source">
      <pre aria-hidden="true" style:transform={'translate('+(-left)+'px,'+(-top)+'px)'}>{#each lines as parts,i}{#if i>0}{'\n'}{/if}{#each parts as part}<span class={lexeme(part)}>{part}</span>{/each}{/each}</pre>
      <textarea {id} bind:this={node} bind:value maxlength={MAX_FORMULA_SIZE} aria-invalid={Boolean(error)}
        aria-describedby={id+'-hint'} wrap="off" spellcheck="false" autocapitalize="off" autocomplete="off"
        onscroll={align} oninput={suggest} onkeydown={keys} onblur={()=>prefix=''} onpointerdown={()=>prefix=''}></textarea>
    </div>
  </div>
  {#if suggestions.length}<div class="items">{#each suggestions as name,i}<button type="button" aria-pressed={cursor===i} onmousedown={e=>e.preventDefault()} onclick={()=>complete(name)}>{name}</button>{/each}</div>{/if}
  {#if error}<p id={id+'-hint'} class="error" role="status">{error}</p>
  {:else}<p id={id+'-hint'} class="reading" title={reading}>{reading}</p>{/if}
</div>

<style>
 .items button[aria-pressed=true]{color:var(--tx-background);background:var(--tx-accent)}
  .formula { display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto clamp(64px,9vh,100px) auto;gap:6px;min-width:0; }
  label { font-size:13px;font-weight:650;color:#63d5b3 } label.sell{color:#ff818f}
  .top{display:flex;align-items:center;justify-content:space-between}
  button{font:inherit;font-size:12px;border:0;background:none;color:var(--tx-accent);padding:3px;cursor:pointer}
  .menu{position:fixed;inset:auto;margin:0;width:min(310px,95vw);padding:10px;border:1px solid #44444f;border-radius:10px;background:var(--tx-control);color:var(--tx-text);box-shadow:0 10px 24px #0007;box-sizing:border-box}
  .menu input{width:100%;padding:8px;font:inherit;font-size:12px;color:inherit;background:var(--tx-background);border:1px solid var(--tx-line);border-radius:6px}
  .results{max-height:min(260px,40dvh);overflow:auto;scrollbar-width:thin}
  strong{display:block;color:var(--tx-muted);margin:10px 0 5px;font-size:11px}
  .items{display:flex;gap:4px;flex-wrap:wrap}
  .items button{background:var(--tx-background);color:var(--tx-text);border-radius:5px;padding:5px 7px}
  button:hover{color:var(--tx-accent);background:#343242;border-radius:5px}
  .code { display:grid;grid-template-columns:30px minmax(0,1fr);min-width:0;min-height:0;overflow:hidden;
    border:1px solid var(--tx-line);border-radius:5px;background:var(--tx-control);font:12px/20px ui-monospace,Menlo,Consolas,monospace; }
  .code:focus-within { border-color:var(--tx-accent); }
  .code.invalid { border-color:#e27987; }
  .gutter,.source { position:relative;overflow:hidden; }
  .gutter { border-right:1px solid var(--tx-line);padding:6px 5px;text-align:right;color:var(--tx-muted); }
  .gutter span { display:block;height:20px; }
  pre,textarea { box-sizing:border-box;position:absolute;inset:0;display:block;margin:0;padding:6px 8px;
    white-space:pre;font:inherit;letter-spacing:inherit;tab-size:2; }
  pre { color:var(--tx-text);pointer-events:none; }
  textarea { width:100%;height:100%;resize:none;outline:0;border:0;background:transparent;color:transparent;caret-color:var(--tx-text); }
  textarea::selection { background:rgba(143,125,236,.36); }
  .fn { color:var(--tx-accent); }.field { color:var(--tx-text); }.operator { color:var(--tx-muted); }.number { color:var(--tx-text);font-weight:550; }
  p { font-size:12px;line-height:1.45;overflow-wrap:anywhere;margin:0; }
  .error { color:#ff919b; }
  .reading { color:var(--tx-muted);white-space:normal; }
  @media(forced-colors:active) { pre { display:none; } textarea { color:CanvasText; } }
</style>
