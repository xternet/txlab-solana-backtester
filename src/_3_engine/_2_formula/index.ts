import type { Rule,StrategySpec } from '../../_1_contract';
export { compileFormula,DATA,POSITION,OPERATIONS,MAX_LOOKBACK,MAX_FORMULA_SIZE,type Node } from './_0_parse';
export { createFormulaEvaluator,type FormulaContext } from './_1_evaluate';

const ruleText=(rule:Rule)=>{
  const fields={closeUsd:'close',volumeUsd:'volume',liquidityUsd:'liquidity',returnPct:`change(close, ${rule.lookbackBars})`};
  return fields[rule.field]+' '+rule.op+' '+rule.value;
};
export function legacyEntryFormula(rules:Rule[]) { return rules.length?rules.map(ruleText).join(' and '):'true'; }
export function legacyExitFormula(exit:StrategySpec['exit']) {
  const checks:string[]=[];
  if (exit.stopLossPct!==undefined) checks.push('pnl_pct <= '+(-exit.stopLossPct));
  if (exit.takeProfitPct!==undefined) checks.push('pnl_pct >= '+exit.takeProfitPct);
  if (exit.maxHoldBars!==undefined) checks.push('bars_held >= '+exit.maxHoldBars);
  if (exit.rules?.length) checks.push('('+legacyEntryFormula(exit.rules)+')');
  return checks.length?checks.join(' or '):'false';
}
