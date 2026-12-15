# Hourly basket verification

Studio runs up to 30 days of hourly candles across the eligible catalog. Candles are indexed in compact numeric arrays and converted to objects one hour at a time. Cash, positions, queued fills, and formula lookbacks share one clock throughout the backtest. The response includes portfolio results and per-pool candle counts. The browser requests one pool's saved candles when its chart opens.

Verified on a private Studio snapshot through Dec 14 inclusive. Standard fills use stored candles. The verification used one CPU.

| Case | Selected pools | Hourly candles | Service memory ceiling |
| --- | ---: | ---: | ---: |
| Nov 14–Dec 7, Pump.fun graduates | 17,801 | 511,957 | 768 MiB |
| Nov 15–Dec 14, whole eligible catalog | 31,360 | 1,568,465 | 1 GiB |
| Dec 9–Dec 14, separate OOS run | 31,360 | 312,768 | 1 GiB |
| Nov 15–Dec 14, cross-market ranking and Auto slippage on refreshed data | 31,360 | 1,576,162 | 1 GiB |

The first result matched the original engine's equity, trades, and execution diagnostics exactly. The full catalog benchmark ran in about 18 seconds on the local test host. The browser displayed its results and loaded one price chart separately.

The catalog keeps pools with no recorded prices visible. In the 30-day snapshot, 28,210 eligible pools had hourly candles. The remaining 3,150 also had no daily volume recorded during the window. One pool had 19 days with daily volume and no hourly candle. The app reports these gaps and never constructs hourly prices from daily bars. Older hourly history depends on existing provider coverage.

One hourly basket runs at a time. Set the Studio service's memory ceiling to at least 1 GiB for these tested full-catalog runs. Formula complexity and result sizes can affect memory and latency.
