<script module lang="ts">
import {getContext,setContext,untrack} from 'svelte';

const context=Symbol('backtester session');
const prefix='txlab:backtest:v1:';
export const cache=$state({warning:''});
function failed(error:unknown){
  console.error('Backtester session storage',error);
  cache.warning='Could not save or restore all backtests on this device.';
}
export function read<T>(key:string):T|undefined{
  try {
    const raw=sessionStorage.getItem(prefix+key);
    if(raw!==null)return JSON.parse(raw);
  }catch(error){failed(error)}
}
export function write(key:string,value:unknown){
  try{sessionStorage.setItem(prefix+key,JSON.stringify(value))}
  catch(error){failed(error)}
}
export function realSettings(base:string){
  const settings:Record<string,unknown>={};
  for(const key of ['inputs','settings','timing','builder','assets']){
    const value=read(base+'real:'+key);
    if(value!==undefined)settings['real:'+key]=value;
  }
  settings.realRun=read(base+'realRun');
  return settings;
}
export function clearRun(key:string){
  try{
    for(const k of Object.keys(sessionStorage))if(k.startsWith(prefix+key))sessionStorage.removeItem(k);
  }catch(error){failed(error)}
}
export function getBase(){return getContext<string>(context)}
export function scope(key:string){
  const base=getContext<string|undefined>(context);
  const path=(base===undefined?'':base)+key+':';
  setContext(context,path);
  return path;
}
export function remember<T>(key:string,get:()=>T,restore:(value:T)=>void){
  const base=getContext<string|undefined>(context);
  if(!base)return;
  const saved=read<T>(base+key);
  if(saved!==undefined)untrack(()=>restore(saved));
  $effect(()=>write(base+key,get()));
}

// Keep report bodies out of the strategy history menu and sessionStorage.
export type SavedStrategy={id:string;name:string;alias:string;time:number};
function openReports(){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open('txlab-backtester-results',2);
    req.onupgradeneeded=event=>{
      if(event.oldVersion===0)req.result.createObjectStore('reports');
      req.result.createObjectStore('history',{keyPath:'id'});
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
async function reportsTransaction<T>(stores:string[],mode:IDBTransactionMode,run:(tx:IDBTransaction)=>IDBRequest<T>){
  const db=await openReports();
  try{
    const tx=db.transaction(stores,mode);
    const request=run(tx);
    return await new Promise<T>((resolve,reject)=>{
      tx.oncomplete=()=>resolve(request.result);
      tx.onabort=()=>reject(tx.error);
    });
  }finally{db.close()}
}
export async function saveReport(key:string,report:unknown,name:string,alias:string){
  try{
    const id=read<string>(key+'report')??crypto.getRandomValues(new Uint32Array(4)).join('-');
    const time=Date.now();
    await reportsTransaction(['reports','history'],'readwrite',tx=>{
      tx.objectStore('reports').put({time,report},id);
      return tx.objectStore('history').put({id,time,name,alias});
    });
    write(key+'report',id);
  }catch(error){failed(error)}
}
export async function importSaved(open:Pick<SavedStrategy,'id'|'name'|'alias'>[]){
  if(!open.length)return;
  try{
    await reportsTransaction(['reports','history'],'readwrite',tx=>{
      const history=tx.objectStore('history');
      for(const row of open){
        const known=history.getKey(row.id);
        known.onsuccess=()=>{
          if(known.result!==undefined)return;
          const report=tx.objectStore('reports').getKey(row.id);
          report.onsuccess=()=>{if(report.result!==undefined)history.put({...row,time:0})};
        };
      }
      return history.count();
    });
  }catch(error){failed(error)}
}
export async function savedStrategies():Promise<SavedStrategy[]>{
  try{
    const rows=await reportsTransaction(['history'],'readonly',tx=>tx.objectStore('history').getAll());
    return rows.sort((a,b)=>b.time-a.time);
  }catch(error){failed(error);return []}
}
export async function renameSaved(key:string,alias:string){
  const id=read<string>(key+'report');
  if(!id)return;
  try{
    await reportsTransaction(['history'],'readwrite',tx=>{
      const history=tx.objectStore('history'),req=history.get(id);
      req.onsuccess=()=>{if(req.result)history.put({...req.result,alias})};
      return req;
    });
  }catch(error){failed(error)}
}
export async function loadSaved(id:string){
  try{
    const row=await reportsTransaction(['reports'],'readonly',tx=>tx.objectStore('reports').get(id));
    if(!row)cache.warning='Saved result is unavailable. Run the strategy again.';
    return row?.report as unknown;
  }catch(error){failed(error)}
}
export function loadReport(key:string){
  const id=read<string>(key+'report');
  if(id)return loadSaved(id);
}
</script>
