import { INTERVALS } from '../_1_contract';
import type { PoolSnapshot } from '../_2_data';

const DAY = 86400;
export const MAX_FORM_POOLS = 100;
export const FORM_INTERVALS = [[60,'1 min'],[300,'5 min'],[900,'15 min'],[3600,'1 hour'],[14400,'4 hours'],[43200,'12 hours'],[86400,'1 day']] as const;
export class FormInputError extends Error {}

export type Basket={categories:string[];age:string;minimum:number;percent:number;except:string[];search:string};
export const basketAge=/^(?:hour|day|week|month|older|[<>]=[1-9][0-9]{0,5}[hd])?$/;
export function ageMatches(m:{created:number},at:number,age:string){
  const seconds=at-m.created;
  if(seconds<0)return false;
  switch(age){
    case 'hour':return seconds<=3600;
    case 'day':return seconds<=DAY;
    case 'week':return seconds<=7*DAY;
    case 'month':return seconds<=30*DAY;
    case 'older':return seconds>=30*DAY;
    case '':return true;
    default:{
      const limit=Number(age.slice(2,-1))*(age.endsWith('h')?3600:DAY);
      return age.startsWith('>=')?seconds>=limit:seconds<=limit;
    }
  }
}
export function basketRule(value:unknown):Basket {
  const b=value as Basket;
  if(!b||!Array.isArray(b.categories)||b.categories.length>64||b.categories.some(x=>typeof x!=='string'||!/^[a-zA-Z0-9. -]{1,48}$/.test(x))||
    typeof b.age!=='string'||!basketAge.test(b.age)||!Number.isFinite(b.minimum)||b.minimum<0||
    !Number.isFinite(b.percent)||b.percent<0||b.percent>100||typeof b.search!=='string'||b.search.length>100||
    !Array.isArray(b.except)||b.except.length>240||b.except.some(x=>typeof x!=='string'||!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(x)))
    throw new FormInputError('Check category, age, volume and individual exclusions (up to 240).');
  return b;
}

export type PoolFilters = ReturnType<typeof universeFilters>;

export function universeFilters(input: unknown, now: number) {
  if (!input || typeof input !== 'object') throw new FormInputError('Enter your pool filters.');
  const fields = input as Record<string, unknown>;
  const metric = (key: string) => {
    const n = fields[key];
    if (n === undefined) return undefined;
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) throw new FormInputError('Use nonnegative numbers for pool filters.');
    return n;
  };
  const stamp = (key: string) => {
    const n = metric(key);
    if (n !== undefined && !Number.isSafeInteger(n)) throw new FormInputError('Use valid UTC launch dates.');
    return n;
  };
  const list = (key: string, match: RegExp): string[] | undefined => {
    const values = fields[key];
    if (values === undefined) return undefined;
    if (!Array.isArray(values) || values.length > (key==='dexes'?20:MAX_FORM_POOLS) || values.some(x=>typeof x !== 'string' || !match.test(x)))
      throw new FormInputError(key === 'dexes' ? 'Enter valid CoinGecko DEX IDs.' : key==='tokenMints'?'Enter valid Solana token mints.':'Enter up to 100 Solana pool addresses.');
    return values.length ? [...new Set(values)] : undefined;
  };
  const age = fields.age;
  const ages = {day:1,week:7,month:30};
  let after = stamp('launchedAfter');
  let before = stamp('launchedBefore');
  if (after !== undefined && before !== undefined && before <= after) throw new FormInputError('Launch end must be after launch start.');
  if (age === 'day' || age === 'week' || age === 'month') after = Math.max(after ?? 0,now-ages[age]*DAY);
  else if (age === 'older') {
    const days = metric('olderDays');
    if (days === undefined || !Number.isInteger(days) || days < 1 || days > 3650) throw new FormInputError('Enter a pool age of 1–3,650 days.');
    before = Math.min(before ?? now,now-days*DAY);
  } else if (age !== undefined && age !== '') throw new FormInputError('Choose a pool age.');
  const liquidityAbove = metric('liquidityAbove'), liquidityBelow = metric('liquidityBelow');
  const volumeAbove = metric('volumeAbove'), volumeBelow = metric('volumeBelow');
  for (const [above, below] of [[liquidityAbove,liquidityBelow],[volumeAbove,volumeBelow]]) {
    if (above !== undefined && below !== undefined && above >= below) throw new FormInputError('An upper pool limit must exceed its lower limit.');
  }
  if (typeof fields.includeDead !== 'boolean') throw new FormInputError('Choose whether to include dead pools.');
  const address=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  const poolAddresses=list('poolAddresses',address),tokenMints=list('tokenMints',address);
  if (poolAddresses && tokenMints) throw new FormInputError('Choose exact pools or token mints, not both.');
  const volumeRank=fields.volumeRank,top=metric('top'),cohort=fields.cohort;
  if(cohort!==undefined&&(!volumeRank||!['post','curve','recent','launch'].some(value=>value===cohort)))
    throw new FormInputError('Select a historical launch cohort for volume ranking.');
  const basket=fields.basket===undefined?undefined:basketRule(fields.basket);
  if(basket){
    if(volumeRank!=='daily'||!fields.includeDead||Object.keys(fields).some(k=>!['includeDead','volumeRank','basket'].includes(k)&&fields[k]!==undefined))
      throw new FormInputError('Apply asset filters separately from manual addresses.');
  }else if(volumeRank!==undefined||top!==undefined){
    if((volumeRank!=='daily'&&volumeRank!=='start')||!Number.isInteger(top)||!top||top>MAX_FORM_POOLS)
      throw new FormInputError('Choose a top volume count from 1 to 100.');
    if(!fields.includeDead||Object.keys(fields).some(k=>!['includeDead','volumeRank','top','cohort'].includes(k)&&fields[k]!==undefined))
      throw new FormInputError('Historical ranks include inactive tokens and cannot be combined with manual filters.');
  }
  return { ...(basket?{basket}:{}),cohort:cohort as 'post'|'curve'|'recent'|'launch'|undefined,volumeRank:volumeRank as 'daily'|'start'|undefined,top, poolAddresses,tokenMints,dexes:list('dexes',/^[\w-]{1,60}$/),
    launchedAfter:after, launchedBefore:before, includeDead:fields.includeDead, liquidityAbove, liquidityBelow, volumeAbove, volumeBelow };
}

export function selectCatalog(rows: readonly PoolSnapshot[], f: PoolFilters) {
  const over = (n: number | null, v?: number) => v === undefined || (n !== null && n > v);
  const under = (n: number | null, v?: number) => v === undefined || (n !== null && n < v);
  return rows.filter(p => (f.includeDead || p.status !== 'dead')
    && (!f.poolAddresses || f.poolAddresses.includes(p.address)) && (!f.dexes || f.dexes.includes(p.dex))
    && (f.launchedAfter === undefined || p.createdAt >= f.launchedAfter)
    && (f.launchedBefore === undefined || p.createdAt < f.launchedBefore)
    && over(p.reserveUsd,f.liquidityAbove) && under(p.reserveUsd,f.liquidityBelow)
    && over(p.volume24hUsd,f.volumeAbove) && under(p.volume24hUsd,f.volumeBelow));
}

export function formIntervals(start: number, end: number, now: number) {
  if (![start,end].every(t=>Number.isSafeInteger(t) && t >= 0) || end <= start || end > now) return [];
  return INTERVALS.filter(i=>Math.floor(end/i)-Math.ceil(start/i)>=1 && (end-start)/i<=2400);
}
