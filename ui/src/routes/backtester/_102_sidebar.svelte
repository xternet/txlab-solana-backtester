<script lang="ts">
  import {onMount} from 'svelte';
  let folded=$state(true);
  onMount(()=>{
    try { folded=localStorage.getItem('svm-sidebar-folded')!=='false' }
    catch(error){console.warn('Sidebar preference unavailable',error)}
  });
  function toggle(){
    folded=!folded;
    try{localStorage.setItem('svm-sidebar-folded',String(folded))}
    catch(error){console.warn('Could not save sidebar preference',error)}
  }
</script>
<aside class="rail" class:folded aria-label="Application navigation">
  <header><a href="https://txlab.co/" aria-label="TxLab home">#<span> lab</span></a>
    <button onclick={toggle} aria-label={folded?'Expand sidebar':'Collapse sidebar'} aria-expanded={!folded}>
      <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M10 4v16"/></svg>
    </button>
  </header>
  <nav aria-label="Solana tools">
    <a href="https://txlab.co/" aria-label="Home"><svg viewBox="0 0 24 24"><path d="M3 11 12 3l9 8v10h-6v-7H9v7H3z"/></svg><span>Home</span></a>
    <div class="chain"><svg viewBox="0 0 24 24"><path fill="currentColor" stroke="none" d="M6 4h16l-4 4H2zm-4 6h16l4 4H6zm4 6h16l-4 4H2z"/></svg><span>Solana</span></div>
    <a class="child" aria-label="SVM Replay" href="https://app.txlab.co/tx/3HgM2g6aYYV9yTSjd59qoNnK9bpq5x3DkGugzYeL5P5Rttu8mcpSGgJzwm4oiMhDA14N1bDcaTPQwMgZJ98Lp2RB"><svg viewBox="0 0 24 24"><path d="M3 4v6h6M3 10a9 9 0 1 1 2 9M12 7v5l4 2"/></svg><span>SVM Replay</span></a>
    <a class="child" href="#backtester" aria-label="Trading"><svg viewBox="0 0 24 24"><path d="M5 4v16M12 2v20M19 5v15" /><path fill="currentColor" d="M3 8h4v6H3zm7-3h4v9h-4zm7 5h4v6h-4z"/></svg><span>Trading</span></a>
    <a class="active" href="#backtester" aria-current="page"><span>Backtester</span></a>
  </nav>
  <a class="docs" href="https://docs.txlab.co/" aria-label="Docs"><svg viewBox="0 0 24 24"><path d="M3 4h6l3 2 3-2h6v15h-6l-3 2-3-2H3zM12 6v15"/></svg><span>Docs</span></a>
</aside>
<style>
  .rail{width:200px;box-sizing:border-box;padding:10px 8px;display:flex;flex-direction:column;background:#171719;color:#eeeef1;border-right:1px solid #303034;font:400 14px BacktestInter,system-ui,sans-serif;position:fixed;inset:0 auto 0 0;z-index:10}
  header,.chain,a,button{display:flex;align-items:center;gap:8px;color:inherit;text-decoration:none}
  header{justify-content:space-between;margin:0 6px 21px}
  header a{font-size:32px;font-weight:720;letter-spacing:-1.6px}
  button{border:0;background:transparent;color:#aaa;cursor:pointer;padding:5px}
  svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.6;fill:none;stroke-linejoin:round;stroke-linecap:round}
  nav a,.docs,.chain{padding:0 9px;height:36px;border-radius:4px}
  nav a:hover,.docs:hover,button:hover{background:#242428}
  .chain{margin-top:14px;font-weight:560}
  .chain svg{color:#b6a2ff}
  .child{padding-left:30px}
  .active{margin-left:42px;border-left:2px solid #92929c;background:#2c2c32;font-size:13px}
  .docs{margin-top:auto;border-top:1px solid #343438}
  @media(min-width:901px){
    :global(body:has(.rail)){padding-left:200px}
    :global(body:has(.rail.folded)){padding-left:48px}
    .folded{width:48px;padding-inline:5px}
    .folded span,.folded header a,.folded .active{display:none}
    .folded header{margin:8px auto 16px}
    .folded .child{padding-left:9px}
  }
  @media(max-width:900px){
    .rail{position:relative;width:auto;height:38px;flex-direction:row;padding:0 6px;border-bottom:1px solid #303034}
    nav{display:flex}
    header,.docs{margin:0}
    .docs{margin-left:auto;border:0}
    header a{font-size:20px}
    header span,header button,.chain,.active,nav a:first-child,nav svg,.docs svg{display:none}
    nav .child,.docs{padding:0 8px;font-size:12px}
    :global(main[data-backtester-form]){max-height:calc(100dvh - 38px)}
  }
</style>
