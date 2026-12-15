export class BacktesterUnavailable extends Error {}

export async function readBacktestJson(response:Response) {
  const type=response.headers.get('content-type');
  if(type?.includes('application/json')){
    try {
      return await response.json();
    } catch(issue) {
      if(issue instanceof Error && issue.name==='AbortError')throw issue;
      console.warn('Invalid backtester response',response.status,issue);
    }
  } else console.warn('Unexpected backtester response',response.status,type);
  if(response.status===429)throw new Error('Too many requests. Try again shortly.');
  if(response.status===504||response.status===408)throw new BacktesterUnavailable('Backtest request timed out.');
  if(response.status>=500)throw new BacktesterUnavailable('Backtester temporarily unavailable.');
  throw new BacktesterUnavailable('Report interrupted. Check your connection and run again.');
}

export async function readProgress(response:Response,update:(value:string)=>void){
  if(!response.body||!response.headers.get('content-type')?.includes('application/x-ndjson'))
    return readBacktestJson(response);
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let prefix='',size=0,received=0;
  const parts:Uint8Array[]=[];
  for(;;){
    const chunk=await reader.read();
    if(chunk.done)break;
    let bytes=chunk.value;
    while(!size&&bytes.length){
      const newline=bytes.indexOf(10);
      if(newline<0){prefix+=decoder.decode(bytes,{stream:true});break}
      const event=JSON.parse(prefix+decoder.decode(bytes.subarray(0,newline)));
      bytes=bytes.subarray(newline+1);
      prefix='';
      if(event.message)throw new BacktesterUnavailable(event.message);
      if(event.bytes)size=event.bytes;
      else update((event.percent<50?'Loading pools':'Simulating')+' · '+Math.floor(event.percent*0.8)+'%');
    }
    if(size){
      parts.push(bytes);
      received+=bytes.length;
      update('Loading report · '+Math.floor(80+20*received/size)+'%');
    }
  }
  if(!size||received!==size)throw new BacktesterUnavailable('Report download interrupted. Run the backtest again.');
  return new Response(new Blob(parts as BlobPart[])).json();
}
