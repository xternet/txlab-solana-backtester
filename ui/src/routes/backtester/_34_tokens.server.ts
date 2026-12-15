import type { CoinGeckoSource } from 'txlab-kit/coingecko';
import { listTokenPools,type PoolSnapshot } from '../../../../src/_2_data/_1_pools';
import { FormInputError,selectCatalog,type PoolFilters } from '../../../../src/_5_demo/_6_form';

export async function resolveTokenPools(source:CoinGeckoSource,mints:string[],filters:PoolFilters,local:PoolSnapshot[],dead:Set<string>) {
  const pools:PoolSnapshot[]=[];
  for(const mint of mints) {
    const listed=(await listTokenPools(source,mint)).filter(row=>row.baseMint===mint)
      .map(row=>dead.has(row.address)?{...row,status:'dead' as const}:row);
    if(filters.includeDead) for(const row of local) {
      if(row.status==='dead' && row.baseMint===mint && !listed.some(pool=>pool.address===row.address)) listed.push(row);
    }
    const eligible=selectCatalog(listed,filters).sort((a,b)=>{
      if(a.reserveUsd===null) return b.reserveUsd===null?0:1;
      if(b.reserveUsd===null) return -1;
      return b.reserveUsd-a.reserveUsd;
    });
    if(!eligible.length) throw new FormInputError('No eligible price pool was found for one of the selected tokens. Try an exact pool or adjust the filters.');
    pools.push(eligible[0]);
  }
  return pools;
}
