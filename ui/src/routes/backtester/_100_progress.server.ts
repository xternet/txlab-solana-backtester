import {strategyFormRequest} from './_17_form.server';

export function runWithProgress(request:Request){
  let closed=false;
  const encoder=new TextEncoder();
  const stream=new ReadableStream<Uint8Array>({
    async start(controller){
      function send(data:unknown){
        request.signal.throwIfAborted();
        if(closed)throw new Error('Backtest client disconnected');
        controller.enqueue(encoder.encode(JSON.stringify(data)+'\n'));
      }
      try {
        send({percent:0});
        const response=await strategyFormRequest(request,percent=>send({percent}));
        if(!response.ok){
          const {message}=await response.json();
          send({message});
        }else{
          const bytes=new Uint8Array(await response.arrayBuffer());
          send({bytes:bytes.length});
          controller.enqueue(bytes);
        }
        controller.close();
      }catch(issue){
        console.warn('Backtest delivery stopped',issue instanceof Error?issue.message:'Unknown failure');
        if(!closed)controller.error(issue);
      }
    },
    cancel(){closed=true}
  });
  return new Response(stream,{headers:{'content-type':'application/x-ndjson','cache-control':'no-store, no-transform','x-accel-buffering':'no'}});
}
