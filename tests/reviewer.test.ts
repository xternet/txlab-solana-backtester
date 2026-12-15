import {expect, test} from 'bun:test'
import {audit} from '../examples/verify/_1_audit'
import {market} from '../examples/market/_1_market'

test('the same entry and exit flip sign after adverse fills and fees',()=>{
  const result=audit()
  expect(result.grossUsd).toBeCloseTo(1,10)
  const actualBuy=100*1.01, actualSell=101*.99
  const sold=100/(1+.003)/actualBuy*actualSell
  expect(result.netUsd).toBeCloseTo(sold-sold*.003-100,10)
  expect(result.netUsd).toBeLessThan(0)
  expect(result.fills.map(row=>row.time)).toEqual([7200,10800])
  expect(result.expiredOnGap).toBe(1)
})

test('one CoinGecko hourly request produces a dated run and rejects partial history',async()=>{
  const end=Date.UTC(2026,11,6)/1000
  const rows=Array.from({length:48},(_,i)=>[end-(i+1)*3600,100,102,99,101,200])
  const calls:string[]=[]
  const source={async get(path:string,query?:Record<string,unknown>){
    calls.push(path)
    expect(query).toMatchObject({currency:'usd',before_timestamp:end-1,aggregate:1,limit:48,token:'So11111111111111111111111111111111111111112'})
    return {data:{attributes:{ohlcv_list:rows}}}
  }}
  const report=await market(source,end)
  expect(calls).toEqual(['/onchain/networks/solana/pools/'+report.pool+'/ohlcv/hour'])
  expect(report.bars).toBe(rows.length)
  expect(report.start).toBe(end-48*3600)
  rows.pop()
  await expect(market(source,end)).rejects.toThrow('48')
})
