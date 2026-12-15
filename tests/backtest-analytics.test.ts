import {expect,test} from 'bun:test';
import {periods,ratios,drawdowns,stats} from '../ui/src/routes/backtester/_44_analytics';
const day=86400,start=Date.UTC(2026,0,30)/1000;
const run={start,end:start+3*day,initialCashUsd:100,finalEquityUsd:99,maxDrawdownPct:10,
 equity:[100,110,99,99].map((equityUsd,i)=>({time:start+i*day,equityUsd,drawdownPct:i>1?10:0}))};
test('UTC period returns compound across weekend and month boundaries',()=>{
 const daily=periods(run,'Daily');
 expect(daily.map(d=>Math.round(d.pct!))).toEqual([10,-10,0]);
 expect(periods(run,'Weekly')).toHaveLength(1);
 expect(periods(run,'Monthly')[0].pct).toBeCloseTo(-1);
 expect(periods(run,'Monthly')[1].pct).toBe(0);
 expect(ratios(run).sortino).toBeCloseTo(0);
 expect(ratios(run).calmar).toBeCloseTo((Math.pow(.99,365/3)-1)/.1);
 expect(drawdowns(run)[0]).toMatchObject({peak:start+day,trough:start+2*day,recovery:null,depth:10});
});
test('short history has no ratios and excludes incomplete days from Sortino',()=>{
 const partial={...run,start:start+3600};
 expect(ratios(partial).sortino).toBeNull();
 expect(ratios({...run,end:start+day,equity:run.equity.slice(0,2)}).calmar).toBeNull();
});
test('closed trades only for win rate, open marks included in net P&L',()=>{
 const entry={id:'a',pool:'a',side:'buy' as const,time:start,priceUsd:10,referencePriceUsd:9,quantity:2,feeUsd:1,cashDeltaUsd:-21};
 const trade={id:'1',pool:'a',entry,exit:null,exitReason:null,pnlUsd:-2,pnlPct:-10};
 const summary=stats([trade,{...trade,pnlUsd:4,exit:{...entry,side:'sell',time:start+60}}]);
 expect(summary).toMatchObject({net:2,closed:1,wins:1,fees:3,slippage:6,hold:60,expectancy:4});
});

import {matrix} from '../ui/src/routes/backtester/_47_matrix';
test('annual return compounds partial months and medians exclude partial periods',()=>{
 const m=matrix(run,'Monthly');
 expect(m.rows[0].cells[0]?.pct).toBeCloseTo(-1);
 expect(m.rows[0].cells[12]?.pct).toBeCloseTo(-1);
 expect(m.rows[0].cells[12]?.partial).toBe(true);
 expect(m.medians.every(n=>n===null)).toBe(true);
 const d=matrix(run,'Daily');
 expect(d.rows[0].cells[4]?.pct).toBeCloseTo(10);
 expect(d.medians[5]).toBeCloseTo(-10);
 expect(d.medians[7]).toBeNull();
 expect(matrix(run,'Weekly').rows[0].cells[3]?.pct).toBeCloseTo(-1);
});
test('leap years, full-year medians and a partial last year',()=>{
 const start=Date.UTC(2024,0,1)/1000,end=Date.UTC(2026,1,1)/1000;
 const m=matrix({...run,start,end,equity:[{time:start,equityUsd:100,drawdownPct:0},{time:Date.UTC(2025,0,1)/1000,equityUsd:120,drawdownPct:0},{time:Date.UTC(2026,0,1)/1000,equityUsd:132,drawdownPct:0}]},'Monthly');
 expect(m.rows).toHaveLength(3);
 expect(m.medians[12]).toBeCloseTo(15);
 expect(m.rows[2].cells[12]?.partial).toBe(true);
});

import {entryHours} from '../ui/src/routes/backtester/_47_matrix';
test('entry summaries weight closed trades individually across days and hours',()=>{
 const monday=Date.UTC(2026,0,5)/1000;
 const closed=(hours:number,pnlPct:number)=>({entry:{time:monday+hours*3600},exit:{time:monday+(hours+1)*3600},pnlPct,pnlUsd:pnlPct*2});
 const grid=entryHours([closed(0,1),closed(168,2),closed(1,9),closed(24,-6),{...closed(0,500),exit:null}]);
 expect(grid.days[0]).toEqual({avg:4,median:2,count:3,net:24});
 expect(grid.hours[0]).toEqual({avg:-1,median:1,count:3,net:-6});
 expect(grid.all).toEqual({avg:1.5,median:1.5,count:4,net:12});
 expect(grid.hours[2].avg).toBeNull();
});

import {byToken,returnDistribution} from '../ui/src/routes/backtester/_44_analytics';
test('asset returns weight net P&L by total entry cash across pools, including open marks',()=>{
 const entry={id:'a',pool:'a',side:'buy' as const,time:start,priceUsd:10,referencePriceUsd:9,quantity:2,feeUsd:1,cashDeltaUsd:-21};
 const trade={id:'1',pool:'a',entry,exit:null,exitReason:null,pnlUsd:-2,pnlPct:-2/21*100};
 const groups=byToken([trade,{...trade,id:'2',pool:'b',entry:{...entry,pool:'b',cashDeltaUsd:-79},pnlUsd:12,exit:{...entry,pool:'b',side:'sell',time:start+60}}],
   new Map(['a','b'].map(pool=>[pool,{baseMint:'same'}])));
 expect(groups).toHaveLength(1);
 expect(groups[0]).toMatchObject({returnPct:10,count:2,winRate:100});
 expect(byToken([trade],new Map())[0].winRate).toBeNull();
});
test('asset distribution spans both tails and separates gains over 100%',()=>{
 const groups=[-96,-20,0,45,95,160,287].map(returnPct=>({returnPct}));
 const {ticks,project,bins,fit}=returnDistribution(groups);
 expect(ticks[0]).toBeLessThanOrEqual(-96);
 expect(ticks.at(-1)!).toBeGreaterThanOrEqual(287);
 expect(ticks).toContain(0);
 expect(project(287)).toBeGreaterThan(project(160));
 expect(bins.flat()).toEqual(groups);
 expect(bins.find(b=>b.includes(groups[6]))).toEqual([groups[6]]);
 expect(fit.every(y=>Number.isFinite(y)&&y>=0&&y<=groups.length)).toBe(true);
 expect(Math.max(...fit)).toBeGreaterThan(0);
});

test('the normal fit centers on mean return and skips zero variance',()=>{
 const groups=[-40,0,40].map(returnPct=>({returnPct}));
 const {fit,project}=returnDistribution(groups);
 expect(fit[80]).toBe(Math.max(...fit));
 expect(project(0)).toBe(50);
 expect(fit[40]).toBeCloseTo(fit[120]);
 expect(returnDistribution([{returnPct:300},{returnPct:300}]).fit).toEqual([]);
 expect(returnDistribution([{returnPct:0}]).project(0)).toBe(50);
});

import {axisLabel} from '../ui/src/routes/backtester/_86_axis';
test('equity axis fits compact signed values through unit boundaries',()=>{
 const values=[0,.01,1.23,9.999,99.9,100,250.1,999,999.99,1200,25000,999000,999999,-1250000];
 expect(values.map(v=>axisLabel(v,false))).toEqual(['$0','$0.01','$1.23','$10','$99.9','$100','$250','$999','$1k','$1.2k','$25k','$999k','$1M','−$1.3M']);
 expect(axisLabel(-.001,false)).toBe('$0');
 expect(axisLabel(-.15,true)).toBe('−0.15%');
 for(const n of values)for(const pct of [true,false])expect(axisLabel(n,pct).length).toBeLessThanOrEqual(6);
});

import {autoLog} from '../ui/src/routes/backtester/_86_axis';
test('log scale follows the displayed equity range, including intermediate benchmark spikes',()=>{
 const equity=[1000,950,1010];
 expect(autoLog(equity)).toBe(false);
 expect(autoLog(equity,[1000,281000,1878.5])).toBe(true);
 expect(autoLog([1000,100,900])).toBe(true);
 expect(autoLog([1000,0,500])).toBe(false);
});

import {basketRule,ageMatches} from '../src/_5_demo/_6_form';
test('typed basket limits use historical age and custom volume percent',()=>{
 const rule={categories:['Launchpad'],age:'<=12h',percent:7.5,minimum:0,search:'',except:[]};
 expect(basketRule(rule)).toEqual(rule);
 const m={created:start};
 for(const [age,limit] of [['<=12h',43200],['>=45d',45*day],['week',7*day],['older',30*day]] as const){
  expect(ageMatches(m,start-1,age)).toBe(false);
  expect(ageMatches(m,start+limit,age)).toBe(true);
  expect(ageMatches(m,start+limit+1,age)).toBe(age==='older'||age.startsWith('>='));
  expect(ageMatches(m,start+limit-1,age)).toBe(age!=='older'&&!age.startsWith('>='));
 }
 for(const age of ['<=0h','>=5x','-1d'])expect(()=>basketRule({...rule,age})).toThrow();
 for(const percent of [-1,101,NaN])expect(()=>basketRule({...rule,percent})).toThrow();
});
