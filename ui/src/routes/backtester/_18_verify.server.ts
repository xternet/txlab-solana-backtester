import { env } from '$env/dynamic/private';
import { tradingMarket } from '$lib/_4_trading_live.server';
import { readFile } from 'node:fs/promises';
import { replayClient, ReplayPaused } from 'txlab-kit/replay';
import { attachReplay, fetchPoolQuoteOpen, makeSlotLookup, planReplay, selectReplayFills,
  type CanonicalBlock, type CoinGeckoSource, type PoolSeries, type ReplayResult, type Result } from '../../../../src';

export function replayAvailable() {
  return Boolean(env.TXLAB_ENABLE_VISITOR_REPLAY==='1' && env.TXLAB_BACKTEST_REPLAY_ORIGIN && env.TXLAB_BACKTEST_REPLAY_SLOTS);
}

export async function verifyVisitorFills(result: Result, series: PoolSeries[], ids: Set<string>, source?: CoinGeckoSource, precision?:string) {
  const report = (message: string) => ({result,message,checks:undefined});
  if (!result.execution.fills) return report('No entries or exits were generated, so there are no fills to verify.');
  const origin = env.TXLAB_BACKTEST_REPLAY_ORIGIN, slotsFile = env.TXLAB_BACKTEST_REPLAY_SLOTS;
  if (!origin) return report('This Studio has no TxLab fill replay service connected, so the fills remain paper estimates.');
  if (!slotsFile) return report('This Studio has no finalized slot index for matching candle opens to replay inputs.');
  try {
    const slotAt = makeSlotLookup(JSON.parse(await readFile(slotsFile,'utf8')) as CanonicalBlock[]);
    // Replay carries the parent 5m interval, but the slot and quote must match the fill second.
    const seconds = precision==='ultra';
    const lookup = (time:number,interval:number)=>slotAt(time,seconds?1:interval);
    const picks = selectReplayFills([{id:'visitor',result}], {topStrategies:1,includeNonProfitable:true,eligibleFill:fill=>ids.has(fill.id)});
    if(seconds||precision==="precise")for(const pick of picks)pick.interval=300;
    const market = source ?? await tradingMarket();
    const plan = await planReplay(picks,series,lookup,market ? (pool,time,interval)=>fetchPoolQuoteOpen(market,pool,time,seconds?1:interval) : undefined);
    if (!plan.some(fill=>fill.request)) {
      const slotMissing = picks.every(pick=>lookup(pick.fill.time,pick.interval)===undefined);
      return report(slotMissing ? 'No selected fill has a proven finalized slot at its candle open.'
        : 'No selected fill has both a proven finalized slot and a quote-token candle open.');
    }
    const replay = replayClient(origin,fetch,env.TXLAB_BACKTEST_REPLAY_TOKEN);
    const outcomes: ReplayResult[] = [];
    for (const fill of plan) if (fill.request) outcomes.push(await replay(fill.request));
    const measured = outcomes.filter(outcome=>outcome.actualOut !== undefined && outcome.backend !== 'historical-quote-model');
    if (!measured.length) return report('The replay service returned no measured execution for the selected fills and pools.');
    const exact = measured.filter(row=>row.backend==='svm-replay' && row.status==='verified').length;
    const checks=plan.flatMap(row=>row.request?[{fillId:row.request.fillId,expectedOut:row.request.expectedOut,outputMint:row.request.outputMint}]:[]);
    return {checks,result:attachReplay(result,plan,outcomes.filter(row=>row.backend!=='historical-quote-model')),
      message:`SVM Replay verified ${exact} of ${result.execution.fills} modeled fills${measured.length>exact ? `, with ${measured.length-exact} simulation estimates` : ''}.`};
  } catch (issue) {
    console.error('Backtester fill verification failed',{code:issue instanceof ReplayPaused ? issue.code : undefined});
    if (issue instanceof ReplayPaused && [418,429].includes(issue.status ?? 0))
      return report('The TxLab replay limit was reached, so the fills remain paper estimates.');
    return report('TxLab could not return a valid replay result, so the fills remain paper estimates.');
  }
}
