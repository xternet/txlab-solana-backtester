<script lang="ts">
  let {side=false,size=$bindable()}: {side?:boolean;size?:number}=$props();
  const label=$derived(side?'Resize Backtest panel':'Resize chart and trades');
  const collapsed=$derived(size===0||size===100);
  let grip:HTMLButtonElement;
  let start=0;
  let moved=false;
  let previous:number|undefined;

  function begin(event:PointerEvent) {
    if(event.button!==0||!event.isPrimary)return;
    start=side?event.clientX:event.clientY;
    moved=false;
    grip.setPointerCapture(event.pointerId);
  }
  function resize(value:number,total:number) {
    const min=side?285:180;
    const max=total-(side?410:110);
    if(value<min*0.65)size=0;
    else if(!side&&value>total-65)size=100;
    else size=100*Math.min(max,Math.max(min,value))/total;
    if(!collapsed)previous=size;
  }
  function drag(event:PointerEvent) {
    if(!grip.hasPointerCapture(event.pointerId))return;
    if(!moved&&Math.abs((side?event.clientX:event.clientY)-start)<3)return;
    moved=true;
    const bounds=grip.parentElement!.getBoundingClientRect();
    if(side)resize(bounds.right-event.clientX-grip.offsetWidth/2,bounds.width-grip.offsetWidth);
    else resize(event.clientY-bounds.top-grip.offsetHeight/2,bounds.height-grip.offsetHeight);
  }
  function toggle(event:MouseEvent) {
    if(event.detail&&moved)return;
    if(collapsed)size=previous;
    else {previous=size;size=side?0:100;}
  }
  function keydown(event:KeyboardEvent) {
    const decrease=side?'ArrowRight':'ArrowUp';
    const increase=side?'ArrowLeft':'ArrowDown';
    if(event.key!==decrease&&event.key!==increase)return;
    event.preventDefault();
    const bounds=grip.parentElement!.getBoundingClientRect();
    const rect=grip.getBoundingClientRect();
    const value=side?bounds.right-rect.right:rect.top-bounds.top;
    const total=side?bounds.width-rect.width:bounds.height-rect.height;
    const delta=event.key===increase?1:-1;
    if(collapsed){
      if((size===0&&delta>0)||(size===100&&delta<0))size=previous;
    }else if(delta<0&&value<=(side?286:181))size=0;
    else if(!side&&delta>0&&total-value<=111)size=100;
    else resize(value+delta*32,total);
  }
</script>

<button type="button" class:side bind:this={grip} aria-label={label} aria-expanded={!collapsed}
  title={collapsed?'Click to restore or drag to resize':'Drag to resize · Click to collapse'}
  onpointerdown={begin} onpointermove={drag} onclick={toggle} onkeydown={keydown}>
  {#if collapsed}
    <span class:top={!side&&size===0} aria-hidden="true">
      <svg width="10" height="10" viewBox="0 0 10 10"><path d="M2 6.5 5 3.5 8 6.5" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>
    </span>
  {/if}
</button>

<style>
  button { position:relative;display:grid;place-items:center;align-self:stretch;width:100%;height:12px;padding:0;border:0;
    background:transparent;color:var(--tx-muted);cursor:row-resize;touch-action:none;user-select:none; }
  button.side { width:12px;height:auto;cursor:col-resize; }
  button[aria-expanded=true]::before { content:'';background:currentColor;border-radius:4px;width:36px;height:3px;opacity:.65; }
  button.side[aria-expanded=true]::before { width:3px;height:36px; }
  button:is(:hover,:active,:focus-visible) {color:var(--tx-text);outline:none!important}
  button:is(:hover,:active,:focus-visible)::before {opacity:1}
  span {position:absolute;bottom:0;left:50%;transform:translateX(-50%);z-index:4;display:grid;place-items:center;
    width:36px;height:15px;box-sizing:border-box;border:1px solid var(--tx-line);border-bottom:0;border-radius:6px 6px 0 0;
    background:var(--tx-control);cursor:pointer}
  .top {top:0;bottom:auto;transform:translateX(-50%) rotate(180deg)}
  .side span {left:auto;right:0;top:50%;transform:translateY(-50%);width:15px;height:36px;border:1px solid var(--tx-line);border-right:0;border-radius:6px 0 0 6px}
  .side svg {transform:rotate(-90deg)}
  button:is(:hover,:active,:focus-visible) span {border-color:currentColor;background:color-mix(in srgb,var(--tx-text) 9%,var(--tx-control))}
  button:focus-visible::before {box-shadow:0 0 0 2px var(--tx-control),0 0 0 3px currentColor}
  @media(max-width:720px){button.side{display:none}}
  @media(max-width:999px),(max-height:719px){button:not(.side){display:none}}
</style>
