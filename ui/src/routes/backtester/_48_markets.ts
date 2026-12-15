export const coins=new Map([
  ['pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn','pump-fun'],
  ['So11111111111111111111111111111111111111112','wrapped-solana'],
  ['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v','usd-coin'],
  ['JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN','jupiter'],
]);

export function marketUrl(address:string,pool:boolean){
  if(!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address))return undefined;
  const slug=coins.get(address);
  if(!pool&&slug)return 'https://www.coingecko.com/en/coins/'+slug;
  return 'https://www.geckoterminal.com/solana/'+(pool?'pools/':'tokens/')+address;
}

export function category(mint:string){
  switch(coins.get(mint)){
    case 'wrapped-solana':return 'Layer 1';
    case 'pump-fun':return 'Launchpad';
    case 'jupiter':return 'DeFi';
    case 'usd-coin':return 'Stablecoin';
  }
  if(mint==='sample:mint:EMBER')return 'Meme';
  if(mint==='sample:mint:LUMA'||mint==='sample:mint:TIDE')return 'DeFi';
  return 'Unclassified';
}
