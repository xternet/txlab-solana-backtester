import {runWithProgress} from '../_100_progress.server';
import {replayFill} from '../_90_trade_replay.server';
import {error} from '@sveltejs/kit';
import {studioEnabled} from '../_66_studio.server';
import {strategyFormRequest} from '../_17_form.server';
import {pickerRequest} from '../_30_picker.server';
import {poolWindow,tradeWindow} from '../_79_trade_window.server';
import type {RequestHandler} from './$types';

export const GET:RequestHandler=({url})=>{
  if(studioEnabled()&&url.searchParams.get('mode')==='trade')return tradeWindow(url.searchParams);
  if(studioEnabled()&&url.searchParams.get('mode')==='pool')return poolWindow(url.searchParams);
  if(!studioEnabled()||url.searchParams.get('mode')!=='picker')error(404,'The local sample works offline.');
  return pickerRequest(url.searchParams);
};
export const POST:RequestHandler=({request,url})=>{
  if(studioEnabled()&&url.searchParams.get('mode')==='fill')return replayFill(request);
  if(!studioEnabled()||url.searchParams.get('mode')!=='form')error(404,'The local sample works offline.');
  if(request.headers.get('accept')==='application/x-ndjson')return runWithProgress(request);
  return strategyFormRequest(request);
};
