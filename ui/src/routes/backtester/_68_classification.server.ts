import type {Database} from 'bun:sqlite';

export type Facts={kind:string;sector:string;platform:string;graduated:number|null;launched:number|null;curve:number;delisted:number;origin:string;listing:string|null};
export type Market=Facts & {category:string;icon_url:string|null;pool:string;mint:string;symbol:string;name:string;quote:string|null;dex:string;listing:string|null;
  created:number;volume:number|null;first_hour:number|null;first_day:number|null;first_five:number|null};
const week=604800;
export const source='markets LEFT JOIN tags.facts USING(mint,pool)';

export function classification(row:Facts & {created:number},end:number){
  if(!row.kind)return {tags:['Unknown'],stage:'Unknown',listing:'Unknown',launch:null,graduation:null,origin:'Awaiting metadata'};
  const stage=row.graduated!==null&&row.graduated<end?'Post-grad':row.curve&&row.created<end?'Pre-grad pool':'Unknown';
  const listing=row.listing==='active'?'Active':row.listing==='inactive'?row.delisted?'Delisted':'Inactive':'Unlisted';
  const launch=row.launched!==null&&row.launched<end?row.launched:null;
  const graduation=stage==='Post-grad'?row.graduated:null;
  const tags=[...row.kind.split('|'),...row.sector.split('|'),row.platform,stage,listing].filter(t=>t!=='Unknown');
  return {tags,stage,listing,launch,graduation,origin:row.origin};
}

export function facets(db:Database){
  const groups:Record<string,Set<string>>={'Asset type':new Set(),Sector:new Set(),Launchpad:new Set()};
  for(const result of db.query('SELECT DISTINCT kind,sector,platform FROM tags.facts').iterate()){
    const row=result as Facts;
    row.kind.split('|').forEach(t=>groups['Asset type'].add(t));
    row.sector.split('|').forEach(t=>groups.Sector.add(t));
    groups.Launchpad.add(row.platform);
  }
  return {...Object.fromEntries(Object.entries(groups).map(([group,set])=>[group,[...set].sort()])),
    Stage:['Pre-grad pool','Post-grad','Unknown'],Listing:['Active','Inactive','Delisted','Unlisted'],
    'Last 7 days':['Newly launched','Newly graduated']};
}

export function filterTags(selected:string[],end:number,conditions:string[],values:(string|number)[]){
  const fields:Record<string,string>={
    'Asset type':'kind',Sector:'sector',Launchpad:'platform',
    Stage:"CASE WHEN graduated<"+end+" THEN 'Post-grad' WHEN curve AND created<"+end+" THEN 'Pre-grad pool' ELSE 'Unknown' END",
    Listing:"CASE WHEN listing='active' THEN 'Active' WHEN listing='inactive' THEN CASE WHEN delisted THEN 'Delisted' ELSE 'Inactive' END ELSE 'Unlisted' END"
  };
  const clauses=new Map<string,string[]>(),args=new Map<string,(string|number)[]>();
  for(const item of selected){
    const [group,label]=item.includes(':')?item.split(':'):['legacy',item];
    const parts=clauses.get(group)??[],params=args.get(group)??[];
    if(group==='Last 7 days'&&(label==='Newly launched'||label==='Newly graduated')){
      const stamp=label==='Newly launched'?'launched':'graduated';
      parts.push('('+stamp+'>=? AND '+stamp+'<?)');params.push(end-week,end);
    }else if(Object.hasOwn(fields,group)){
      parts.push("instr('|'||("+fields[group]+")||'|','|'||?||'|')>0");params.push(label);
    }else{
      parts.push('category=?');params.push(item);
    }
    clauses.set(group,parts);args.set(group,params);
  }
  for(const [group,parts] of clauses){
    conditions.push('('+parts.join(' OR ')+')');values.push(...args.get(group)!);
  }
}
