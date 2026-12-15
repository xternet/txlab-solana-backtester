import type { Trade } from '../../_1_contract';
import type { Node } from './_0_parse';

type Reason=NonNullable<Trade['exitReason']>;
const reversed:Record<string,string>={'>':'<','>=':'<=','<':'>','<=':'>=','==':'=='};

function bound(node:Node):number|undefined {
  if (node.form==='literal' && typeof node.value==='number') return node.value;
  if (node.form==='unary' && node.kind==='number') {
    const n=bound(node.one);
    if (n!==undefined) return node.op==='-'?-n:n;
  }
  return undefined;
}
function directReason(node:Node):Reason {
  if (node.form!=='binary' || !Object.hasOwn(reversed,node.op)) return 'signal';
  const left=node.left.form==='field' && ['pnl_pct','bars_held'].includes(node.left.name);
  const variable=left?node.left:node.right;
  const threshold=bound(left?node.right:node.left);
  const op=left?node.op:reversed[node.op];
  if (variable.form!=='field' || threshold===undefined) return 'signal';
  if (variable.name==='pnl_pct') {
    if (threshold<0 && (op==='<' || op==='<=')) return 'stopLoss';
    if (threshold>0 && (op==='>' || op==='>=')) return 'takeProfit';
  }
  if (variable.name==='bars_held' && Number.isInteger(threshold) && threshold>=0 && ['>','>=','=='].includes(op)) return 'timeStop';
  return 'signal';
}

// Keep author order and OR short-circuiting. Compound and negated signals retain their generic reason.
export function exitBranches(node:Node):{node:Node;reason:Reason}[] {
  if (node.form==='binary' && node.op==='or') return [...exitBranches(node.left),...exitBranches(node.right)];
  return [{node,reason:directReason(node)}];
}
