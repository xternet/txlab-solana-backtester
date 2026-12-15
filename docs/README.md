# From a pool to a portfolio

| Input | Run | What it establishes |
| --- | --- | --- |
| [Three artificial bars](../examples/verify/_1_audit.ts) | `bun run --silent verify` | One deterministic round trip, missing bar and inactive-pool checks |
| [Synthetic markets](../ui/src/routes/backtester/_40_sample/_1_provider.ts) | `bun run demo` | Editable strategy, charts, trade details and a chronological split |
| [Orca SOL/USDC](../examples/market/README.md) | `bun run market` | One live CoinGecko request at most, with local caching and a key |
| [Studio](../ui/src/routes/backtester/_66_studio.server.ts) | Operator snapshot | Historical market selection, portfolio and optional detail candles |

## How to read the result

1. **Selection.** The [asset filter](../ui/src/routes/backtester/_71_assets.server.ts) uses mint, pool, dates and optional volume conditions. Pump post-grad uses recorded graduation timestamps. Ordinary sector labels can reflect later classifications. Including inactive pools reduces one source of selection bias. Unobserved pools, gaps and changing classifications still matter.
2. **Timing.** The [engine](../src/_3_engine/_1_run.ts) evaluates completed bars. Standard fills use the next open. Missing that open expires an entry. Pending exits can wait. Exits free cash before new entries. Period-end equity can include stale marks on open positions.
3. **Costs.** The [fill model](../src/_3_engine/_4_fill.ts) applies adverse slippage and fees on both sides. A buy spends the full ticket including its fee. Auto estimates impact from order size, prior volume and up to six completed high–low ranges. Extreme estimates are possible in thin pools. This heuristic cannot establish available depth.
4. **Risk.** Check drawdown, exposure, rejected and expired entries alongside dollar returns. [Full](../ui/src/routes/backtester/_80_periods.ts) joins independent runs at the split. No position crosses it. Changing a rule after seeing OOS makes that period part of strategy selection.

## Optional operator features

The public checkout needs no Studio services. Operators with their own compatible snapshots can set `TXLAB_TRADING_LIVE=1` and `TXLAB_TRADING_STATE_DIR` in the UI server environment. Studio reads `studio.sqlite` and `studio-tags.sqlite` for markets, candles, classifications, graduation timestamps and volume. A CoinGecko key alone enables the CLI example. It does not create those snapshots.

- Standard supports up to 100 manual pools or filtered baskets. Studio hourly baskets support up to 30 days across the full eligible catalog. Hourly baskets process the portfolio in time order and load pool charts on demand. Other runs have a 240,000-candle limit.
- [Selected fill](../ui/src/routes/backtester/_90_trade_replay.server.ts) resolves a traded second and checks the requested side, amounts and identifiers. [Slot resolution](../ui/src/routes/backtester/_94_slot.server.ts) checks the parent link. [Report adjustment](../ui/src/routes/backtester/_95_adjust.ts) preserves the strategy signals and reprices the affected trade. A candle estimate has no SVM receipt.
- Use `bun run hosted` for a local UI with the public service. The [development proxy](../ui/vite.config.ts) forwards Backtester calls to txlab.co. The keyless offline demo has no historical archive. A self-hosted replay integration needs a private service token and market data.

[Data by CoinGecko API](https://www.coingecko.com/en/api) · [Run notes](acceptance/README.md) · [Back to the project](../README.md)
