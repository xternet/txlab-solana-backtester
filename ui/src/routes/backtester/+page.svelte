<script lang="ts">
  import 'txlab-kit/theme.css';
  import './_101_terminal.css';
  import Sidebar from "./_102_sidebar.svelte";
  import Runs from './_57_runs.svelte';
</script>
<svelte:head><title>TxLab · Solana Backtester</title></svelte:head>
<Sidebar/>
<div id="backtester"><Runs /></div>
