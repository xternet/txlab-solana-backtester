import {test,expect} from 'bun:test'
import {readProgress} from '../ui/src/routes/backtester/_1_candle_response'

function stream(body:string){
  const bytes=new TextEncoder().encode(body)
  return new Response(new ReadableStream({
    start(c){for(const b of bytes)c.enqueue(Uint8Array.of(b));c.close()}
  }),{headers:{'content-type':'application/x-ndjson'}})
}

test('split progress updates and UTF-8 report bytes arrive intact',async()=>{
  const text=JSON.stringify({name:'Δ trade'})
  const size=new TextEncoder().encode(text).length
  const labels:string[]=[]
  const result=await readProgress(stream('{"percent":10}\n{"percent":75}\n'+JSON.stringify({bytes:size})+'\n'+text),s=>labels.push(s))
  expect(result).toEqual({name:'Δ trade'})
  expect(labels[0]).toBe('Loading pools · 8%')
  expect(labels[1]).toBe('Simulating · 60%')
  expect(labels.at(-1)).toBe('Loading report · 100%')
})
test('truncated reports never become successful runs',async()=>{
  await expect(readProgress(stream('{"bytes":20}\n{}'),()=>{})).rejects.toThrow('interrupted')
})
