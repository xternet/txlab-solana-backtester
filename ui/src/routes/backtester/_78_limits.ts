import type {Database} from 'bun:sqlite';
import {FormInputError} from '../../../../src/_5_demo/_6_form';

export const canRefine=(ranked:boolean,explicit:number)=>!ranked&&explicit===1;
export const singleMessage='Precise needs one manually selected pool. Use Standard for baskets.';
export const budgetMessage='This history exceeds the remaining daily limit. Shorten the period or use Standard.';

export function allowance(db:Database,day:number,pool:string){
  db.exec('CREATE TABLE IF NOT EXISTS pages (day INTEGER, pool TEXT, n INTEGER, PRIMARY KEY(day,pool))');
  const row=db.query('SELECT total(n) AS used,total(n) FILTER (WHERE pool=?) AS own FROM pages WHERE day=?')
    .get(pool,day) as {used:number;own:number};
  return Math.min(10-row.own,50-row.used);
}

// Claim before making any calls, including failures. Both stages and all visitors
// share this database. Concurrent confirmations cannot reuse a stale preview.
export function reserve(db:Database,day:number,pool:string,count:number){
  if(!Number.isSafeInteger(count)||count<1||count>5)throw new FormInputError('Invalid history batch.');
  db.transaction(()=>{
    if(count>allowance(db,day,pool))throw new FormInputError(budgetMessage);
    db.query('INSERT INTO pages VALUES(?,?,?) ON CONFLICT(day,pool) DO UPDATE SET n=n+excluded.n').run(day,pool,count);
  }).immediate();
}
