type Block={slot:number;blockTime:number;parentSlot:number;previousBlockhash:string;blockhash:string};
async function block(slot:number,signal:AbortSignal):Promise<Block>{
 const r=await fetch('https://api.txlab.co/v1/history/query',{method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({schema:'txlab-history/v1',network:'mainnet-beta',requestId:'replay-block',op:'block',params:{slot,view:'metadata'}}),
   signal:AbortSignal.any([signal,AbortSignal.timeout(8000)]),redirect:'error'});
 if(!r.ok)throw Error('Block lookup returned '+r.status);
 const item=(await r.json()).observations[0];
 const data=JSON.parse(Buffer.from(item.rawBase64,'base64').toString()).result;
 if(item.slot!==slot||!Number.isSafeInteger(data?.blockTime)||!(data.parentSlot<slot)||!data.blockhash)throw Error('Missing finalized block '+slot);
 return {...data,slot};
}
// Interpolate from a finalized checkpoint, then prove the first block in this second.
export async function firstSlot(time:number,signal:AbortSignal){
 let a=await block(451500016,signal);
 let next=a.slot+Math.round((time-a.blockTime)/.32);
 for(let i=0;i<16;i++){
   const b=await block(next,signal);
   if(b.blockTime===time){
     const parent=await block(b.parentSlot,signal);
     if(parent.blockhash!==b.previousBlockhash)throw Error('Disconnected parent');
     if(parent.blockTime<time)return b.slot;
     next=parent.slot;
   }else{
     const slope=(b.slot-a.slot)/(b.blockTime-a.blockTime);
     next=b.slot+Math.round((time-b.blockTime)*(slope>1&&slope<6?slope:2.5));
   }
   a=b;
 }
 throw Error('Could not resolve a finalized slot');
}
