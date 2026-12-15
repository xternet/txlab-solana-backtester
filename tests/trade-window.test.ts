import {test,expect} from 'bun:test'
import {joinWindows} from '../ui/src/routes/backtester/_82_window'
const bars=(start:number,n:number)=>Array.from({length:n},(_,i)=>({time:start+i,open:2,close:2,low:1,high:3,volumeUsd:10}))
test('trade chart joins only compatible windows covering both fills',()=>{
 const a={interval:1,bars:bars(0,120)}
 const b={interval:1,bars:bars(4,120)}
 expect(joinWindows(a,b,60,64)?.bars).toEqual(bars(0,124))
 expect(joinWindows(a,{...b,interval:300},60,64)).toBeUndefined()
 expect(joinWindows(a,{...b,bars:bars(160,120)},60,180)).toBeUndefined()
 expect(joinWindows(a,b,60,200)).toBeUndefined()
})
import {tradeRange} from '../ui/src/routes/backtester/_82_window'
test('inspect opens with pan room and keeps both fills within available bars',()=>{
 for(const [n,buy,sell] of [[80,20,23],[300,0,13],[50,46,49],[12,3,7],[300,10,250]]){
   const {from,to}=tradeRange(n,buy,sell)
   expect(from).toBeGreaterThanOrEqual(0)
   expect(to).toBeLessThan(n)
   expect(from).toBeLessThanOrEqual(buy)
   expect(to).toBeGreaterThanOrEqual(sell)
   expect(to-from).toBeLessThan(n-1)
   if(buy===20){expect(from).toBeGreaterThan(0);expect(to).toBeLessThan(n-1)}
 }
})
