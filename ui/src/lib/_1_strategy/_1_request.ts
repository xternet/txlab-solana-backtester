import type { Interval, Rule, StrategySpec } from './_0_contract';

export const example: StrategySpec = {
  universe: { includeDead: true, minVolumeUsd: 1000 },
  entry: [{ field: 'returnPct', op: '>=', value: 2, lookbackBars: 5 }],
  exit: { takeProfitPct: 10, stopLossPct: 5, maxHoldBars: 60 },
  sizeUsd: 100, initialCashUsd: 1000, feeBps: 30, slippageBps: 50,
  start: 1788220800, end: 1788307200, interval: 60
};

export const dateInput = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);

function dateValue(form: FormData, key: string): number | undefined {
  const value = form.get(key);
  if (typeof value !== 'string' || value === '') return undefined;
  const seconds = Date.parse(value) / 1000;
  if (!Number.isInteger(seconds)) throw new Error('Enter valid dates.');
  return seconds;
}

function numberValue(form: FormData, key: string): number | undefined {
  const value = form.get(key);
  if (typeof value !== 'string' || value === '') return undefined;
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error('Enter valid numbers.');
  return number;
}

function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('Fill in the required strategy fields.');
  return value;
}

function listValue(form: FormData, key: string): string[] | undefined {
  const value = form.get(key);
  if (typeof value !== 'string') return undefined;
  const list = value.split(',').map((part) => part.trim()).filter(Boolean);
  return list.length ? list : undefined;
}

export function readStrategy(form: FormData, entry: Rule[], exitRules: Rule[]): StrategySpec {
  const start = required(dateValue(form, 'start'));
  const end = required(dateValue(form, 'end'));
  if (end <= start) throw new Error('End date must be after the start date.');
  const launchedAfter = dateValue(form, 'launchedAfter');
  const launchedBefore = dateValue(form, 'launchedBefore');
  if (launchedAfter !== undefined && launchedBefore !== undefined && launchedBefore <= launchedAfter) {
    throw new Error('Launch end date must be after the launch start date.');
  }
  const sizeUsd = required(numberValue(form, 'sizeUsd'));
  const initialCashUsd = required(numberValue(form, 'initialCashUsd'));
  if (sizeUsd > initialCashUsd && form.get('sizeMode') !== 'pct') throw new Error('Position size cannot exceed starting cash.');
  const cleanRules = (rules: Rule[]): Rule[] => rules.map(({ field, op, value, lookbackBars }) => {
    if (!Number.isFinite(value)) throw new Error('Enter a value for each rule.');
    if (field !== 'returnPct') return { field, op, value };
    if (lookbackBars === undefined || !Number.isInteger(lookbackBars) || lookbackBars < 1) {
      throw new Error('Return rules need a positive lookback.');
    }
    return { field, op, value, lookbackBars };
  });
  return {
    universe: {
      poolAddresses: listValue(form, 'poolAddresses'), dexes: listValue(form, 'dexes'),
      launchedAfter, launchedBefore, includeDead: form.has('includeDead'),
      minVolumeUsd: numberValue(form, 'minVolumeUsd'), minLiquidityUsd: numberValue(form, 'minLiquidityUsd')
    },
    entry: cleanRules(entry),
    exit: {
      rules: exitRules.length ? cleanRules(exitRules) : undefined,
      takeProfitPct: numberValue(form, 'takeProfitPct'), stopLossPct: numberValue(form, 'stopLossPct'),
      maxHoldBars: numberValue(form, 'maxHoldBars')
    },
    sizeUsd, initialCashUsd, feeBps: required(numberValue(form, 'feeBps')),
    ...(form.has('autoSlippage') ? {autoSlippage:true} : {}),
    slippageBps: required(numberValue(form, 'slippageBps')),
    start, end, interval: required(numberValue(form, 'interval')) as Interval
  };
}

export function readPoolFilters(form: FormData) {
  return {
    poolAddresses:listValue(form,'poolAddresses'), dexes:listValue(form,'dexes'),
    launchedAfter:dateValue(form,'launchedAfter'), launchedBefore:dateValue(form,'launchedBefore'),
    age:form.get('age'), olderDays:numberValue(form,'olderDays'), includeDead:form.has('includeDead'),
    liquidityAbove:numberValue(form,'liquidityAbove'), liquidityBelow:numberValue(form,'liquidityBelow'),
    volumeAbove:numberValue(form,'volumeAbove'), volumeBelow:numberValue(form,'volumeBelow'),
  };
}
