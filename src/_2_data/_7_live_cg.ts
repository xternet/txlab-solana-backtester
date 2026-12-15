import { join } from 'node:path';
import { CoinGecko } from 'txlab-kit/coingecko';
import { DurableCoinGeckoDispatch } from 'txlab-kit/server';

// One CoinGecko gateway for all five Trading tools. Keep its UTC ledger across app releases.
export function createTradingMarketSource(stateDir: string, key: string,
  options: { limit?: number; transport?: typeof fetch } = {}) {
  const limit = options.limit === undefined ? 500 : options.limit;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new RangeError('Trading CoinGecko limit must be 1–500');
  const dispatch = new DurableCoinGeckoDispatch(join(stateDir, 'coingecko.sqlite'), limit);
  const client = new CoinGecko({ cacheDir: join(stateDir, 'coingecko-cache'), apiKey: key,
    requestsPerMinute: 30, dispatch, fetcher: options.transport });
  return { client, close: () => dispatch.close() };
}
