import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {advanceDailyScan,dailyScanChanges,dailyScanRunStatus,listDailyScanRuns} from '../worker/daily-scan.mjs';
import {SECTORS} from '../worker/core.mjs';
import {DMX_SECTORS} from '../worker/dmx-categories.mjs';
import {USED_CATEGORIES} from '../worker/used.mjs';
import {localAccessDB} from './local-access-db.mjs';

const db=localAccessDB();
if(!db.sqlite.prepare("SELECT name FROM sqlite_master WHERE name='radar_daily_scan_runs'").get()){
  db.sqlite.exec(readFileSync(new URL('../drizzle/0005_daily_scan.sql',import.meta.url),'utf8'));
}
if(!db.sqlite.prepare("SELECT name FROM sqlite_master WHERE name='radar_timed_scan_runs'").get()){
  db.sqlite.exec(readFileSync(new URL('../drizzle/0006_timed_scan.sql',import.meta.url),'utf8'));
}
const time1=Date.parse('2026-12-10T23:00:00.000Z');
const evening1=Date.parse('2026-12-11T14:10:00.000Z');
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
  return {q:url.searchParams,checkedAt:new Date(time).toISOString(),key,nextDay:time>=evening1};
};
const mockProduct=(code,price,site)=>({code,name:'Mẫu '+code,price,original:price+10000,url:'https://www.'+site+'.com/mock'});
const mockUsed=(unitId,code,price)=>({...mockProduct(code,price,'dienmayxanh'),unitId,productCode:code});
const dayQuery=(day,source,view='changes')=>new URL('https://test.invalid/changes?'+new URLSearchParams({day,source,view}));
const runQuery=(run,source,view='changes',options={})=>new URL('https://test.invalid/changes?'+new URLSearchParams({run,source,view,...options}));

async function catalogApi(url,_ctx,options){
  const {q,checkedAt,nextDay}=state(url,options);
  const source=q.get('retailer'),category=q.get('sector'),page=Number(q.get('page'));
  let products=[],remaining=0;
  if(source==='tgdd'&&category==='dtdd'){
    products=page===0?[{...mockProduct('100001',nextDay?900000:1000000,'thegioididong'),brand:'Samsung',group:'Điện thoại Android'}]:
      [{...mockProduct('100002',nextDay?2200000:2000000,'thegioididong'),brand:'Apple',group:'iPhone'}];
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
  const trialDay='2026-12-10';
  const trialTime=Date.parse(trialDay+'T21:02:00+07:00');
  const trialId='daily-'+trialDay;
  db.sqlite.prepare("INSERT INTO radar_daily_scan_runs (id,day,status,started_at,updated_at,finished_at) VALUES (?,?,'complete',?,?,?)")
    .run(trialId,trialDay,trialTime,trialTime,trialTime);
  db.sqlite.prepare("INSERT INTO radar_daily_scan_prices (day,source,item_id,product_code,category,name,price,original,checked_at,url) VALUES (?,'tgdd','100001','100001','dtdd','Máy thử',100000,200000,?,'')")
    .run(trialDay,new Date(trialTime).toISOString());
  assert.equal((await dailyScanChanges(runQuery(trialId,'tgdd','prices'),db)).rows[0].group,'Điện thoại');
  assert.equal((await listDailyScanRuns(db)).runs[0].slot,'legacy');
  const savedNow=Date.now;
  try{
    const checkedAt='2026-12-10T23:15:00.000Z';
    Date.now=()=>Date.parse(checkedAt);
    const yesterday=new URL('https://test.invalid/changes?view=yesterday&source=tgdd&category=dtdd');
    const missing=await dailyScanChanges(yesterday,db);
    assert.equal(missing.baseline,1);
    assert.equal(missing.observed,0);
    db.sqlite.prepare('INSERT INTO radar_prices(day,code,sector,product_group,brand,price,checked_at,product_json) VALUES (?,?,?,?,?,?,?,?)')
      .run('2026-12-11','100001','dtdd','Điện thoại Android','Kiểm tra',90000,checkedAt,JSON.stringify({name:'Máy thử',original:200000,url:'https://www.thegioididong.com/'}));
    const compared=await dailyScanChanges(yesterday,db);
    assert.equal(compared.matched,1);
    assert.equal(compared.rows[0].previousPrice,100000);
    assert.equal(compared.rows[0].delta,-10000);
    assert.deepEqual(compared.facets,{brands:['Kiểm tra'],groups:['Điện thoại Android']});
    yesterday.searchParams.set('search','100001');
    yesterday.searchParams.set('direction','down');
    yesterday.searchParams.set('minChange','10');
    yesterday.searchParams.set('brand','Kiểm tra');
    yesterday.searchParams.set('group','Điện thoại Android');
    assert.equal((await dailyScanChanges(yesterday,db)).total,1);
    yesterday.searchParams.set('group','iPhone');
    assert.equal((await dailyScanChanges(yesterday,db)).total,0);
    yesterday.searchParams.set('group','Điện thoại Android');
    yesterday.searchParams.set('minChange','11');
    const filtered=await dailyScanChanges(yesterday,db);
    assert.equal(filtered.total,0);
    assert.equal(filtered.matched,1);
  }finally{Date.now=savedNow}
  await assert.rejects(()=>advanceDailyScan(db,{...options(),slot:'21:10'}),{status:400});
  await assert.rejects(()=>advanceDailyScan(db,{...options(),slot:'21:10',date:trialDay}),{status:400});
  assert.equal(await dailyScanRunStatus(db,{now:time,slot:'21:10'}),null);
  const begun=await advanceDailyScan(db,{...options(),maxRequests:1});
  assert.equal(begun.day,'2026-12-11');
  assert.equal(begun.slot,'06:00');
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
  db.sqlite.prepare('UPDATE radar_timed_scan_runs SET lease_token=?,lease_until=1 WHERE id=?').run('orphan',begun.id);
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
  assert.equal((await dailyScanChanges(runQuery(first.id,'tgdd','prices'),db)).previousAvailable,false);
  assert.equal((await dailyScanChanges(dayQuery(first.day,'used'),db)).rows.length,0);

  time=evening1;
  counts.clear();
  const second=await finish();
  assert.equal(second.day,first.day);
  assert.equal(second.slot,'21:10');
  assert.notEqual(second.id,first.id);
  assert.equal(second.status,'partial');
  assert.equal(second.failed,1);
  assert(second.errors[0].label.includes('Máy giặt'));
  assert.equal(second.errors[0].message,'Nguồn trả HTTP 503');
  assert.deepEqual(second.counts,first.counts);
  const tgdd=await dailyScanChanges(dayQuery(second.day,'tgdd'),db);
  const sorted=runQuery(second.id,'tgdd');
  sorted.searchParams.set('sort','drop');
  sorted.searchParams.set('limit','1');
  const firstDrop=await dailyScanChanges(sorted,db);
  assert.equal(firstDrop.rows[0].delta,-100000);
  assert.equal(firstDrop.hasMore,true);
  assert.deepEqual(firstDrop.facets,{brands:['Apple','Samsung'],groups:['Điện thoại Android','iPhone']});
  const narrowed=runQuery(second.id,'tgdd','changes',{direction:'down',sort:'drop',brand:'Samsung',group:'Điện thoại Android'});
  assert.deepEqual((await dailyScanChanges(narrowed,db)).rows.map(row=>row.productCode),['100001']);
  narrowed.searchParams.set('brand','Apple');
  const unmatched=await dailyScanChanges(narrowed,db);
  assert.deepEqual(unmatched.rows,[]);
  assert.deepEqual(unmatched.facets,firstDrop.facets);
  db.sqlite.prepare("UPDATE radar_timed_scan_prices SET brand=NULL WHERE source='tgdd' AND product_code='100001'").run();
  narrowed.searchParams.set('brand','Kiểm tra');
  assert.deepEqual((await dailyScanChanges(narrowed,db)).rows.map(row=>row.productCode),['100001']);
  sorted.searchParams.set('direction','up');
  assert.equal((await dailyScanChanges(sorted,db)).rows[0].delta,200000);
  sorted.searchParams.set('sort','invalid');
  await assert.rejects(()=>dailyScanChanges(sorted,db),{status:400});
  assert.equal(tgdd.previousDay,first.day);
  assert.equal(tgdd.previousSlot,'06:00');
  assert.equal(tgdd.previousAvailable,true);
  assert.equal(tgdd.matched,2);
  assert.deepEqual(tgdd.rows.map(r=>r.delta),[200000,-100000]);
  assert.equal((await dailyScanChanges(dayQuery(second.day,'dmx'),db)).rows.length,0);
  const used=await dailyScanChanges(dayQuery(second.day,'used'),db);
  assert.equal(used.matched,1);
  assert.equal(used.rows[0].previousPrice,500000);
  assert.equal(used.rows[0].deltaPercent,-20);
  const originalMorning=await dailyScanChanges(runQuery(first.id,'tgdd','prices'),db);
  assert.equal(originalMorning.rows[0].price,1000000);
  const page=dayQuery(second.day,'tgdd','prices');
  page.searchParams.set('limit','1');
  assert.equal((await dailyScanChanges(page,db)).hasMore,true);
  page.searchParams.set('offset','1');
  assert.equal((await dailyScanChanges(page,db)).hasMore,false);
  await assert.rejects(()=>dailyScanChanges(dayQuery('2026-02-31','tgdd'),db),{status:400});
  time=time2;
  counts.clear();
  const third=await finish();
  const morningChanges=await dailyScanChanges(runQuery(third.id,'tgdd'),db);
  assert.equal(morningChanges.previousDay,second.day);
  assert.equal(morningChanges.previousSlot,'21:10');
  assert.equal(morningChanges.matched,2);
  assert.equal(morningChanges.rows.length,0);
  const selectedTrial=runQuery(third.id,'tgdd');
  selectedTrial.searchParams.set('against',trialId);
  const comparedTrial=await dailyScanChanges(selectedTrial,db);
  assert.equal(comparedTrial.previousDay,trialDay);
  assert.equal(comparedTrial.previousSlot,'legacy');
  assert.equal(comparedTrial.matched,1);
  assert.deepEqual((await listDailyScanRuns(db)).runs.map(r=>r.id),[third.id,second.id,first.id,trialId]);

  // Rank only >=20% against the original price. Prefer the stronger retailer for a duplicate new SKU.
  const insert=db.sqlite.prepare(`INSERT INTO radar_timed_scan_prices
    (run_id,source,item_id,product_code,category,product_group,group_key,name,price,original,checked_at,url)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,'')`);
  function price(run,source,code,marketPrice,original,group,itemId=code){
    insert.run(run,source,itemId,code,group,group,group.toLocaleLowerCase('vi'),group+' '+code,
      marketPrice,original,new Date(time).toISOString());
  }
  const ranking=[
    ['tgdd','100011',500,1000,'Điện thoại'],
    ['dmx','100011',450,1000,'điện thoại'],
    ['tgdd','100012',1000,2000,'Điện thoại'],
    ['dmx','100013',500,1000,'Điện thoại'],
    ['tgdd','100014',700,1000,'Điện thoại'],
    ['tgdd','100015',800,1000,'Điện thoại'],
    ['tgdd','100016',750,1000,'Điện thoại'],
    ['dmx','100021',700,1000,'Tai nghe'],
    ['dmx','100022',800,1000,'Tai nghe'],
    ['dmx','100023',801,1000,'Tai nghe'],
    ['dmx','100024',150,1000,'Cáp'],
    ['dmx','100025',100,null,'Cáp'],
    ['used','100011',350,1000,'Điện thoại','102'],
    ['used','100011',500,1000,'Điện thoại','103']
  ];
  for(const values of ranking)price(third.id,...values);
  price(second.id,'dmx','100011',500,1000,'Điện thoại');
  price(second.id,'tgdd','100012',1100,2000,'Điện thoại');
  const deals=await dailyScanChanges(runQuery(third.id,'all','deals'),db);
  assert.equal(deals.total,3);
  assert.equal(deals.groups[0].kind,'used');
  assert.equal(deals.groups[0].rows.length,2);
  assert.deepEqual(deals.groups[0].rows.map(row=>row.itemId),['102','103']);
  const phone=deals.groups.find(group=>group.kind==='new'&&group.group.toLocaleLowerCase('vi')==='điện thoại');
  assert.equal(phone.total,6);
  assert.equal(phone.rows.length,5);
  assert.deepEqual(phone.rows.map(row=>row.productCode),['100011','100012','100013','100014','100016']);
  assert.equal(phone.rows[0].source,'dmx');
  assert.equal(phone.rows[0].previousPrice,500);
  assert.equal(phone.rows[0].delta,-50);
  assert.equal(phone.rows[0].discountPercent,55);
  assert.equal(phone.rows[1].discountAmount,1000);
  assert.equal(deals.groups[2].rows.at(-1).discountPercent,20);
  const paged=await dailyScanChanges(runQuery(third.id,'all','deals',{perGroup:2,limit:1,offset:1}),db);
  assert.equal(paged.groups.length,1);
  assert.equal(paged.groups[0].rows.length,2);
  assert.equal(paged.hasMore,true);
  await assert.rejects(()=>dailyScanChanges(runQuery(third.id,'all','deals',{perGroup:6}),db),{status:400});
  console.log('Timed scans retain both daily slots and legacy data, resume leases, cover all sources, compare exact preceding slots, and rank 2–5 discounts of at least 20% per group.');
}finally{
  db.close();
}
