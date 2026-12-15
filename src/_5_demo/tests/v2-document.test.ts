import { expect,test } from 'bun:test';
import { FORM_SCHEMA,readFormDocument,strategyPrompt,type FormDocument } from '../_9_document';
const start=1794096000,end=1796688000;
const strategy={start,end,interval:3600 as const,universe:{includeDead:false,minVolumeUsd:1200},entry:[],exit:{},
  entryFormula:'rank(volume) >= 0.8',exitFormula:'pnl_pct < -3 or bars_held > 12',initialCashUsd:2000,sizeUsd:150,sizePct:15,
  maxPositions:2,feeBps:30,slippageBps:50};
const document:FormDocument={schema:FORM_SCHEMA,start,end,filters:{includeDead:false,dexes:['orca'],age:'older',olderDays:7,liquidityBelow:90000},strategy,verify:true};
test('AI strategy JSON keeps formulas, editable pool filters, sizing and replay choice',()=>{
  const parsed=readFormDocument(JSON.parse(JSON.stringify(document)),end);
  expect(parsed).toEqual(document);
  const prompt=strategyPrompt(parsed);
  expect(prompt).toContain(FORM_SCHEMA);
  expect(prompt).toContain('Planned endpoint: POST https://api.txlab.co/solana/backtest');
  expect(prompt).toContain(JSON.stringify(document,null,2));
});
test('rejects unknown fields, invalid formula, date drift and unsupported price interval',()=>{
  expect(()=>readFormDocument({...document,strategy:{...strategy,exit:{trailingStopPct:3}}},end)).toThrow('not supported');
  expect(()=>readFormDocument({...document,strategy:{...strategy,entryFormula:'entry_price > 0'}},end)).toThrow('exit only');
  expect(()=>readFormDocument({...document,end:end-1},end)).toThrow('UTC');
  expect(()=>readFormDocument({...document,strategy:{...strategy,interval:240}},end)).toThrow('candle size');
});
test('AI can select exact token mints with filters, but cannot mix them with exact pools',()=>{
  const tokenMints=['So11111111111111111111111111111111111111112'];
  const doc={...document,filters:{...document.filters,tokenMints}};
  expect(readFormDocument(doc,end)).toEqual(doc);
  expect(strategyPrompt(doc)).toContain('exact tokenMints');
  expect(()=>readFormDocument({...doc,filters:{...doc.filters,poolAddresses:tokenMints}},end)).toThrow('not both');
  expect(()=>readFormDocument({...doc,filters:{...doc.filters,tokenMints:['zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz']}},end)).toThrow('Solana token mints');
});
