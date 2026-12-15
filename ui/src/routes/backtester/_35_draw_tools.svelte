<script lang="ts">
  import { onMount } from 'svelte';
  import { defaults,descriptions,legacyDefaults,toolGroups,toolIcon } from './_36_drawing_catalog';
  import type { DrawingKind, DrawingManager } from 'lightweight-charts-drawing';
  let {manager,peer}:{manager?:DrawingManager;peer?:DrawingManager}=$props();
  let active=$state<DrawingKind|null>(null);
  let hidden=$state(false);
  let selected=$state<DrawingManager>();
  const managers=$derived([manager,peer].filter((m):m is DrawingManager=>!!m));
  let pins=$state<DrawingKind[]>([...defaults]);
  let slots=$state(5);
  let rail: HTMLDivElement;
  let dragging: DrawingKind | undefined;
  let configuring=$state(false);
  const visible=$derived(pins.slice(0,slots));
  const storageKey='txlab-backtester-drawing-toolbar-v1';
  onMount(()=>{
    try {
      const raw=localStorage.getItem(storageKey);
      if(raw){
        const saved:unknown=JSON.parse(raw);
        if(Array.isArray(saved)){
          const savedPins=[...new Set(saved.filter((id):id is DrawingKind=>descriptions.has(id)))];
          const isLegacyDefault=savedPins.length===legacyDefaults.length &&
            savedPins.every((id,index)=>id===legacyDefaults[index]);
          if(!isLegacyDefault)pins=savedPins;
        }
      }
    } catch (error) { console.warn('Could not read the drawing toolbar preference.',error); }
    const resize=new ResizeObserver(([entry])=>{slots=Math.floor(entry.contentRect.height/33);});
    resize.observe(rail);
    return ()=>resize.disconnect();
  });
  function save(next:DrawingKind[]){
    pins=next;
    try { localStorage.setItem(storageKey,JSON.stringify(next)); }
    catch (error) { console.warn('Could not save the drawing toolbar preference.',error); }
  }
  function move(kind:DrawingKind,to:number){
    const from=pins.indexOf(kind);
    if(from<0 || to<0 || to>=pins.length || from===to)return;
    const reordered=[...pins];
    reordered.splice(from,1);
    reordered.splice(to,0,kind);
    save(reordered);
  }
  function drop(event:DragEvent,to:number){
    event.preventDefault();
    if(dragging)move(dragging,to);
    dragging=undefined;
  }
  const menuId=$props.id();
  let menu:HTMLDivElement;
  function placeMenu(event:MouseEvent){
    configuring=false;
    const button=event.currentTarget as HTMLButtonElement;
    const rect=button.getBoundingClientRect();
    menu.style.left=Math.max(8,Math.min(rect.right+6,innerWidth-246))+'px';
    menu.style.top=Math.max(8,Math.min(rect.top,innerHeight-398))+'px';
  }
  function setTool(kind:DrawingKind|null){
    for(const m of managers)if(m.tool()!==kind)m.setTool(kind);
  }
  function arm(kind:DrawingKind){
    setTool(kind);
    menu.hidePopover();
  }
  $effect(()=>{
    const cleanups=managers.flatMap(m=>[
      m.on('tool',()=>{active=m.tool();setTool(active);}),
      m.on('visibility',()=>{hidden=!m.drawingsVisible();}),
      m.on('selection',()=>{selected=managers.find(item=>item.selection().length);})
    ]);
    return ()=>{for(const cleanup of cleanups)cleanup();};
  });
</script>

<div class="draw-tools" role="group" aria-label="Chart drawing tools">
 <div class="rail-inner">
  <button type="button" aria-label="Cursor" title="Cursor" aria-pressed={active===null} disabled={!manager}
    onclick={()=>setTool(null)}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v6m0 6v6M3 12h6m6 0h6"/></svg>
  </button>
  <div class="rail-pins" bind:this={rail}>
    {#each visible as kind (kind)}
      <button type="button" aria-label={descriptions.get(kind)} title={descriptions.get(kind)}
        aria-pressed={active===kind} disabled={!manager} onclick={()=>setTool(kind)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={toolIcon.get(kind)}/></svg>
      </button>
    {/each}
  </div>
  <button type="button" aria-label="More drawing tools" title="More drawing tools"
    aria-pressed={active!==null&&!visible.includes(active)}
    popovertarget={menuId} onclick={placeMenu}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>
  </button>
  <button type="button" aria-label={hidden?'Show drawings':'Hide drawings'} title={hidden?'Show drawings':'Hide drawings'}
    aria-pressed={hidden} disabled={!manager} onclick={()=>{const visible=hidden;for(const m of managers)m.setDrawingsVisible(visible);}}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2"/>{#if hidden}<path d="M3 3l18 18"/>{/if}</svg>
  </button>
  <button type="button" aria-label="Delete drawing" title="Delete selected drawing" disabled={!selected}
    onclick={()=>{const m=selected;if(m)for(const id of m.selection())if(!m.get(id)?.locked)m.remove(id);}}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M9 6V3h6v3m3 0-1 14H7L6 6m4 4v6m4-6v6"/></svg>
  </button>
 </div>
</div>

<div class="draw-menu" id={menuId} popover bind:this={menu} role="group" aria-label="More drawing tools">
  {#if configuring}
    <div role="group" aria-label="Toolbar layout">
      <div class="menu-top">
        <button type="button" onclick={()=>configuring=false}>Back</button>
        <button type="button" onclick={()=>save([...defaults])}>Reset to default</button>
      </div>
      <p>Drag or use arrows to reorder. Tools that don’t fit stay in More.</p>
      <ol aria-label="Pinned tools">
        {#each pins as kind,i (kind)}
          {@const label=descriptions.get(kind)}
          <li data-pinned={label} draggable="true"
            ondragstart={(event)=>{dragging=kind;event.dataTransfer?.setData('text/plain',kind);}}
            ondragend={()=>dragging=undefined} ondragover={(event)=>event.preventDefault()}
            ondrop={(event)=>drop(event,i)}>
            <span class="grab" aria-hidden="true">⠿</span><span>{label}</span>
            <button type="button" aria-label={'Move '+label+' up'} disabled={i===0} onclick={()=>move(kind,i-1)}>↑</button>
            <button type="button" aria-label={'Move '+label+' down'} disabled={i===pins.length-1} onclick={()=>move(kind,i+1)}>↓</button>
            <button type="button" aria-label={'Remove '+label} onclick={()=>save(pins.filter(id=>id!==kind))}>×</button>
          </li>
        {/each}
      </ol>
      <p>Available tools</p>
      {#each toolGroups.flatMap(group=>group.tools).filter(([kind])=>!pins.includes(kind)) as [kind,label] (kind)}
        <button type="button" aria-label={'Pin '+label} onclick={()=>save([...pins,kind])}>+ {label}</button>
      {/each}
    </div>
  {:else}
    <button class="customize" type="button" onclick={()=>configuring=true}>Customize toolbar</button>
    {#each toolGroups as group (group.label)}
      {@const remaining=group.tools.filter(([kind])=>!visible.includes(kind))}
      {#if remaining.length}
        <div role="group" aria-label={group.label}>
          <p>{group.label}</p>
          {#each remaining as [kind,label] (kind)}
            <button type="button" disabled={!manager} aria-pressed={active===kind} onclick={()=>arm(kind)}>{label}</button>
          {/each}
        </div>
      {/if}
    {/each}
  {/if}
</div>

<style>
  .draw-tools{border-inline-end:1px solid var(--tx-line);position:relative;min-width:0;min-height:0}
  .rail-inner{position:absolute;inset:0 0 auto;height:var(--tools-height,100%);box-sizing:border-box;overflow-y:auto;scrollbar-width:none;display:flex;flex-direction:column;gap:1px;padding:4px 2px}
  .rail-inner button{width:100%;flex:none}
  .rail-pins{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:1px}
  button{display:grid;place-items:center;width:32px;height:32px;color:var(--tx-muted);background:none;border:1px solid transparent;border-radius:6px;cursor:pointer}
  button:disabled{opacity:.42;cursor:default}
  button:not(:disabled):hover,button:focus-visible{color:var(--tx-text);border-color:var(--tx-line)}
  button[aria-pressed=true]:not(:disabled){color:var(--tx-accent);background:var(--tx-control);border-color:var(--tx-line)}
  .draw-menu{inset:auto;margin:0;width:238px;max-width:calc(100vw - 16px);max-height:min(385px,calc(100dvh - 16px));overflow:auto;
    padding:6px;color:var(--tx-text);background:var(--tx-control);border:1px solid var(--tx-line);border-radius:8px;box-shadow:0 12px 32px #0005}
  .draw-menu p{font-size:10px;font-weight:650;color:var(--tx-muted);margin:7px 7px 3px;text-transform:uppercase;letter-spacing:.04em}
  .draw-menu button{display:block;width:100%;height:auto;min-height:32px;text-align:left;padding:4px 7px;font:inherit;color:var(--tx-text)}
  .draw-menu .customize{border-bottom:1px solid var(--tx-line);border-radius:0;color:var(--tx-accent)}
  .menu-top{display:flex;gap:6px;border-bottom:1px solid var(--tx-line)}
  .menu-top button:last-child{text-align:right}
  ol{list-style:none;padding:0;margin:6px 0}
  li{display:grid;grid-template-columns:12px minmax(0,1fr) repeat(3,27px);align-items:center;font-size:12px;min-height:34px;border-block-end:1px solid var(--tx-line)}
  .grab{cursor:grab;color:var(--tx-muted)}
  li button{text-align:center!important;padding:0!important}
  svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.55;stroke-linecap:round;stroke-linejoin:round}
</style>
