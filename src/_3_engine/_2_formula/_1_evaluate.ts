import type { Node } from './_0_parse';

type Value=number|boolean|undefined;
export type FormulaContext={interval:number;pools:(time:number)=>readonly string[];
  read:(name:string,address:string,time:number,asOf:number)=>number|undefined};
const finite=(n:number)=>Number.isFinite(n)?n:undefined;

export function createFormulaEvaluator(context:FormulaContext) {
  let ranks=new WeakMap<Node,Map<number,Map<string,number>>>();
  function rank(node:Node,arg:Node,address:string,time:number) {
    let periods=ranks.get(node);
    if (!periods) {periods=new Map();ranks.set(node,periods);}
    let ranked=periods.get(time);
    if (!ranked) {
      const rows=context.pools(time).flatMap(pool=>{
        const value=evaluate(arg,pool,time,time);
        return typeof value==='number'?[{pool,value}]:[];
      }).sort((a,b)=>a.value-b.value);
      ranked=new Map();
      for (let i=0;i<rows.length;) {
        let next=i+1;
        while(next<rows.length && rows[next].value===rows[i].value) next++;
        const percentile=rows.length===1?1:(i+next-1)/2/(rows.length-1);
        for (let j=i;j<next;j++) ranked.set(rows[j].pool,percentile);
        i=next;
      }
      periods.set(time,ranked);
    }
    return ranked.get(address);
  }
  function evaluate(node:Node,address:string,time:number,asOf:number):Value {
    const value=(input:Node, offset=0)=>evaluate(input,address,time-offset*context.interval,asOf);
    const num=(input:Node,offset=0):number|undefined=>{
      const got=value(input,offset);return typeof got==='number'?got:undefined;
    };
    if (time>asOf) throw new Error('Formula cannot read future data');
    switch (node.form) {
      case 'literal':return node.value;
      case 'field':return context.read(node.name,address,time,asOf);
      case 'unary': {
        const tested=value(node.one);
        if (typeof tested==='boolean') return !tested;
        if (typeof tested==='number') return node.op==='-'?-tested:tested;
        return undefined;
      }
      case 'binary': {
        const a=value(node.left);
        if (node.op==='and' && a!==true) return a===false?false:value(node.right)===false?false:undefined;
        if (node.op==='or' && a!==false) return a===true?true:value(node.right)===true?true:undefined;
        const b=value(node.right);
        if (node.op==='or'||node.op==='and') return b;
        if (typeof a!=='number'||typeof b!=='number') return undefined;
        switch (node.op) {
          case '+':return finite(a+b);
          case '-':return finite(a-b);
          case '*':return finite(a*b);
          case '/':return b!==0?finite(a/b):undefined;
          case '>':return a>b;
          case '>=':return a>=b;
          case '<':return a<b;
          case '<=':return a<=b;
          case '==':return a===b;
          default:throw new Error('Unknown formula operator');
        }
      }
      case 'call': {
        const arg=node.args[0];
        if (node.name==='rank') return rank(node,arg,address,time);
        if (node.name==='abs') {const a=num(arg);return a===undefined?undefined:Math.abs(a);}
        if (node.name==='crosses_above'||node.name==='crosses_below') {
          const a=num(arg), b=num(node.args[1]), priorA=num(arg,1), priorB=num(node.args[1],1);
          if (a===undefined||b===undefined||priorA===undefined||priorB===undefined) return undefined;
          return node.name==='crosses_above'?a>b&&priorA<=priorB:a<b&&priorA>=priorB;
        }
        const period=node.period;
        if (period===undefined) throw new Error('Missing formula period');
        if (node.name==='lag') return num(arg,period);
        if (node.name==='change') {
          const current=num(arg), prior=num(arg,period);
          return current===undefined||prior===undefined||prior===0?undefined:finite(100*(current/prior-1));
        }
        const window:number[]=[];
        for(let i=period-1;i>=0;i--) {
          const n=num(arg,i);
          if(n===undefined) return undefined;
          window.push(n);
        }
        const sum=window.reduce((total,n)=>total+n,0),mean=sum/period;
        switch (node.name) {
          case 'sum':return finite(sum);
          case 'mean':return finite(mean);
          case 'min':return Math.min(...window);
          case 'max':return Math.max(...window);
          case 'std':return finite(Math.sqrt(window.reduce((total,n)=>total+(n-mean)**2,0)/period));
          case 'ema':return finite(window.slice(1).reduce((ema,n)=>ema+2/(period+1)*(n-ema),window[0]));
          default:throw new Error('Unknown formula operation');
        }
      }
    }
  }
  return {
    test:(node:Node,address:string,time:number)=>evaluate(node,address,time,time)===true,
    releaseRanks:()=>{ranks=new WeakMap();},
  };
}
