import type { StrategySpec } from '../_1_contract';

// A fixed past window, rerun on CoinGecko's hourly observations, not on saved outputs.
export const SHOWCASE_POOLS=['2uF4Xh61rDwxnG9woyxsVQP7zuA6kLFpb3NvnRQeoiSd','Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE'];
export const showcaseStrategy:StrategySpec={
  universe:{includeDead:true,poolAddresses:SHOWCASE_POOLS,minVolumeUsd:1000},
  start:Date.UTC(2026,10,8)/1000,end:Date.UTC(2026,11,8)/1000,interval:3600,
  entry:[],exit:{},entryFormula:'close > max(lag(high, 1), 20)',exitFormula:'pnl_pct <= -5 or pnl_pct >= 10 or bars_held >= 60',
  initialCashUsd:1000,sizeUsd:100,feeBps:30,slippageBps:50,
};
