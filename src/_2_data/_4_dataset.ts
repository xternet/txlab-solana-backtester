import { loadRecordedFixture } from "txlab-kit/demo"
import { createHash, randomUUID } from "node:crypto"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { INTERVALS, type Candle, type Interval, type Pool, type PoolSeries } from "../_1_contract"
import { aggregateCandles } from "./_3_aggregate"

type WindowName = "historical" | "recent"
type Window = { start: number; end: number }
export type DatasetInfo = {
  windows: Record<WindowName, Window>
  interval: Interval
  asOf: number
  selection: string
}
export type DatasetRow = Record<WindowName, Candle[]> & {
  pool: Pool
  lastObservedTrade: number
  reserveUsd: number | null
  volume24hUsd: number | null
  inactive14dVolumeUsd?: number
}
type Coverage = { sha256: string; bars: number; quoteBars: number; first: number | null; last: number | null }
type Entry = Omit<DatasetRow, WindowName> & Record<WindowName, Coverage>
export type DatasetManifest = DatasetInfo & {
  version: 1
  source: "Data by CoinGecko API"
  pools: Entry[]
}

function digest(text: string) {
  return createHash("sha256").update(text).digest("hex")
}

async function atomicWrite(file: string, text: string) {
  const temp = file + "." + randomUUID() + ".tmp"
  await writeFile(temp, text)
  await rename(temp, file)
}

async function writeCoverage(dir: string, candles: Candle[]): Promise<Coverage> {
  const body = JSON.stringify(candles)
  const sha256 = digest(body)
  await atomicWrite(join(dir, sha256 + ".json"), body)
  return {
    sha256, bars: candles.length, quoteBars: candles.filter(c => c.quoteOpen !== undefined).length,
    first: candles.length ? candles[0].time : null,
    last: candles.length ? candles[candles.length - 1].time : null,
  }
}

export async function writeDataset(root: string, info: DatasetInfo, rows: DatasetRow[]) {
  if (!rows.length || new Set(rows.map(r => r.pool.address)).size !== rows.length) throw new Error("Dataset pools must be nonempty and unique")
  const dir = join(root, "series")
  await mkdir(dir, { recursive: true })
  const pools: Entry[] = []
  for (const { historical, recent, ...meta } of rows) {
    pools.push({ ...meta, historical: await writeCoverage(dir, historical), recent: await writeCoverage(dir, recent) })
  }
  const manifest: DatasetManifest = { version: 1, source: "Data by CoinGecko API", ...info, pools }
  await atomicWrite(join(root, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n")
  return manifest
}

export async function readDatasetManifest(root: string): Promise<DatasetManifest> {
  const manifest = JSON.parse(await readFile(join(root, "manifest.json"), "utf8")) as DatasetManifest
  if (manifest?.version !== 1 || manifest.source !== "Data by CoinGecko API" || !Array.isArray(manifest.pools)
    || !manifest.pools.length || new Set(manifest.pools.map(row => row?.pool?.address)).size !== manifest.pools.length) {
    throw new Error("Invalid dataset manifest")
  }
  return manifest
}

export async function loadDataset(root: string, window: WindowName, interval?: Interval, addresses?: ReadonlySet<string>): Promise<PoolSeries[]> {
  const manifest = await readDatasetManifest(root)
  if (interval !== undefined && (!INTERVALS.includes(interval) || interval < manifest.interval
    || (interval !== manifest.interval && manifest.interval !== 60))) throw new Error("Unsupported cached dataset interval")
  const recordedAt = new Date(manifest.asOf * 1000).toISOString()
  const series: PoolSeries[] = []
  for (const row of manifest.pools) {
    if (addresses && !addresses.has(row.pool.address)) continue
    const coverage = row[window]
    if (!coverage || !/^[a-f0-9]{64}$/.test(coverage.sha256)) throw new Error("Invalid dataset digest for " + row.pool.address)
    const { value } = await loadRecordedFixture(root, {
      path: join("series", coverage.sha256 + ".json"), sha256: coverage.sha256, source: manifest.source, recordedAt,
    })
    const candles = value as Candle[]
    if (!Array.isArray(candles) || candles.length !== coverage.bars) throw new Error("Dataset coverage mismatch for " + row.pool.address)
    series.push({
      pool: row.pool,
      candles: interval === undefined || interval === manifest.interval ? candles : aggregateCandles(candles, manifest.windows[window], interval),
    })
  }
  return series
}
