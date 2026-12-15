import { env } from '$env/dynamic/private';
import { isAbsolute } from 'node:path';
import { CoinGeckoBudgetError, CoinGeckoHttpError, CoinGeckoPausedError, type CoinGeckoSource } from 'txlab-kit/coingecko';

let client: Promise<CoinGeckoSource> | undefined;
export const tradingLiveEnabled = () => env.TXLAB_TRADING_LIVE === '1';
export const tradingMarketLimited = (issue: unknown) => issue instanceof CoinGeckoBudgetError || issue instanceof CoinGeckoPausedError
  || (issue instanceof CoinGeckoHttpError && [418,429].includes(issue.status));

export async function tradingMarket() {
  if (!tradingLiveEnabled()) return undefined;
  const stateDir = env.TXLAB_TRADING_STATE_DIR;
  const key = env.API_COINGECKO;
  if (!stateDir || !isAbsolute(stateDir) || !key) throw new Error('Trading live market requires a private state directory and provider key');
  // SvelteKit loads route modules under Node at build time. Open the Bun ledger only in the live Bun service.
  if (!client) client = import('../../../src/_2_data/_7_live_cg').then(({ createTradingMarketSource }) => createTradingMarketSource(stateDir, key).client);
  return client;
}
