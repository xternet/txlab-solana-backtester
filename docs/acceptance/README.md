# Reproduce the checks

Use Bun 1.3.11 and Node.js 22 from the project root. Only dependency installation needs network access.

```sh
bun install --frozen-lockfile
(cd ui && bun install --frozen-lockfile)
bun run --silent verify
bun run test
bun run check
(cd ui && bun run check && bun run build)
```

[CI](../../.github/workflows/verify.yml) runs these same checks. The [audit](../../examples/verify/_1_audit.ts) emits a single JSON object on stdout. Expect `ok` true, two fills, one expired entry in the gap case and no trades when the inactive pool is excluded.

## Cash calculation

The synthetic signal closes below $100. The next open is $100 and the exit open is $101. With fees included in the ticket, the independent calculation is

```text
buy quantity = 100 / (1.003 × 100 × 1.01)
sale cash    = buy quantity × 101 × 0.99 × 0.997
final cash   = 98.40777667 USD
```

The [engine tests](../../src/_3_engine/tests.ts) cover cash priority, gaps, held positions, drawdown and execution. [Period tests](../../tests/periods.test.ts) check the split. [Release tests](../../tests/release-limits.test.ts) cover graduation dates and precision limits. The [market adapter test](../../tests/reviewer.test.ts) uses generated responses, including an incomplete window.

## Reproduce the screenshots

| View | Inputs | What to check |
| --- | --- | --- |
| [Sample](../images/portfolio.png) | Momentum, three synthetic tokens, hourly, 30 days ending 11 Dec | Switch Train → OOS → Full. The last six days are shaded in Full. |
| [Replay](../images/replay.png) | [WIGGLES/SOL strategy](replay.json) · 26 Nov–1 Dec UTC · 2% sizing | 72 trades. First buy simulated at slot 473959620. The observed delta was −$0.2866. A fallback estimate does not reproduce this proof. |
| [Two pools](../images/inspect.png) | [Strategy](inspect.json) · SOL/USDC and PUMP/USDC, 6 Dec UTC, hourly, `hour == 4`, `bars_held >= 1` | Four fills. The 04:00 bar signals a buy at 05:00 and the exit follows at 06:00. |
| [Broad basket](../images/graduates.png) | [Strategy](graduates.json) · Pump post-grad, inactive included, 14 Nov–13 Dec UTC, daily, `change(close, 3) > 1`, `bars_held >= 1` | 22,081 matches. 99.21% of entry attempts were rejected or expired. Inspect the cash constraint before interpreting return. |

The two-pool and broad basket runs used the hosted Backtester with Standard execution, $1,000 starting cash, $25 tickets, 0.30% fees and Auto slippage. Matching a filter does not guarantee a tradable candle or a fill. These are historical examples with incomplete market coverage. They require the original snapshot to reproduce exactly. The market example uses a rolling window.

[Data by CoinGecko API](https://www.coingecko.com/en/api) · [Method and limits](../README.md)
