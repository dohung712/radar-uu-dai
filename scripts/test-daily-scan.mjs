import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {advanceDailyScan,dailyScanChanges,listDailyScanRuns} from '../worker/daily-scan.mjs';
import {SECTORS} from '../worker/core.mjs';
import {DMX_SECTORS} from '../worker/dmx-categories.mjs';
import {USED_CATEGORIES} from '../worker/used.mjs';
import {localAccessDB} from './local-access-db.mjs';

const db=localAccessDB();
if(!db.sqlite.prepare("SELECT name FROM sqlite_master WHERE name='radar_daily_scan_runs'").get()){
  db.sqlite.exec(readFileSync(new URL('../drizzle/0005_daily_scan.sql',import.meta.url),'utf8'));
}
const time1=Date.parse('2026-12-10T23:00:00.000Z');
const time2=Date.parse('2026-12-11T23:00:00.000Z');
const expectedRoots=SECTORS.length+DMX_SECTORS.length+USED_CATEGORIES.length;
const retainedUsedCoverage=['phu-kien','dong-ho','cay-nuoc-nong-lanh','man-hinh-may-tinh','may-in','may-say-toc','may-tinh-nguyen-bo','quat-tran','xe-dap'];
assert(retainedUsedCoverage.every(id=>USED_CATEGORIES.some(category=>category.id===id)));
let time=time1;
const calls=[];
const counts=new Map();
const state=(url,opts)=>{
  assert(opts.fresh,'a daily scan must read source data instead of a cached observation');
  const key=url.pathname+'?'+url.searchParams.toString();
  calls.push(key);
  counts.set(key,(counts.get(key)||0)+1);
  return {q:url.searchParams,checkedAt:new Date(time).toISOString(),key,nextDay:time===time2};
};
const mockProduct=(code,price,site)=>({code,name:'Mẫu '+code,price,original:price+10000,url:'https://www.'+site+'.com/mock'});
const mockUsed=(unitId,code,price)=>({...mockProduct(code,price,'dienmayxanh'),unitId,productCode:code});
const dayQuery=(day,source,view='changes')=>new URL('https://test.invalid/changes?'+new URLSearchParams({day,source,view}));

async function catalogApi(url,_ctx,options){
  const {q,checkedAt,nextDay}=state(url,options);
  const source=q.get('retailer'),category=q.get('sector'),page=Number(q.get('page'));
  let products=[],remaining=0;
  if(source==='tgdd'&&category==='dtdd'){
    products=page===0?[mockProduct('100001',nextDay?900000:1000000,'thegioididong')]:
      [mockProduct('100002',nextDay?2200000:2000000,'thegioididong')];
    remaining=page===0?1:0;
  }
  if(source==='dmx'&&category==='tu-lanh')products=[mockProduct('100001',4000000,'dienmayxanh')];
  if(source==='dmx'&&category==='may-giat'&&nextDay)throw Error('Nguồn trả HTTP 503');
  return {products,remaining,scanned:products.length,checkedAt};
}
async function usedCatalogApi(url,_db,options){
  const {q,checkedAt,key,nextDay}=state(url,options);
  assert.equal(options.save,false);
  const category=q.get('category'),page=Number(q.get('page'));
  if(url.pathname==='/api/used/groups'){
    const groups=category==='tu-lanh'?[{modelCode:page===0?'31':'32',cateCode:'1943',name:'Mẫu'}]:
      category==='dien-gia-dung'?[{modelCode:'31',cateCode:'1943',name:'Mẫu'}]:[];
    return {groups,remaining:category==='tu-lanh'&&page===0?1:0,scanned:groups.length,checkedAt};
  }
  if(q.get('model')==='32'){
    if(nextDay&&counts.get(key)===1)throw Error('Thử lại một lần');
    return {products:[],scanned:0,remaining:0,checkedAt};
  }
  const products=page===0?[mockUsed('41','330001',nextDay?400000:500000)]:
    [mockUsed('42',nextDay?'330002':'330001',nextDay?550000:850000)];
  return {products,scanned:products.length,remaining:page===0?1:0,checkedAt};
}
const options=()=>({now:time,timeBudgetMs:60000,catalogApi,usedCatalogApi,maxRequests:9});
async function finish(){
  for(let i=0;i<30;i++){
    const run=await advanceDailyScan(db,options());
    if(run.status!=='running')return run;
  }
  throw Error('Daily scan failed to finish');
}

try{
  assert.deepEqual(await listDailyScanRuns(db),{runs:[]});
  const begun=await advanceDailyScan(db,{...options(),maxRequests:1});
  assert.equal(begun.day,'2026-12-11');
  assert.equal(begun.status,'running');
  assert.equal(begun.remaining,expectedRoots-1);
  assert.equal(begun.pagesProcessed,1);

  let release,started;
  const fetching=new Promise(resolve=>{started=resolve});
  const blocked=new Promise(resolve=>{release=resolve});
  const inFlight=advanceDailyScan(db,{
    ...options(),maxRequests:1,catalogApi:async(...args)=>{started();await blocked;return catalogApi(...args)}
  });
  await fetching;
  const concurrent=await advanceDailyScan(db,options());
  assert.equal(concurrent.busy,true);
  assert.equal(concurrent.pagesProcessed,0);
  release();
  await inFlight;

  // A prior process can stop after taking the lease without losing queued work.
  db.sqlite.prepare('UPDATE radar_daily_scan_runs SET lease_token=?,lease_until=1 WHERE id=?').run('orphan',begun.id);
  const first=await finish();
  assert.equal(first.status,'complete');
  assert.equal(first.remaining,0);
  assert.deepEqual(first.counts,{tgdd:2,dmx:1,used:2});
  assert.equal(calls.length,expectedRoots+5);
  assert(retainedUsedCoverage.every(id=>calls.some(call=>call.startsWith('/api/used/groups?category='+id+'&'))));
  const sameDayCalls=calls.length;
  assert.equal((await advanceDailyScan(db,options())).pagesProcessed,0);
  assert.equal(calls.length,sameDayCalls);
  const onFirstDay=await dailyScanChanges(dayQuery(first.day,'used','prices'),db);
  assert.equal(onFirstDay.observed,2);
  assert.equal(onFirstDay.matched,0);
  assert.equal(onFirstDay.rows[0].previousPrice,null);
  assert.equal((await dailyScanChanges(dayQuery(first.day,'used'),db)).rows.length,0);

  time=time2;
  counts.clear();
  const second=await finish();
  assert.equal(second.day,'2026-12-12');
  assert.equal(second.status,'partial');
  assert.equal(second.failed,1);
  assert(second.errors[0].label.includes('Máy giặt'));
  assert.equal(second.errors[0].message,'Nguồn trả HTTP 503');
  assert.deepEqual(second.counts,first.counts);
  const tgdd=await dailyScanChanges(dayQuery(second.day,'tgdd'),db);
  assert.equal(tgdd.previousDay,first.day);
  assert.equal(tgdd.matched,2);
  assert.deepEqual(tgdd.rows.map(r=>r.delta),[200000,-100000]);
  assert.equal((await dailyScanChanges(dayQuery(second.day,'dmx'),db)).rows.length,0);
  const used=await dailyScanChanges(dayQuery(second.day,'used'),db);
  assert.equal(used.matched,1);
  assert.equal(used.rows[0].previousPrice,500000);
  assert.equal(used.rows[0].deltaPercent,-20);
  const page=dayQuery(second.day,'tgdd','prices');
  page.searchParams.set('limit','1');
  assert.equal((await dailyScanChanges(page,db)).hasMore,true);
  page.searchParams.set('offset','1');
  assert.equal((await dailyScanChanges(page,db)).hasMore,false);
  await assert.rejects(()=>dailyScanChanges(dayQuery('2026-02-31','tgdd'),db),{status:400});
  assert.deepEqual((await listDailyScanRuns(db)).runs.map(r=>r.day),[second.day,first.day]);
  console.log('Daily scan covers all configured sources; resumes leases, paginates used models/units, retries, records partials, and compares only matching scheduled snapshots.');
}finally{
  db.close();
}
