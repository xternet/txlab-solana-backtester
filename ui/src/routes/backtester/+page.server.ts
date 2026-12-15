import {dev} from '$app/environment';
import {env} from '$env/dynamic/private';
import {studioEnabled} from './_66_studio.server';
import {replayAvailable} from './_18_verify.server';

export function load(){
  return {studio:studioEnabled()||(dev&&env.TXLAB_HOSTED==='1'),replayAvailable:studioEnabled()&&replayAvailable()};
}
