# Read a Solana market

Set one local key as described in the root README and run `bun run market`. This asks for 48 completed hours from one Orca SOL/USDC pool. The pool address identifies the venue and the wrapped SOL mint identifies the priced asset. The request asks for USD prices and excludes empty intervals. Incomplete history stops the run. The client can reuse a cached response and allows at most one upstream request per invocation.

The example buys after a three-hour close gain above 1% and exits after three bars. The fixed $100 ticket includes the entry fee. Each side models a 0.30% fee and 1% slippage. A quiet window can produce zero trades. Output times are Unix seconds, with an exclusive end.

[Data by CoinGecko API](https://www.coingecko.com/en/api) · [OHLCV endpoint](https://docs.coingecko.com/reference/pool-ohlcv-contract-address)
