export const DATA = ['open','high','low','close','volume','liquidity','age','time','hour','weekday'] as const;
export const POSITION = ['entry_price','bars_held','peak_since_entry','pnl_pct'] as const;
export const OPERATIONS = ['lag','change','mean','ema','std','max','min','sum','rank','abs','crosses_above','crosses_below'] as const;
export const MAX_LOOKBACK = 256;
export const MAX_FORMULA_SIZE = 608;
const MAX_WORK = 4096;
type Kind='number'|'boolean';
type Mode='entry'|'exit';
type Meta={kind:Kind;at:number;work:number;hasRank:boolean};
export type Node = Meta & ({form:'literal';value:number|boolean}|{form:'field';name:string}|{form:'unary';op:string;one:Node}
  |{form:'binary';op:string;left:Node;right:Node}|{form:'call';name:string;args:Node[];period?:number});
type Token={text:string;at:number;type:'number'|'word'|'symbol'|'end'};
const precedence:Record<string,number>={or:1,and:2,'>':3,'>=':3,'<':3,'<=':3,'==':3,'+':4,'-':4,'*':5,'/':5};
const numbers=/^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:e[+-]?[0-9]+)?/i;
const words=/^[a-z_][a-z_0-9]*/i;
const symbols=/^(?:>=|<=|==|[<>+*/(),-])/;
const fail=(text:string,at:number):never=>{throw new Error(`${text} at column ${at+1}.`);};
function tokenize(source:string) {
  const tokens:Token[]=[];
  for (let at=0;at<source.length;) {
    if (/\s/.test(source[at])) {at++;continue;}
    const tail=source.slice(at);
    const n=numbers.exec(tail),w=words.exec(tail),s=symbols.exec(tail);
    const match=n ?? w ?? s;
    if (!match) return fail('Unexpected character',at);
    tokens.push({text:match[0],at,type:n?'number':w?'word':'symbol'});
    if (tokens.length>180) return fail('Use a simpler formula',at);
    at+=match[0].length;
  }
  tokens.push({text:'',at:source.length,type:'end'});
  return tokens;
}
function meta(kind:Kind,at:number,children:Node[],scale=1,isRank=false):Meta {
  const work=1+scale*children.reduce((sum,node)=>sum+node.work,0);
  if (work>MAX_WORK) return fail('Use a simpler formula or shorter lookbacks',at);
  return {kind,at,work,hasRank:isRank||children.some(node=>node.hasRank)};
}
function expectKind(node:Node,kind:Kind) {
  if (node.kind!==kind) fail(kind==='number'?'Expected a number':'Expected a true or false condition',node.at);
}
function call(name:Token,args:Node[]):Node {
  const word=name.text,at=name.at;
  if (!(OPERATIONS as readonly string[]).includes(word)) return fail('Unknown operation '+word,at);
  const one=word==='abs'||word==='rank',cross=word==='crosses_above'||word==='crosses_below';
  if (args.length!==(one?1:2)) return fail(word+' needs '+(one?'one input':'two inputs'),at);
  for (const arg of args) expectKind(arg,'number');
  if (one || cross) {
    if (word==='rank' && args[0].hasRank) return fail('Nested rank is not supported',at);
    return {form:'call',name:word,args,...meta(cross?'boolean':'number',at,args,cross?2:word==='rank'?12:1,word==='rank')};
  }
  const count=args[1];
  if (count.form!=='literal'||typeof count.value!=='number'||!Number.isInteger(count.value)||count.value<1||count.value>MAX_LOOKBACK)
    return fail(word+' needs a whole lookback of 1–256 bars',count.at);
  const scale=word==='lag'?1:word==='change'?2:count.value;
  return {form:'call',name:word,args,period:count.value,...meta('number',at,[args[0]],scale)};
}

export function compileFormula(source:string,mode:Mode):Node {
  if (typeof source!=='string' || source.length>MAX_FORMULA_SIZE) return fail('Use a formula under 609 characters',0);
  const tokens=tokenize(source);
  let index=0;
  const peek=()=>tokens[index];
  const next=()=>tokens[index++];
  function eat(text:string) {
    if (peek().text!==text) return false;
    index++;return true;
  }
  function close() { if (!eat(')')) fail('Expected a closing parenthesis',peek().at); }
  function atom(depth:number):Node {
    if (depth>16) return fail('Use fewer nested expressions',peek().at);
    const token=next(),word=token.text,at=token.at;
    if (word==='(') {const node=expression(1,depth+1);close();return node;}
    if (word==='not'||word==='-'||word==='+') {
      const kind=word==='not'?'boolean':'number';
      const one=expression(word==='not'?3:6,depth+1);
      expectKind(one,kind);
      return {form:'unary',op:word,one,...meta(kind,at,[one])};
    }
    if (token.type==='number') {
      const value=Number(word);
      if (!Number.isFinite(value)) return fail('Number is too large',at);
      return {form:'literal',value,...meta('number',at,[])};
    }
    if (word==='true'||word==='false') return {form:'literal',value:word==='true',...meta('boolean',at,[])};
    if (token.type!=='word') return fail('Expected an input',at);
    if (eat('(')) {
      const args:Node[]=[];
      if (!eat(')')) { do {args.push(expression(1,depth+1));} while(eat(','));close(); }
      return call(token,args);
    }
    const position=(POSITION as readonly string[]).includes(word);
    if (position && mode==='entry') return fail(word+' is available at exit only',at);
    if (!position && !(DATA as readonly string[]).includes(word)) return fail('Unknown input '+word,at);
    return {form:'field',name:word,...meta('number',at,[])};
  }
  function expression(min:number,depth:number):Node {
    let left=atom(depth);
    while (Object.hasOwn(precedence,peek().text) && precedence[peek().text]>=min) {
      const op=next(),priority=precedence[op.text];
      const kind=priority<=2?'boolean':'number';
      const right=expression(priority+1,depth+1);
      expectKind(left,kind);expectKind(right,kind);
      left={form:'binary',op:op.text,left,right,...meta(priority<=3?'boolean':'number',op.at,[left,right])};
    }
    return left;
  }
  const parsed=expression(1,0);
  if (peek().type!=='end') return fail('Unexpected token',peek().at);
  expectKind(parsed,'boolean');
  return parsed;
}
