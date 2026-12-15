import type { StrategySpec } from '../_1_contract';
import { compileFormula,DATA,POSITION,OPERATIONS,MAX_FORMULA_SIZE,MAX_LOOKBACK } from '../_3_engine/_2_formula';
import { validateStrategy } from '../_3_engine/_0_rules';
import { basketAge, FORM_INTERVALS, FormInputError, formIntervals, universeFilters } from './_6_form';

export const FORM_SCHEMA='txlab-backtester/strategy-v2';
export const FORM_API='https://api.txlab.co/solana/backtest';
const DAY=86400;
type Filters=Partial<Omit<ReturnType<typeof universeFilters>,'includeDead'>> & {
  includeDead:boolean;age?:''|'day'|'week'|'month'|'older';olderDays?:number;
};
export type FormDocument={schema:typeof FORM_SCHEMA;start:number;end:number;filters:Filters;strategy:StrategySpec;verify:boolean};

const oneOf=(...values:readonly (string|number)[])=>({enum:values});
const nonnegative={type:'number',minimum:0}, positive={type:'number',exclusiveMinimum:0};
const integer={type:'integer',minimum:1}, flag={type:'boolean'}, utcDay={type:'integer',minimum:0,multipleOf:DAY};
const bps={type:'number',minimum:0,exclusiveMaximum:10000};
const collection=(items:object,maxItems=40)=>({type:'array',items,maxItems});
const object=(properties:Record<string,object>,required:string[]=[])=>({type:'object',additionalProperties:false,properties,required});
const fields=object({poolAddresses:collection({type:'string',pattern:'^[1-9A-HJ-NP-Za-km-z]{32,44}$'},100),
  tokenMints:collection({type:'string',pattern:'^[1-9A-HJ-NP-Za-km-z]{32,44}$'},100),
  basket:object({categories:collection({type:'string'},64),age:{type:'string',pattern:basketAge.source},minimum:nonnegative,percent:{...nonnegative,maximum:100},except:collection({type:'string'},240),search:{type:'string',maxLength:100}},['categories','age','minimum','percent','except','search']),
  cohort:oneOf("post","curve","recent","launch"),volumeRank:oneOf("daily","start"),top:{...integer,maximum:100},
  dexes:collection({type:'string',pattern:'^[A-Za-z0-9_-]{1,60}$'},20),launchedAfter:utcDay,launchedBefore:utcDay,
  liquidityAbove:nonnegative,liquidityBelow:nonnegative,volumeAbove:nonnegative,volumeBelow:nonnegative,includeDead:flag,
  age:oneOf('','day','week','month','older'),olderDays:{type:'integer',minimum:1,maximum:3650}},['includeDead']);
const universe=object({includeDead:flag,minVolumeUsd:nonnegative,minLiquidityUsd:nonnegative},['includeDead']);
const exit=object({});
const formula={type:'string',minLength:1,maxLength:MAX_FORMULA_SIZE};
const strategy=object({start:utcDay,end:utcDay,interval:oneOf(...FORM_INTERVALS.map(row=>row[0])),universe,entry:{type:'array',maxItems:0},exit,
  entryFormula:formula,exitFormula:formula,initialCashUsd:positive,sizeUsd:positive,sizePct:{...positive,maximum:100},
  maxPositions:{...integer,maximum:100},feeBps:bps,slippageBps:bps,autoSlippage:flag,precision:oneOf('precise','ultra')},
  ['start','end','interval','universe','entry','exit','entryFormula','exitFormula','initialCashUsd','sizeUsd','feeBps','slippageBps']);
export const strategyJsonSchema={...object({schema:{const:FORM_SCHEMA},start:utcDay,end:utcDay,filters:fields,strategy,verify:flag},
  ['schema','start','end','filters','strategy','verify']),$schema:'https://json-schema.org/draft/2020-12/schema'};

function shape(input: unknown, props: Record<string,object>, section: string): Record<string,unknown> {
  if (!input || typeof input!=='object' || Array.isArray(input)) throw new FormInputError('Enter '+section+' as a JSON object.');
  const value=input as Record<string,unknown>;
  for (const key of Object.keys(value)) if (!Object.hasOwn(props,key)) throw new FormInputError(section+' contains a field that is not supported.');
  return value;
}
const isUtcDay=(n:unknown):n is number=>typeof n==='number' && Number.isSafeInteger(n) && n>=0 && n%DAY===0;

function solanaAddress(value:string) {
  const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let amount=0n;
  for (const char of value) amount=amount*58n+BigInt(alphabet.indexOf(char));
  const leading=value.length-value.replace(/^1+/,'').length;
  return leading+(amount===0n?0:Math.ceil(amount.toString(16).length/2))===32;
}

export function readFormDocument(input: unknown, now: number): FormDocument {
  const doc=shape(input,strategyJsonSchema.properties,'Strategy document');
  if (doc.schema!==FORM_SCHEMA || typeof doc.verify!=='boolean') throw new FormInputError('Use the current strategy schema and set verify to true or false.');
  if (!isUtcDay(doc.start) || !isUtcDay(doc.end)) throw new FormInputError('Use start and end at midnight UTC in Unix seconds.');
  const pool=shape(doc.filters,fields.properties,'Pool filters');
  for (const date of [pool.launchedAfter,pool.launchedBefore]) if (date!==undefined && !isUtcDay(date))
    throw new FormInputError('Use launch dates at midnight UTC in Unix seconds.');
  const selected=universeFilters(pool,now);
  if (selected.poolAddresses?.some(value=>!solanaAddress(value))) throw new FormInputError('Enter valid Solana pool addresses.');
  if (selected.tokenMints?.some(value=>!solanaAddress(value))) throw new FormInputError('Enter valid Solana token mints.');
  const spec=shape(doc.strategy,strategy.properties,'Strategy');
  const u=shape(spec.universe,universe.properties,'Entry filters');
  if (u.includeDead!==pool.includeDead) throw new FormInputError('Match the dead-pool choice in both the filters and strategy.');
  const out=shape(spec.exit,exit.properties,'Exit');
  if (!Array.isArray(spec.entry)) throw new FormInputError('Use an empty entry array with formula strategies.');
  if (spec.entry.length || Object.keys(out).length) throw new FormInputError('Use the two formula strings instead of legacy rule rows.');
  if (typeof spec.entryFormula!=='string' || typeof spec.exitFormula!=='string') throw new FormInputError('Enter both a Buy and a Sell formula.');
  compileFormula(spec.entryFormula,'entry');
  compileFormula(spec.exitFormula,'exit');
  if (spec.start!==doc.start || spec.end!==doc.end || !formIntervals(doc.start,doc.end,now).some(value=>value===spec.interval))
    throw new FormInputError('Match the strategy dates and choose a candle size available for that range.');
  try { validateStrategy(spec as StrategySpec); }
  catch (issue) { throw new FormInputError(issue instanceof Error ? issue.message+'.' : 'Enter a valid strategy.'); }
  return doc as FormDocument;
}

export function strategyPrompt(doc: FormDocument) {
  return 'Help me design a long-only Solana pool strategy. The engine evaluates all entry rules at the candle close and fills at a later observed open. '
    +'Choose the full universe in filters: exact poolAddresses, exact tokenMints, or catalog filters. Do not mix poolAddresses and tokenMints. '
    +'For each mint, the app uses the most liquid eligible base-token pool in the CoinGecko lookup. Apply optional filters for DEX, age, liquidity or volume. '
    +'The strategy runs paper trades on observed historical candles. With autoSlippage true, order size, completed volume and six-bar volatility replace fixed slippageBps, which remains the saved manual rate. '
    +'Dates are midnight UTC and end dates are exclusive. Use up to 100 manual pools or set filters to includeDead=true, volumeRank=daily or start and top=1..100 for previous UTC day volume. Alternatively use includeDead=true, volumeRank=daily and basket without top for categories, age, minimum previous UTC day USD volume and top percent (0 for all). except lists excluded pool addresses. Optional ranked cohort: post (graduated), curve (launchpad pool), recent (graduated in 7 days), launch (launched in 7 days). Use up to 2,400 candles per pool. '
    +'Intervals must fit at least one complete candle. An older age needs olderDays. Copy dates and includeDead into both locations. '
    +'Set entry to [] and exit to {}. Both formulas return true or false. Available candle inputs: '+DATA.join(', ')+'. '
    +'Exit can also use '+POSITION.join(', ')+'. age is in days, time is a Unix second, hour and weekday are UTC (Sunday is 0). '
    +'Operators: + - * / > >= < <= == and or not. Functions: '+OPERATIONS.join(', ')+'. Lookbacks are literal 1–'+MAX_LOOKBACK+' bars. '
    +'change is percent change, rank is 0 to 1 across observed pools, and missing values do not trigger trades. '
    +'Use fixed sizeUsd, or set sizePct to use a percent of equity. Replay only runs from the results tab. Always set verify=false. Omit strategy.precision for Standard or set it to "ultra" for Precise (5m + 1s). '
    +'Ask me about my strategy, then return one JSON object with no code fences. Planned endpoint: POST '+FORM_API
    +' with Content-Type: application/json. The response includes result, summary and candle inputs.\n\nJSON Schema\n'
    +JSON.stringify(strategyJsonSchema,null,2)+'\n\nCurrent strategy\n'+JSON.stringify(doc,null,2);
}
