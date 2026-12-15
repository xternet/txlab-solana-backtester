import { base58Bytes } from "txlab-kit/wire"
import type { Pool, Universe } from "../_1_contract"
import type { CoinGeckoSource } from "txlab-kit/coingecko"

export const SOLANA_POOLS = "/onchain/networks/solana/pools"
const PAGE_SIZE = 20

export type PoolSnapshot = Pool & { reserveUsd: number | null; volume24hUsd: number | null }
type Options = Pick<Universe, "poolAddresses" | "dexes" | "launchedAfter" | "launchedBefore"> & {
  maxPages: number
  asOf?: number
  reserveMaxUsd?: number
  reserveMinUsd?: number
  volume24hMinUsd?: number
  volume24hMaxUsd?: number
  sort?: "pool_created_at_desc" | "h24_volume_usd_desc" | "reserve_in_usd_asc" | "reserve_in_usd_desc"
}
type ResponseRow = {
  attributes?: { address?: string; name?: string; pool_created_at?: string; reserve_in_usd?: unknown; volume_usd?: { h24?: unknown } }
  relationships?: Record<string, { data?: { id?: string } }>
}

export function requireAddress(address: string | undefined): string {
  if (!base58Bytes(address, 32)) throw new Error("Invalid Solana address")
  return address
}

function amount(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const n = typeof value === "number" || (typeof value === "string" && value.trim()) ? Number(value) : NaN
  if (!Number.isFinite(n) || n < 0) throw new Error("Invalid CoinGecko pool amount")
  return n
}

function normalize(response: unknown): PoolSnapshot[] {
  const data = (response as { data?: unknown } | null)?.data
  if (!Array.isArray(data)) throw new Error("CoinGecko pool data is not an array")
  return data.map((row: ResponseRow) => {
    const a = row?.attributes
    const address = requireAddress(a?.address)
    const createdAt = typeof a?.pool_created_at === "string" ? Math.floor(Date.parse(a.pool_created_at) / 1000) : NaN
    const dex = row.relationships?.dex?.data?.id
    const mint = (id: string | undefined) => requireAddress(id?.startsWith("solana_") ? id.slice(7) : undefined)
    if (!Number.isSafeInteger(createdAt) || !dex || !a?.name) throw new Error("Incomplete pool metadata for " + address)
    const baseMint = mint(row.relationships?.base_token?.data?.id)
    const quoteMint = mint(row.relationships?.quote_token?.data?.id)
    if (baseMint === quoteMint) throw new Error("Identical pool mints for " + address)
    const reserveUsd = amount(a.reserve_in_usd)
    return {
      address, dex, baseMint, quoteMint, label: a.name, createdAt, reserveUsd,
      volume24hUsd: amount(a.volume_usd?.h24),
      status: reserveUsd === null ? "unknown" : reserveUsd < 1000 ? "illiquid" : "active",
    }
  })
}

function matches(pool: Pool, options: Options): boolean {
  return (!options.dexes?.length || options.dexes.includes(pool.dex))
    && (options.launchedAfter === undefined || pool.createdAt >= options.launchedAfter)
    && (options.launchedBefore === undefined || pool.createdAt < options.launchedBefore)
}

export async function listPools(source: CoinGeckoSource, options: Options) {
  if (!Number.isSafeInteger(options.maxPages) || options.maxPages < 1) throw new Error("maxPages must be positive")
  const discovered = new Map<string, PoolSnapshot>()
  const missing: string[] = []
  let truncated = false
  if (options.poolAddresses?.length) {
    const requested = [...new Set(options.poolAddresses)].map(requireAddress)
    for (let i = 0; i < requested.length; i += PAGE_SIZE) {
      const batch = requested.slice(i, i + PAGE_SIZE)
      const rows = normalize(await source.get(SOLANA_POOLS + "/multi/" + batch.join(",")))
      for (const pool of rows) {
        if (!batch.includes(pool.address)) throw new Error("CoinGecko returned an unrequested pool " + pool.address)
        discovered.set(pool.address, pool)
      }
      missing.push(...batch.filter(address => !discovered.has(address)))
    }
  } else {
    const now = options.asOf === undefined ? Math.floor(Date.now() / 3600_000) * 3600 : options.asOf
    const filter: Record<string, string | number> = {
      networks: "solana", sort: options.sort === undefined ? "pool_created_at_desc" : options.sort,
    }
    if (options.dexes?.length) filter.dexes = options.dexes.join(",")
    // Add a one-hour cushion for age calculated server-side from a live clock.
    if (options.launchedBefore !== undefined) filter.pool_created_hour_min = Math.max(0, Math.floor((now - options.launchedBefore) / 3600))
    if (options.launchedAfter !== undefined) filter.pool_created_hour_max = Math.ceil((now - options.launchedAfter) / 3600) + (options.asOf === undefined ? 1 : 0)
    if (options.reserveMaxUsd !== undefined) filter.reserve_in_usd_max = options.reserveMaxUsd
    if (options.reserveMinUsd !== undefined) filter.reserve_in_usd_min = options.reserveMinUsd
    if (options.volume24hMinUsd !== undefined) filter.h24_volume_usd_min = options.volume24hMinUsd
    if (options.volume24hMaxUsd !== undefined) filter.h24_volume_usd_max = options.volume24hMaxUsd
    for (let page = 1; page <= options.maxPages; page++) {
      const rows = normalize(await source.get("/onchain/pools/megafilter", { ...filter, page }))
      for (const row of rows) discovered.set(row.address, row)
      if (rows.length < PAGE_SIZE) break
      if (page === options.maxPages) truncated = true
    }
  }
  const pools = Array.from(discovered.values()).filter(pool => matches(pool, options))
    .sort((a, b) => b.createdAt - a.createdAt || (a.address < b.address ? -1 : a.address > b.address ? 1 : 0))
  return { pools, missing, truncated }
}

export async function listTopDexPools(source: CoinGeckoSource, dex: string, page = 1) {
  if (!/^[\w-]+$/.test(dex) || !Number.isSafeInteger(page) || page < 1) throw new Error("Invalid DEX or page")
  return normalize(await source.get("/onchain/networks/solana/dexes/" + dex + "/pools", { page }))
}

export async function listTokenPools(source: CoinGeckoSource, mint: string, page = 1) {
  if (!Number.isSafeInteger(page) || page < 1) throw new Error("Invalid token pool page")
  return normalize(await source.get("/onchain/networks/solana/tokens/" + requireAddress(mint) + "/pools", { page }))
}

export type PoolChoice = PoolSnapshot & { symbol?: string; tokenName?: string; dexName?: string }

type ChoiceKind = 'top' | 'new'
export async function listPoolChoices(source: CoinGeckoSource, query: string, kind: ChoiceKind) {
  const include = 'base_token,dex'
  const response = query
    ? await source.get('/onchain/search/pools', { network: 'solana', query, include })
    : kind === 'new'
      ? await source.get('/onchain/networks/solana/new_pools', { include })
      : await source.get(SOLANA_POOLS, { sort: 'h24_volume_usd_desc', include })
  type Included = { id: string; attributes?: { name?: string; symbol?: string } }
  const related = (response as { included?: Included[] }).included
  const lookup = new Map(Array.isArray(related) ? related.map(row => [row.id, row.attributes]) : [])
  return normalize(response).map((row): PoolChoice => ({ ...row,
    symbol: lookup.get('solana_' + row.baseMint)?.symbol, tokenName: lookup.get('solana_' + row.baseMint)?.name,
    dexName: lookup.get(row.dex)?.name,
  }))
}
