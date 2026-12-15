import type { Candle, Interval, Pool } from "../_1_contract"
import { HISTORICAL_TTL, type CoinGeckoSource } from "txlab-kit/coingecko"
import { requireAddress, SOLANA_POOLS } from "./_1_pools"

const FRAMES: Record<Interval, [string, number]> = {
  60: ["minute", 1], 300: ["minute", 5], 900: ["minute", 15],
  3600: ["hour", 1], 14400: ["hour", 4], 43200: ["hour", 12], 86400: ["day", 1],
}
export type CandleWindow = { start: number; end: number; interval: Interval; withQuote?: boolean }

function parse(row: unknown, interval: Interval | 1): Candle {
  if (!Array.isArray(row) || row.length !== 6 || !row.every(x => typeof x === "number" && Number.isFinite(x))) {
    throw new Error("Malformed CoinGecko OHLCV row")
  }
  const [time, open, high, low, close, volumeUsd] = row as number[]
  if (!Number.isSafeInteger(time) || time % interval !== 0 || low <= 0 || high < Math.max(open, close)
    || low > Math.min(open, close) || volumeUsd < 0) throw new Error("Invalid CoinGecko OHLCV at " + time)
  return { time, open, high, low, close, volumeUsd }
}

async function pageCandles(source: CoinGeckoSource, pool: Pool, interval: Interval | 1,
  before_timestamp: number, currency: "usd" | "token", limit: number) {
  const [timeframe, aggregate] = interval === 1 ? ["second", 1] : FRAMES[interval]
  const raw = await source.get(SOLANA_POOLS + "/" + requireAddress(pool.address) + "/ohlcv/" + timeframe, {
    aggregate, before_timestamp, limit, currency, token: requireAddress(pool.baseMint), include_empty_intervals: false,
  }, HISTORICAL_TTL) as { data?: { attributes?: { ohlcv_list?: unknown } } } | null
  const rows = raw?.data?.attributes?.ohlcv_list
  if (!Array.isArray(rows)) throw new Error("CoinGecko OHLCV list missing for " + pool.address)
  return rows.map(row => parse(row, interval))
}

export async function lastPoolCandle(source: CoinGeckoSource, pool: Pool, end: number) {
  const rows = await pageCandles(source, pool, 60, end - 1, "usd", 1)
  if (rows.length > 1 || rows.some(candle => candle.time + 60 > end)) throw new Error("Invalid latest OHLCV page for " + pool.address)
  return rows[0]
}

export async function recentHourlyCandles(source: CoinGeckoSource, pool: Pool, end: number, hours: number, withQuote: boolean) {
  if (!Number.isSafeInteger(hours) || hours < 1 || hours > 168 || end % 3600 !== 0 || end > Date.now()/1000)
    throw new Error('Invalid completed-hour window');
  async function load(currency: 'usd' | 'token') {
    const page = await pageCandles(source,pool,3600,end-1,currency,hours);
    const times = new Set(page.map(row=>row.time));
    if (times.size!==page.length || page.length>hours || page.some(row=>row.time>=end || row.time<end-hours*3600))
      throw new Error('CoinGecko returned candles outside the requested hours');
    return page.filter(row=>row.volumeUsd>0).sort((a,b)=>a.time-b.time);
  }
  const usd = await load('usd');
  if (withQuote && usd.length===hours) {
    const quote = new Map((await load('token')).map(row=>[row.time,row.open]));
    for (const row of usd) {
      const open = quote.get(row.time);
      if (open!==undefined) row.quoteOpen=open;
    }
  }
  return usd;
}

async function history(source: CoinGeckoSource, pool: Pool, window: CandleWindow, currency: "usd" | "token") {
  const { start, interval } = window
  const rows = new Map<number, Candle>()
  let before = Math.floor(window.end / interval) * interval - 1
  const firstPossible = Math.max(start, Math.floor(pool.createdAt / interval) * interval)
  while (before >= firstPossible) {
    const page = await pageCandles(source, pool, interval, before, currency, 1000)
    if (page.length === 0) break
    let oldest = Infinity
    for (const candle of page) {
      if (candle.time > before) throw new Error("OHLCV pagination crossed cursor for " + pool.address)
      oldest = Math.min(oldest, candle.time)
      if (candle.time < firstPossible || candle.volumeUsd === 0) continue
      if (rows.has(candle.time)) throw new Error("Duplicate OHLCV candle for " + pool.address + " at " + candle.time)
      rows.set(candle.time, candle)
    }
    before = oldest - 1
  }
  return rows
}

export async function fetchPoolCandles(source: CoinGeckoSource, pool: Pool, window: CandleWindow): Promise<Candle[]> {
  const { start, end, interval } = window
  if (!(interval in FRAMES) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= end
    || end > Math.floor(Date.now() / 1000)) throw new Error("Invalid or unclosed candle window")
  const usd = await history(source, pool, window, "usd")
  if (window.withQuote && usd.size) {
    const quote = await history(source, pool, window, "token")
    for (const [time, row] of usd) {
      const matched = quote.get(time)
      if (matched) row.quoteOpen = matched.open
    }
  }
  return [...usd.values()].sort((a, b) => a.time - b.time)
}

export async function fetchPoolQuoteOpen(source: CoinGeckoSource, pool: Pool, time: number, interval: Interval | 1) {
  if ((interval !== 1 && !(interval in FRAMES)) || !Number.isSafeInteger(time) || time % interval !== 0
    || time + interval > Math.floor(Date.now() / 1000)) throw new Error("Invalid or unclosed replay candle")
  const rows = await pageCandles(source, pool, interval, time + interval - 1, "token", 1)
  if (rows.length > 1 || rows.some(candle => candle.time > time)) throw new Error("Invalid quote OHLCV page for " + pool.address)
  return rows.find(candle => candle.time === time && candle.volumeUsd > 0)?.open
}
