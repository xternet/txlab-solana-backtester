# TxLab Solana Backtester

Test strategies across thousands of Solana tokens using CoinGecko pool data. Pick a trade and replay the swap against historical Solana state to see how execution changes your P&L.

[Open the Backtester](https://txlab.co/solana/trading/backtester) · [Example strategy](docs/acceptance/replay.json) · [Local setup](#run-locally) · [Check the numbers](docs/acceptance/README.md)

![Hourly WIGGLES/SOL chart with entry and exit markers, strategy rules and trade list](docs/images/overview.png)

## Try one trade

In this example, a **$20 buy** moved 13 minutes later in simulation and reduced portfolio P&L by **$0.2866**.

1. Open **AI** and paste the [example JSON](docs/acceptance/replay.json) into **Backtest JSON**. Choose **Apply settings → Run backtest**. No wallet or deposit required.
2. In **Trades**, select **Replay** on the first WIGGLES/SOL buy, then confirm **Replay**. Compare the modeled time, simulated price and P&L change.
3. Choose **Download** for the report. Inspect `fillReplays` for the method, original fill, replacement, dollar delta and any SVM receipt.

![The modeled and simulated WIGGLES/SOL entry, slot and P&L difference](docs/images/replay.png)

The first traded second we found after the modeled 01:00 UTC entry on 26 November 2026 was 01:13 UTC. The simulation used slot **473959620**. The rule buys at every hourly close (`close > 0` is always true) and exits after one bar to isolate execution costs. [Data by CoinGecko API](https://www.coingecko.com/en/api).

Replay holds signals fixed. A changed buy can resize its paired exit. The app recalculates the report without re-running other trading decisions. Supported PumpSwap and Orca fills can return SVM receipts. A **1s estimate** uses candle data with modeled costs when simulation is unavailable. Missing detail can leave the result unchanged. No transaction is broadcast.

## Run locally

Install [Bun](https://bun.sh/) 1.3.11 and Node.js 22. From the repository root run

```sh
bun install --frozen-lockfile
(cd ui && bun install --frozen-lockfile)
bun run demo
```

Open [localhost](http://127.0.0.1:5173/backtester). The offline sample runs the engine in your browser with three synthetic markets, including one that stops trading. Change a rule and compare **Train**, **OOS** and **Full**. Each period starts with fresh cash. Full combines their dollar P&L.

![Synthetic portfolio, drawdown, exposure and out-of-sample results](docs/images/portfolio.png)

For the same real pools as the live site, stop the demo and run **`bun run hosted`**. Open the same local URL. This runs the UI locally and sends strategy settings and selected fills to TxLab for calculation. Requires internet and service availability. No keys or database import needed. Keep private strategies offline.

## Check the numbers

```sh
bun run --silent verify
bun run test
bun run check
(cd ui && bun run check && bun run build)
```

The [offline audit](examples/verify/_1_audit.ts) turns a $1 gross gain on $100 into a **$1.59 loss** after 1% adverse slippage and 0.30% fees on each side. It prints JSON with both fills and `ok: true`, or exits nonzero. [Independent arithmetic and tests](docs/acceptance/README.md).

## How CoinGecko API is used

[Pool OHLCV](https://docs.coingecko.com/reference/pool-ohlcv-contract-address) supplies signals, portfolio marks and volume for cost estimates. Standard runs use cached history. Replay narrows one order to five-minute candles and then the first traded second, avoiding a universe-wide download of second bars.

To fetch real data independently, copy [.env.example](.env.example) to `.env` and set one key, `CG_DEMO_KEY` or `API_COINGECKO`. Run `bun run market` for [48 hours of SOL/USDC](examples/market/README.md). The hosted snapshots and credentials stay outside Git.

## How Solana is used

Mint and pool addresses separate tokens and venues. The engine considers recorded graduation times and inactive markets, shares cash across positions and reports missed fills. Replay resolves a finalized slot and submits a hypothetical swap to the separate SVM Replay service. A traded second cannot identify a unique transaction or guarantee historical transaction ordering.

![Portfolio test across 22,081 observed post-graduation tokens](docs/images/graduates.png)

In the [14 November–13 December basket test](docs/acceptance/graduates.json), 22,081 tokens matched and 99.21% of entry attempts went unfilled. Missing pools, gaps and later classifications still create selection risk. [Coverage and limits](docs/README.md) · [Data by CoinGecko API](https://www.coingecko.com/en/api).

## Built since 1 December 2026

For [Long Tail · Trading & Financial Markets](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data) we built the portfolio engine, strategy editor, historical filters, hourly batching, period comparison, selected-fill replay integration and report export. TxLab Kit and the underlying SVM Replay infrastructure predate this entry. The repository includes the replay client and receipt checks. Running the historical archive and native worker independently requires separate infrastructure.

[Architecture](docs/README.md) · [Contributing](CONTRIBUTING.md) · [Apache 2.0](LICENSE) · [Credits](NOTICE)
