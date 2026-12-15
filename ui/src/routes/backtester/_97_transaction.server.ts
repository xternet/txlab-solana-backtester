import {env} from '$env/dynamic/private';
import {json} from '@sveltejs/kit';
import {base58Bytes} from 'txlab-kit/wire';
import {createHash} from 'node:crypto';
import {FormInputError} from '../../../../src/_5_demo/_6_form';

export async function nativeRequest(input:object,signal:AbortSignal){
 if(!env.TXLAB_BACKTEST_NATIVE_REPLAY_TOKEN)throw new FormInputError('Native replay is offline.');
 const r=await fetch('https://api.txlab.co/solana/replay',{
   method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+env.TXLAB_BACKTEST_NATIVE_REPLAY_TOKEN},
   body:JSON.stringify(input),signal:AbortSignal.any([signal,AbortSignal.timeout(105000)]),redirect:'error'
 });
 if(!r.ok){
   const code=(await r.json()).error?.code;
   console.warn('SVM replay declined',r.status,code);
   throw new FormInputError(r.status===429?'SVM Replay is busy. Try again shortly.':
     r.status===400?'Invalid transaction or slot. Check the input.':
     r.status===422?'Replay could not be verified at this slot ('+String(code)+'). No portfolio change.':'SVM Replay is unavailable.');
 }
 return r.json();
}

export async function transactionReplay(body:Record<string,unknown>,signal:AbortSignal){
 const {signature,transactionBase64,slot}=body;
 const signed=signature!==undefined;
 if(signed?(!base58Bytes(signature,64)||transactionBase64!==undefined||slot!==undefined):
   (!Number.isSafeInteger(slot)||Number(slot)<1||typeof transactionBase64!=='string'||transactionBase64.length>1644||
    !transactionBase64||Buffer.from(transactionBase64,'base64').toString('base64')!==transactionBase64))
   throw new FormInputError('Provide a Solana signature or a serialized transaction and slot.');
 const data=await nativeRequest(signed?{signature}:{transactionBase64,slot},signal);
 const execution=data.execution;
 if(data.schema!=='txlab-replay/v1'||data.backend!=='svm-replay'||!execution?.status||
   !/^[a-f0-9]{64}$/.test(data.resultSha256)||(signed?
   data.signature!==signature||data.verification!=='PASS'||data.control!=='PASS':
   data.boundary?.kind!=='slot-start'||data.boundary.slot!==slot||
   data.transactionSha256!==createHash('sha256').update(Buffer.from(String(transactionBase64),'base64')).digest('hex')))
   throw new FormInputError('The receipt did not match the transaction.');
 return json({status:execution.status,fee:execution.fee,units:execution.computeUnits,hash:data.resultSha256,
   signature:data.signature,slot:data.boundary?.slot,logs:execution.logs},{headers:{'cache-control':'no-store'}});
}
