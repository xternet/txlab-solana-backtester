import type { Node } from './_0_parse';

const fields:Record<string,string>={open:'open',high:'high',low:'low',close:'close',volume:'volume',liquidity:'liquidity',age:'pool age',
  time:'candle time',hour:'UTC hour',weekday:'UTC weekday',entry_price:'entry price',bars_held:'time held',peak_since_entry:'the peak since entry',pnl_pct:'return'};
const operators:Record<string,string>={or:' or ',and:' and ','>':' is above ','>=':' is at least ','<':' is below ','<=':' is at most ',
  '==':' equals ','+':' plus ','-':' minus ','*':' times ','/':' divided by '};
const precedence:Record<string,number>={or:1,and:2,'>':3,'>=':3,'<':3,'<=':3,'==':3,'+':4,'-':4,'*':5,'/':5};
const rolling:Record<string,string>={mean:'average',ema:'exponential moving average',std:'standard deviation',sum:'sum'};
const utc=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',
  second:'2-digit',timeZone:'UTC'});
const number=(n:number)=>String(n).replace(/^-/,'−');

function literal(node:Node):number|undefined {
  if(node.form==='literal' && typeof node.value==='number') return node.value;
  if(node.form==='unary' && node.kind==='number') {
    const n=literal(node.one);
    if(n!==undefined) return node.op==='-'?-n:n;
  }
  return undefined;
}
function comparisonValue(node:Node,other:Node) {
  const n=literal(node);
  if(n===undefined) return describe(node,4);
  if(other.form==='field') {
    if(other.name==='pnl_pct') return number(n)+'%';
    if(other.name==='bars_held') return number(n)+(n===1?' candle':' candles');
    if(other.name==='age') return number(n)+(n===1?' day':' days');
    if(other.name==='time' && Number.isFinite(new Date(n*1000).getTime())) return utc.format(n*1000)+' UTC';
  }
  if(other.form==='call' && other.name==='change') return number(n)+'%';
  return number(n);
}

function describe(node:Node,minimum=0):string {
  switch(node.form) {
    case 'literal':return typeof node.value==='number'?number(node.value):node.value?'always true':'never true';
    case 'field':return fields[node.name];
    case 'unary':return node.op==='not'?`not (${describe(node.one)})`:node.op==='-'?'negative '+describe(node.one,6):describe(node.one,6);
    case 'binary': {
      const level=precedence[node.op];
      const body=level===3
        ? comparisonValue(node.left,node.right)+operators[node.op]+comparisonValue(node.right,node.left)
        : describe(node.left,level)+operators[node.op]+describe(node.right,level+Number(level>=4));
      return level<minimum?'('+body+')':body;
    }
    case 'call': {
      const first=node.args[0],x=describe(first,6),n=node.period;
      if(node.name==='abs') return 'the absolute value of '+x;
      if(node.name==='rank') return 'the universe rank of '+x;
      if(node.name==='crosses_above'||node.name==='crosses_below') return x+' crosses '+(node.name==='crosses_above'?'above':'below')+' '+describe(node.args[1]);
      if(n===undefined) throw new Error('Missing formula period');
      if(node.name==='lag') return `${x} from ${n} ${n===1?'candle':'candles'} ago`;
      if(node.name==='change') return `the ${n}-candle change in ${x}`;
      if(node.name==='max'||node.name==='min') {
        const name=node.name==='max'?'highest':'lowest';
        if(first.form==='call' && first.name==='lag' && first.period===1) return `the ${name} ${describe(first.args[0],6)} of the previous ${n} ${n===1?'candle':'candles'}`;
        return `the ${name} ${x} over ${n} ${n===1?'candle':'candles'}`;
      }
      return `the ${n}-candle ${rolling[node.name]} of ${x}`;
    }
  }
}

export function describeFormula(node:Node):string {
  const text=describe(node);
  return text[0].toUpperCase()+text.slice(1)+'.';
}
