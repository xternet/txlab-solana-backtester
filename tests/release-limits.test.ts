import {test, expect} from 'bun:test';
import {Database} from 'bun:sqlite';
import {canRefine, allowance, reserve} from '../ui/src/routes/backtester/_78_limits';
import {screen} from '../ui/src/routes/backtester/_71_assets.server';

test('Precise requires one explicit asset, never a dynamic basket',()=>{
  expect(canRefine(false,1)).toBe(true);
  for(const size of [0,2,100])expect(canRefine(false,size)).toBe(false);
  expect(canRefine(true,1)).toBe(false);
});

test('both detail stages share UTC pool and global caps, including concurrent reservations',()=>{
  const db=new Database(':memory:');
  try{
    expect(allowance(db,0,'a')).toBe(10);
    for(const pool of ['a','b','c','d','e']){
      reserve(db,0,pool,5);
      reserve(db,0,pool,4);
      expect(()=>reserve(db,0,pool,2)).toThrow();
      expect(allowance(db,0,pool)).toBe(1);
      reserve(db,0,pool,1);
      expect(()=>reserve(db,0,pool,1)).toThrow();
    }
    expect(allowance(db,0,'other')).toBe(0);
    expect(()=>reserve(db,0,'other',1)).toThrow();
    expect(allowance(db,1,'a')).toBe(10);
    for(const count of [0,-1,1.5,6])expect(()=>reserve(db,1,'a',count)).toThrow();
  }finally{db.close()}
});

test('Pump graduates use the dated transition, including inactive, independent of sector',async()=>{
  const db=new Database(':memory:');
  try{
    db.exec(`ATTACH ':memory:' AS tags;
      CREATE TABLE markets(pool,mint,created,symbol,listing);
      CREATE TABLE tags.facts(pool,mint,kind,sector,platform,graduated);
      CREATE TABLE tags.volumes(pool,mint,history);
      CREATE TABLE tags.volume_version(cutoff);
      INSERT INTO tags.volume_version VALUES(432000);
      INSERT INTO markets VALUES('a','1',86400,'one','inactive'),('b','2',86400,'two','active'),('c','3',86400,'three','active'),('d','4',86400,'four','active');
      INSERT INTO tags.facts VALUES('a','1','Unknown','Unknown','Pump.fun',172800),('b','2','Unknown','Meme','Pump.fun',259200),('c','3','Unknown','Meme','Pump.fun',null),('d','4','Unknown','Meme','Other',90000);
      INSERT INTO tags.volumes SELECT pool,mint,zeroblob(0) FROM markets;`);
    const rule={categories:['Pump post-grad'],age:'',search:'',except:[],minimum:0,percent:0};
    const select=async(end:number)=>(await screen(db,432000,86400,end,rule)).matches.map(m=>m.pool);
    expect(await select(345600)).toEqual(['a','b']);
    expect(await select(259200)).toEqual(['a']);
    expect(await select(172800)).toEqual([]);
  }finally{db.close()}
});
