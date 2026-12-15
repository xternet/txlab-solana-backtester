import { createContext } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

export const [getTokenIcons,setTokenIcons]=createContext<SvelteMap<string,string>>();

export function setupTokenIcons() {
  setTokenIcons(new SvelteMap<string,string>());
}

export function tint(mint:string){
  if(mint==='sample:mint:EMBER')return '#ffb288';
  if(mint==='sample:mint:LUMA')return '#a8a0ff';
  if(mint==='sample:mint:TIDE')return '#93b7e5';
  const hue=Array.from(mint).reduce((n,c)=>(n*31+c.charCodeAt(0))%360,0);
  return 'hsl('+hue+' 66% 74%)';
}
