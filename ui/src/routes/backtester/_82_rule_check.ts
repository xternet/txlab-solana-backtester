import {compileFormula} from '../../../../src/_3_engine/_2_formula';
import {describeFormula} from '../../../../src/_3_engine/_2_formula/_3_describe';

export function check(sample:boolean,text:string,mode:'entry'|'exit') {
    if(!sample&&/\bliquidity\b/.test(text))return {error:'Historical liquidity is unavailable in Studio.',reading:''};
    try { return {error:'',reading:describeFormula(compileFormula(text,mode))}; }
    catch (issue) { return {error:issue instanceof Error?issue.message:'Enter a true or false formula.',reading:''}; }
  }
