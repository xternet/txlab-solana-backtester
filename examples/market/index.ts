import {CoinGecko, CoinGeckoDispatch} from 'txlab-kit/coingecko'
import {market} from './_1_market'

const {CG_DEMO_KEY,API_COINGECKO}=process.env
if(Boolean(CG_DEMO_KEY)===Boolean(API_COINGECKO)){
  console.error('Set exactly one of CG_DEMO_KEY or API_COINGECKO in .env. See the README.')
  process.exit(1)
}
const client=new CoinGecko({cacheDir:'.cache/market',dispatch:new CoinGeckoDispatch(1),
  plan:CG_DEMO_KEY?'demo':'pro',apiKey:CG_DEMO_KEY||API_COINGECKO})
const end=Math.floor(Date.now()/3600000)*3600
console.log(JSON.stringify(await market(client,end),null,2))
