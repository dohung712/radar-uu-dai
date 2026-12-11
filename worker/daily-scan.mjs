import {api,SECTORS} from './core.mjs';
import {DMX_SECTORS} from './dmx-categories.mjs';
import {usedApi,USED_CATEGORIES} from './used.mjs';

const DAILY_SOURCES=['tgdd','dmx','used'];
const DAILY_PAGE_LIMIT=100;
const DAILY_RETENTION_DAYS=30;
const DAILY_LEASE_MS=90000;
const DAILY_RETRIES=2;
const DAILY_SLOTS=['06:00','21:10'];
const DAILY_DIMS={
  tgdd:{categories:SECTORS,kind:'catalog'},
  dmx:{categories:DMX_SECTORS,kind:'catalog'},
  used:{categories:USED_CATEGORIES,kind:'groups'}
};

function dailyDate(now){
  return new Date(new Date(now).getTime()+7*3600000).toISOString().slice(0,10);
}

function dailyDayBefore(day,days=1){
  return new Date(Date.parse(day+'T00:00:00Z')-days*86400000).toISOString().slice(0,10);
}

function dailyValidDay(day){
  return /^\d{4}-\d{2}-\d{2}$/.test(day||'')&&
    Number.isFinite(Date.parse(day+'T00:00:00Z'))&&dailyDayBefore(day,0)===day;
}

function dailyBadRequest(message){
  const error=Error(message);
  error.status=400;
  return error;
}

function dailySlotId(day,slot){
  return 'daily-'+day+'-'+slot.replace(':','');
}

function dailySlotTime(day,slot){
  return Date.parse(day+'T'+slot+':00+07:00');
}

function dailySlotTarget(now,slot,date){
  if(slot!=null&&!DAILY_SLOTS.includes(slot))throw dailyBadRequest('Mốc quét phải là 06:00 hoặc 21:10');
  if(date!=null&&!dailyValidDay(date))throw dailyBadRequest('Ngày quét không hợp lệ');
  const today=dailyDate(now);
  const beforeMorning=now<dailySlotTime(today,'06:00');
  const selected=slot??(beforeMorning||now>=dailySlotTime(today,'21:10')?'21:10':'06:00');
  const day=date??(beforeMorning&&selected==='21:10'?dailyDayBefore(today):today);
  const scheduledAt=dailySlotTime(day,selected);
  const nextAt=selected==='06:00'?dailySlotTime(day,'21:10'):dailySlotTime(dailyDayBefore(day,-1),'06:00');
  return {id:dailySlotId(day,selected),day,slot:selected,scheduledAt,nextAt,today};
}

function dailyCategoryName(source,category){
  return DAILY_DIMS[source].categories.find(item=>item.id===category)?.name||category;
}

function dailyCategorySql(source,column){
  const literal=value=>"'"+String(value).replaceAll("'","''")+"'";
  const cases=DAILY_DIMS[source].categories.map(({id,name})=>'WHEN '+literal(id)+' THEN '+literal(name));
  return `(CASE ${column} ${cases.join(' ')} ELSE ${column} END)`;
}

function dailyManualPrices(source){
  if(source==='used')return {
    table:'radar_used_prices',item:'unit_id',code:'product_code',sector:'category',
    brand:"json_extract(product_json,'$.brand')",group:"json_extract(product_json,'$.group')"
  };
  return {table:source==='dmx'?'radar_dmx_prices':'radar_prices',item:'code',code:'code',sector:'sector',brand:'brand',group:'product_group'};
}

function dailyError(error){
  return String(error?.message||'Lỗi đọc nguồn').replace(/[\u0000-\u001f\u007f]+/g,' ').slice(0,220);
}

function dailyJobKey(job){
  // The upstream unit endpoint is keyed by category code and model, even if the public menu lists the model twice.
  if(job.kind==='items')return [job.source,job.kind,job.cate_code,job.model,job.page].join(':');
  return [job.source,job.kind,job.category,job.cate_code||'',job.model||'',job.page].join(':');
}

function dailyJobValues(runId,job){
  return [runId,dailyJobKey(job),job.source,job.kind,job.category,job.label,job.page,job.model||'',job.cate_code||''];
}

function dailyInsertJobs(db,runId,jobs,leaseToken=null){
  const statements=[];
  // D1 limits each statement to 100 bound parameters.
  for(let i=0;i<jobs.length;i+=10){
    const batch=jobs.slice(i,i+10);
    const guard=leaseToken?' WHERE EXISTS (SELECT 1 FROM radar_timed_scan_runs WHERE id=? AND lease_token=?)':'';
    const args=batch.flatMap(job=>dailyJobValues(runId,job));
    if(leaseToken)args.push(runId,leaseToken);
    statements.push(db.prepare(`INSERT OR IGNORE INTO radar_timed_scan_jobs
      (run_id,job_key,source,kind,category,label,page,model,cate_code)
      SELECT * FROM (VALUES ${batch.map(()=>'(?,?,?,?,?,?,?,?,?)').join(',')})${guard}`).bind(...args));
  }
  return statements;
}

async function dailyEnsureRun(db,target,now){
  const {id,day,slot,scheduledAt,nextAt,today}=target;
  const existing=await db.prepare('SELECT status FROM radar_timed_scan_runs WHERE id=?').bind(id).first();
  if(existing){
    if(existing.status==='running'&&now>=nextAt)throw dailyBadRequest('Mốc quét này đã qua; chọn mốc hiện tại');
    return;
  }
  if(day!==today||now<scheduledAt||now>=nextAt){
    throw dailyBadRequest('Chỉ bắt đầu lượt quét trong khoảng của mốc hiện tại');
  }
  const jobs=DAILY_SOURCES.flatMap(source=>DAILY_DIMS[source].categories.map(({id:category,name:label})=>({
    source,kind:DAILY_DIMS[source].kind,category,label,page:0
  })));
  await db.batch([
    db.prepare(`UPDATE radar_timed_scan_runs
      SET status='partial',updated_at=?,finished_at=?,lease_token=NULL,lease_until=NULL
      WHERE scheduled_at<? AND status='running' AND COALESCE(lease_until,0)<=?`).bind(now,now,scheduledAt,Date.now()),
    db.prepare('DELETE FROM radar_timed_scan_runs WHERE day<?').bind(dailyDayBefore(day,DAILY_RETENTION_DAYS-1)),
    db.prepare("INSERT OR IGNORE INTO radar_timed_scan_runs (id,day,slot,scheduled_at,status,started_at,updated_at) VALUES (?,?,?,?,'running',?,?)")
      .bind(id,day,slot,scheduledAt,now,now),
    ...dailyInsertJobs(db,id,jobs)
  ]);
}

function dailyTaskUrl(path,params){
  const url=new URL(path,'https://radar.invalid');
  url.search=new URLSearchParams(params).toString();
  return url;
}

function dailyPriceRows(result,job){
  const used=job.source==='used';
  const checkedAt=new Date(result.checkedAt).toISOString();
  return result.products.flatMap(product=>{
    const code=String(used?product.productCode:product.code);
    const itemId=used?String(product.unitId):code;
    if(!/^\d{6,30}$/.test(code)||!/^\d{1,30}$/.test(itemId)||!Number.isFinite(product.price)||product.price<=0)return [];
    const sourceGroup=typeof product.group==='string'?product.group.normalize('NFKC').replace(/\s+/g,' ').trim().slice(0,180):'';
    const group=sourceGroup&&sourceGroup!=='Chưa phân nhóm'?sourceGroup:dailyCategoryName(job.source,job.category);
    return [{
      itemId,code,category:job.category,group,groupKey:group.toLocaleLowerCase('vi'),
      brand:typeof product.brand==='string'?product.brand.normalize('NFKC').trim().slice(0,180):'',
      name:String(product.name||code).slice(0,240),price:product.price,
      original:Number.isFinite(product.original)&&product.original>0?product.original:null,
      checkedAt,url:String(product.url||'').slice(0,640)
    }];
  });
}

async function dailyFetchJob(job,runId,ctx,catalogApi,usedCatalogApi,db){
  if(job.kind==='catalog'){
    const url=dailyTaskUrl('/api/catalog',{retailer:job.source,sector:job.category,page:job.page});
    return catalogApi(url,ctx,{fresh:true});
  }
  if(job.kind==='groups'){
    const url=dailyTaskUrl('/api/used/groups',{category:job.category,page:job.page});
    return usedCatalogApi(url,db,{fresh:true,save:false});
  }
  const url=dailyTaskUrl('/api/used/items',{category:job.category,page:job.page,model:job.model,cate:job.cate_code,scan:runId});
  return usedCatalogApi(url,db,{fresh:true,save:false});
}

async function dailyReadJob(job,runId,ctx,catalogApi,usedCatalogApi,db){
  try{
    const result=await dailyFetchJob(job,runId,ctx,catalogApi,usedCatalogApi,db);
    if(!Number.isFinite(result.remaining)||!Number.isFinite(result.scanned))throw Error('Nguồn trả số trang không hợp lệ');
    const children=[];
    let issue=null;
    if(result.remaining>0){
      if(result.scanned===0||job.page>=DAILY_PAGE_LIMIT)issue='Còn trang chưa đọc được tại nguồn';
      else children.push({...job,page:job.page+1});
    }
    const rows=job.kind==='groups'?[]:dailyPriceRows(result,job);
    if(job.kind==='groups'){
      for(const group of result.groups){
        if(!/^\d{1,15}$/.test(group.modelCode)||!/^\d{1,10}$/.test(group.cateCode)){
          issue='Nguồn có mẫu máy thiếu mã ngành hoặc model';
          continue;
        }
        children.push({
          source:job.source,kind:'items',category:job.category,label:job.label+' · '+String(group.name||group.modelCode).slice(0,160),
          page:0,model:group.modelCode,cate_code:group.cateCode
        });
      }
    }
    return {children,rows,issue};
  }catch(error){
    return {error:dailyError(error)};
  }
}

function dailyInsertPrices(db,runId,source,rows,token){
  const statements=[];
  // The lease guard prevents a stale runner from writing after another caller takes over.
  for(let i=0;i<rows.length;i+=7){
    const batch=rows.slice(i,i+7);
    const values=batch.flatMap(row=>[runId,source,row.itemId,row.code,row.category,row.group,row.groupKey,row.name,row.price,row.original,row.checkedAt,row.url,row.brand||null]);
    statements.push(db.prepare(`INSERT INTO radar_timed_scan_prices
      (run_id,source,item_id,product_code,category,product_group,group_key,name,price,original,checked_at,url,brand)
      SELECT * FROM (VALUES ${batch.map(()=>'(?,?,?,?,?,?,?,?,?,?,?,?,?)').join(',')})
      WHERE EXISTS (SELECT 1 FROM radar_timed_scan_runs WHERE id=? AND lease_token=?)
      ON CONFLICT(run_id,source,item_id) DO UPDATE SET
        product_code=excluded.product_code, category=excluded.category, product_group=excluded.product_group,
        group_key=excluded.group_key, name=excluded.name, price=excluded.price,
        original=excluded.original, checked_at=excluded.checked_at, url=excluded.url,
        brand=COALESCE(excluded.brand,radar_timed_scan_prices.brand)
      WHERE excluded.checked_at>radar_timed_scan_prices.checked_at`).bind(...values,runId,token));
  }
  return statements;
}

async function dailyCommitJob(db,runId,leaseToken,job,result){
  const attempts=job.attempts+1;
  const status=result.error?(attempts>=DAILY_RETRIES?'failed':'queued'):result.issue?'failed':'complete';
  const mark=db.prepare(`UPDATE radar_timed_scan_jobs SET attempts=?,status=?,message=?
    WHERE run_id=? AND job_key=? AND status='queued'
      AND EXISTS (SELECT 1 FROM radar_timed_scan_runs WHERE id=? AND lease_token=?)`)
    .bind(attempts,status,result.error||result.issue||null,runId,job.job_key,runId,leaseToken);
  const prices=dailyInsertPrices(db,runId,job.source,result.rows||[],leaseToken);
  const children=dailyInsertJobs(db,runId,result.children||[],leaseToken);
  // Keep the job queued until all chunks are durable. Its prices and descendants have stable keys.
  const writes=[...prices,...children,mark];
  for(let i=0;i<writes.length;i+=35)await db.batch(writes.slice(i,i+35));
}

function dailyOrder(){
  return "CASE source WHEN 'tgdd' THEN 0 WHEN 'dmx' THEN 1 ELSE 2 END";
}

async function dailyReadRuns(db,runId=null,legacy=false){
  const table=legacy?'radar_daily_scan':'radar_timed_scan';
  const link=legacy?'day=r.day':'run_id=r.id';
  const runSlot=legacy?"'legacy' AS slot,r.started_at AS scheduled_at":'r.slot,r.scheduled_at';
  const where=runId?'WHERE r.id=?':'';
  const args=runId?[runId]:[];
  const fetched=await db.prepare(`SELECT r.id,r.day,${runSlot},r.status,r.started_at,r.updated_at,r.finished_at,
    (SELECT COUNT(*) FROM ${table}_prices WHERE ${link} AND source='tgdd') AS tgdd,
    (SELECT COUNT(*) FROM ${table}_prices WHERE ${link} AND source='dmx') AS dmx,
    (SELECT COUNT(*) FROM ${table}_prices WHERE ${link} AND source='used') AS used,
    (SELECT COUNT(*) FROM ${table}_jobs WHERE run_id=r.id AND status='queued') AS remaining,
    (SELECT COUNT(*) FROM ${table}_jobs WHERE run_id=r.id AND status='failed') AS failed
    FROM ${table}_runs r ${where} ORDER BY scheduled_at DESC LIMIT 60`).bind(...args).all();
  if(!fetched.results.length)return [];
  const ids=fetched.results.map(run=>run.id);
  const errorsById=new Map(ids.map(id=>[id,[]]));
  const errors=await db.prepare(`SELECT run_id,source,label,page,message FROM (
    SELECT run_id,source,label,page,message,
      ROW_NUMBER() OVER(PARTITION BY run_id ORDER BY ${dailyOrder()}, label, page) AS rank
    FROM ${table}_jobs WHERE status='failed' AND run_id IN (${ids.map(()=>'?').join(',')})
  ) WHERE rank<=20 ORDER BY run_id,rank`).bind(...ids).all();
  for(const item of errors.results)errorsById.get(item.run_id).push({
    source:item.source,label:item.label+' · trang '+(item.page+1),message:item.message
  });
  return fetched.results.map(r=>({
    id:r.id,day:r.day,slot:r.slot,scheduledAt:r.scheduled_at,status:r.status,
    startedAt:r.started_at,updatedAt:r.updated_at,finishedAt:r.finished_at,
    counts:{tgdd:r.tgdd,dmx:r.dmx,used:r.used},remaining:r.remaining,failed:r.failed,errors:errorsById.get(r.id)
  }));
}

export async function listDailyScanRuns(db){
  if(!db)throw Error('Chưa cấu hình kho quét hằng ngày');
  const [timed,legacy]=await Promise.all([dailyReadRuns(db),dailyReadRuns(db,null,true)]);
  return {runs:[...timed,...legacy].sort((a,b)=>b.scheduledAt-a.scheduledAt).slice(0,64)};
}

export async function dailyScanRunStatus(db,{now=Date.now(),slot,date}={}){
  if(!db)throw Error('Chưa cấu hình kho quét hằng ngày');
  const {id}=dailySlotTarget(now,slot,date);
  return (await dailyReadRuns(db,id))[0]??null;
}

export async function advanceDailyScan(db,{
  now=Date.now(),slot,date,ctx,maxRequests=40,timeBudgetMs=18000,catalogApi=api,usedCatalogApi=usedApi
}={}){
  if(!db)throw Error('Chưa cấu hình kho quét hằng ngày');
  const openedAt=Date.now();
  const target=dailySlotTarget(now,slot,date);
  const {id}=target;
  await dailyEnsureRun(db,target,now);
  const leaseToken=crypto.randomUUID();
  const acquired=await db.prepare(`UPDATE radar_timed_scan_runs SET lease_token=?,lease_until=?,updated_at=?
    WHERE id=? AND status='running' AND COALESCE(lease_until,0)<=? RETURNING id`)
    .bind(leaseToken,Date.now()+DAILY_LEASE_MS,now,id,Date.now()).first();
  if(!acquired){
    const run=(await dailyReadRuns(db,id))[0];
    return {...run,busy:run.status==='running',pagesProcessed:0};
  }
  let requests=0;
  try{
    while(requests<maxRequests&&(requests===0||Date.now()-openedAt<timeBudgetMs)){
      const pending=await db.prepare(`SELECT job_key,source,kind,category,label,page,model,cate_code,attempts
        FROM radar_timed_scan_jobs WHERE run_id=? AND status='queued'
        ORDER BY attempts, ${dailyOrder()}, job_key LIMIT ?`).bind(id,Math.min(5,maxRequests-requests)).all();
      if(!pending.results.length)break;
      const results=await Promise.all(pending.results.map(job=>dailyReadJob(job,id,ctx,catalogApi,usedCatalogApi,db)));
      for(let i=0;i<pending.results.length;i++)await dailyCommitJob(db,id,leaseToken,pending.results[i],results[i]);
      requests+=pending.results.length;
    }
    const finishedAt=now+Math.max(0,Date.now()-openedAt);
    await db.prepare(`UPDATE radar_timed_scan_runs SET
      updated_at=?,
      finished_at=CASE WHEN EXISTS (SELECT 1 FROM radar_timed_scan_jobs WHERE run_id=? AND status='queued') THEN NULL ELSE ? END,
      status=CASE WHEN EXISTS (SELECT 1 FROM radar_timed_scan_jobs WHERE run_id=? AND status='queued') THEN 'running'
        WHEN EXISTS (SELECT 1 FROM radar_timed_scan_jobs WHERE run_id=? AND status='failed') THEN 'partial' ELSE 'complete' END
      WHERE id=? AND lease_token=?`).bind(finishedAt,id,finishedAt,id,id,id,leaseToken).run();
  }finally{
    await db.prepare('UPDATE radar_timed_scan_runs SET lease_token=NULL,lease_until=NULL WHERE id=? AND lease_token=?').bind(id,leaseToken).run();
  }
  return {...(await dailyReadRuns(db,id))[0],pagesProcessed:requests};
}

async function dailySnapshot(db,runId,day){
  const timedColumns='id,day,slot,scheduled_at,status';
  const legacyColumns="id,day,'legacy' AS slot,started_at AS scheduled_at,status";
  if(runId){
    const legacy=/^daily-\d{4}-\d{2}-\d{2}$/.test(runId);
    if(!legacy&&!/^daily-\d{4}-\d{2}-\d{2}-(0600|2110)$/.test(runId)){
      throw dailyBadRequest('Mã lượt quét không hợp lệ');
    }
    const table=legacy?'radar_daily_scan_runs':'radar_timed_scan_runs';
    const columns=legacy?legacyColumns:timedColumns;
    const run=await db.prepare(`SELECT ${columns} FROM ${table} WHERE id=?`).bind(runId).first();
    if(!run)throw dailyBadRequest('Chưa lưu lượt quét này');
    return run;
  }
  const filter=day?'WHERE day=?':'';
  const args=day?[day,day]:[];
  return db.prepare(`SELECT ${timedColumns} FROM radar_timed_scan_runs ${filter}
    UNION ALL SELECT ${legacyColumns} FROM radar_daily_scan_runs ${filter}
    ORDER BY scheduled_at DESC LIMIT 1`).bind(...args).first();
}

async function dailyPreviousSnapshot(db,run){
  if(run.slot==='legacy'){
    const day=dailyDayBefore(run.day);
    const row=await db.prepare('SELECT status FROM radar_daily_scan_runs WHERE day=?').bind(day).first();
    return {day,slot:row?'legacy':null,status:row?.status??null,key:row?.status&&row.status!=='running'?day:null};
  }
  const day=run.slot==='06:00'?dailyDayBefore(run.day):run.day;
  const slot=run.slot==='06:00'?'21:10':'06:00';
  const id=dailySlotId(day,slot);
  const row=await db.prepare('SELECT status FROM radar_timed_scan_runs WHERE id=?').bind(id).first();
  return {day,slot,status:row?.status??null,key:row?.status&&row.status!=='running'?id:null};
}

function dailySnapshotQuery(run,previous,source){
  const legacy=run.slot==='legacy';
  const table=legacy?'radar_daily_scan_prices':'radar_timed_scan_prices';
  const key=legacy?'day':'run_id';
  const priorLegacy=previous.slot==='legacy';
  const priorTable=priorLegacy?'radar_daily_scan_prices':'radar_timed_scan_prices';
  const priorKey=priorLegacy?'day':'run_id';
  const group=legacy?'current.category':'current.product_group';
  const groupKey=legacy?'current.category':'current.group_key';
  const sourceFilter=source==='all'?'':' AND current.source=?';
  return {
    legacy,
    args:[previous.key,legacy?run.day:run.id,...(source==='all'?[]:[source])],
    sql:`WITH observed_prices AS (
      SELECT current.name,current.source,current.item_id AS itemId,current.product_code AS productCode,
        current.category,${group} AS product_group,${groupKey} AS group_key,
        ${legacy?'NULL':'current.brand'} AS saved_brand,${priorLegacy?'NULL':'prior.brand'} AS previous_brand,
        ${priorLegacy?'NULL':'prior.product_group'} AS previous_group,
        CASE WHEN current.source='used' THEN 'used' ELSE 'new' END AS product_kind,
        current.price,current.original,prior.price AS previousPrice,current.price-prior.price AS delta,
        (current.price-prior.price)*100.0/prior.price AS deltaPercent,
        current.checked_at AS checkedAt,current.url,
        (current.original-current.price) AS discountAmount,
        (current.original-current.price)*100.0/current.original AS discountPercent
      FROM ${table} current
      LEFT JOIN ${priorTable} prior ON prior.${priorKey}=? AND prior.source=current.source AND prior.item_id=current.item_id
        AND prior.product_code=current.product_code
      WHERE current.${key}=?${sourceFilter}
    )`
  };
}

function dailyPublicPrice(row,legacy){
  const {product_group,group_key,product_kind,within_group,group_count,same_product,saved_brand,previous_brand,previous_group,...publicPrice}=row;
  const group=row.group||(legacy?dailyCategoryName(row.source,row.category):product_group);
  return {...publicPrice,group};
}

async function dailyRankedDeals(db,snapshotQuery,limit,offset,perGroup){
  const order='discountPercent DESC,discountAmount DESC,price ASC,source ASC,itemId ASC';
  const ranked=`${snapshotQuery.sql}, eligible AS (
    SELECT *,ROW_NUMBER() OVER (
      PARTITION BY product_kind,group_key,CASE WHEN product_kind='used' THEN itemId ELSE productCode END
      ORDER BY ${order}
    ) AS same_product
    FROM observed_prices WHERE original>0 AND 5*(original-price)>=original
  ), ranked AS (
    SELECT *,ROW_NUMBER() OVER (PARTITION BY product_kind,group_key ORDER BY ${order}) AS within_group,
      COUNT(*) OVER (PARTITION BY product_kind,group_key) AS group_count
    FROM eligible WHERE same_product=1
  ), group_heads AS (
    SELECT product_kind,group_key,discountPercent AS best_discount,discountAmount AS best_amount
    FROM ranked WHERE within_group=1 AND group_count>=2
  )`;
  const groupOrder='best_discount DESC,best_amount DESC';
  const {count:total}=await db.prepare(ranked+' SELECT COUNT(*) AS count FROM group_heads').bind(...snapshotQuery.args).first();
  const result=await db.prepare(`${ranked}, visible_groups AS (
    SELECT * FROM group_heads ORDER BY ${groupOrder},product_kind,group_key LIMIT ? OFFSET ?
  )
  SELECT r.* FROM visible_groups g JOIN ranked r ON r.product_kind=g.product_kind AND r.group_key=g.group_key
  WHERE r.within_group<=?
  ORDER BY g.best_discount DESC,g.best_amount DESC,g.product_kind,g.group_key,r.within_group`)
    .bind(...snapshotQuery.args,limit,offset,perGroup).all();
  const groupsByKey=new Map();
  for(const row of result.results){
    const key=row.product_kind+':'+row.group_key;
    const price=dailyPublicPrice(row,snapshotQuery.legacy);
    if(!groupsByKey.has(key)){
      groupsByKey.set(key,{group:price.group,kind:row.product_kind,total:row.group_count,rows:[]});
    }
    groupsByKey.get(key).rows.push(price);
  }
  const groups=[...groupsByKey.values()];
  return {groups,total,perGroup,rows:groups.flatMap(group=>group.rows),hasMore:offset+groups.length<total};
}

const comparisonDirections={all:'',changed:'delta!=0',down:'delta<0',up:'delta>0',same:'delta=0'};
const comparisonOrders={
  amount:'ABS(delta) DESC',percent:'ABS(deltaPercent) DESC',
  drop:'delta ASC',rise:'delta DESC',cheapest:'price ASC',highest:'price DESC',name:'name COLLATE NOCASE ASC'
};
const emptyFacets={brands:[],groups:[]};
async function comparisonPage(db,sql,table,args,params,{limit,offset,defaultDirection}){
  const direction=params.get('direction')||defaultDirection;
  const sort=params.get('sort')||'amount';
  const search=(params.get('search')||'').trim();
  const minimum=Number(params.get('minChange')||0);
  const brand=(params.get('brand')||'').trim();
  const group=(params.get('group')||'').trim();
  if(!Object.hasOwn(comparisonDirections,direction)||!Object.hasOwn(comparisonOrders,sort)||
    !Number.isFinite(minimum)||minimum<0||minimum>10000||search.length>120||brand.length>180||group.length>180){
    throw dailyBadRequest('Bộ lọc hoặc cách sắp xếp không hợp lệ.');
  }
  const conditions=['previousPrice IS NOT NULL'];
  const bindings=[...args];
  if(comparisonDirections[direction])conditions.push(comparisonDirections[direction]);
  if(minimum>0){conditions.push('ABS(deltaPercent)>=?');bindings.push(minimum);}
  if(brand){conditions.push('brand=?');bindings.push(brand);}
  if(group){conditions.push('"group"=?');bindings.push(group);}
  for(const word of search.normalize('NFKC').split(/\s+/).filter(Boolean).slice(0,10)){
    const lower=word.toLocaleLowerCase('vi'),title=lower.charAt(0).toLocaleUpperCase('vi')+lower.slice(1);
    conditions.push("(instr(lower(COALESCE(name,'')),lower(?))>0 OR instr(lower(COALESCE(name,'')),lower(?))>0 OR instr(lower(COALESCE(name,'')),lower(?))>0 OR instr(productCode,?)>0 OR instr(itemId,?)>0)");
    bindings.push(lower,title,lower.toLocaleUpperCase('vi'),word,word);
  }
  const filter=' FROM '+table+' WHERE '+conditions.join(' AND ');
  const [{total},{results:options}]=await Promise.all([
    db.prepare(sql+' SELECT COUNT(*) AS total'+filter).bind(...bindings).first(),
    db.prepare(sql+` SELECT DISTINCT brand,"group" FROM ${table} WHERE previousPrice IS NOT NULL`).bind(...args).all()
  ]);
  const choices=key=>[...new Set(options.map(row=>row[key]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi'));
  const facets={brands:choices('brand'),groups:choices('group')};
  const result=offset<total?await db.prepare(sql+' SELECT *'+filter+' ORDER BY '+comparisonOrders[sort]+
    ',name COLLATE NOCASE, itemId LIMIT ? OFFSET ?').bind(...bindings,limit,offset).all():{results:[]};
  return {total,facets,rows:result.results,hasMore:offset+result.results.length<total};
}

async function dailyCompareYesterday(q,db,now=Date.now()){
  const day=dailyDate(now),previousDay=dailyDayBefore(day);
  const source=q.get('source')||'tgdd',category=q.get('category')||'';
  const offset=Number(q.get('offset')||0),limit=50;
  if(!DAILY_SOURCES.includes(source)||!Number.isInteger(offset)||offset<0||offset>100000||
    (category&&!DAILY_DIMS[source].categories.some(item=>item.id===category))){
    throw dailyBadRequest('Chọn nguồn và ngành hàng hợp lệ.');
  }
  const manual=dailyManualPrices(source);
  const groupName=dailyCategorySql(source,'c.category');
  const unclassified="(product_group IS NULL OR product_group IN ('','Chưa phân nhóm',"+dailyCategorySql(source,'category')+'))';
  const sql=`WITH observations AS (
    SELECT day,${manual.item} AS item_id,${manual.code} AS product_code,${manual.sector} AS category,
      json_extract(product_json,'$.name') AS name,price,json_extract(product_json,'$.original') AS original,
      checked_at,json_extract(product_json,'$.url') AS url,${manual.brand} AS brand,${manual.group} AS product_group
    FROM ${manual.table} WHERE day IN (?,?)
    UNION ALL
    SELECT p.day,p.item_id,p.product_code,p.category,p.name,p.price,p.original,p.checked_at,p.url,NULL,NULL
    FROM radar_daily_scan_prices p JOIN radar_daily_scan_runs r ON r.day=p.day
    WHERE p.day IN (?,?) AND p.source=? AND r.status!='running'
    UNION ALL
    SELECT r.day,p.item_id,p.product_code,p.category,p.name,p.price,p.original,p.checked_at,p.url,p.brand,p.product_group
    FROM radar_timed_scan_runs r JOIN radar_timed_scan_prices p ON p.run_id=r.id
    WHERE r.day IN (?,?) AND p.source=? AND r.status!='running'
  ), latest AS (
    SELECT *,ROW_NUMBER() OVER (PARTITION BY day,item_id,product_code ORDER BY checked_at DESC) AS seq,
      FIRST_VALUE(brand) OVER (PARTITION BY item_id,product_code ORDER BY (brand IS NULL OR brand=''),checked_at DESC) AS known_brand,
      FIRST_VALUE(CASE WHEN NOT ${unclassified} THEN product_group END) OVER (PARTITION BY item_id,product_code
        ORDER BY ${unclassified},checked_at DESC) AS known_group
    FROM observations
  ), comparison AS (
    SELECT c.name,c.item_id AS itemId,c.product_code AS productCode,c.category,c.price,c.original,c.checked_at AS checkedAt,c.url,
      COALESCE(NULLIF(c.brand,''),NULLIF(c.known_brand,'')) AS brand,
      COALESCE(c.known_group,${groupName}) AS "group",
      p.price AS previousPrice,p.checked_at AS previousCheckedAt,c.price-p.price AS delta,
      (c.price-p.price)*100.0/p.price AS deltaPercent
    FROM latest c LEFT JOIN latest p ON p.day=? AND p.seq=1 AND p.item_id=c.item_id AND p.product_code=c.product_code
    WHERE c.day=? AND c.seq=1 AND (?='' OR c.category=?)
  )`;
  const args=[day,previousDay,day,previousDay,source,day,previousDay,source,previousDay,day,category,category];
  const counts=await db.prepare(sql+` SELECT COUNT(*) AS observed,COUNT(previousPrice) AS matched,
    (SELECT COUNT(*) FROM latest WHERE day=? AND seq=1 AND (?='' OR category=?)) AS baseline FROM comparison`)
    .bind(...args,previousDay,category,category).first();
  const filtered=await comparisonPage(db,sql,'comparison',args,q,{limit,offset,defaultDirection:'all'});
  return {day,previousDay,source,offset,limit,...counts,...filtered,rows:filtered.rows.map(row=>({...row,source}))};
}

export async function dailyScanChanges(url,db){
  if(!db)throw Error('Chưa cấu hình kho quét hằng ngày');
  const q=url.searchParams,day=q.get('day');
  const view=q.get('view')||'changes';
  if(view==='yesterday')return dailyCompareYesterday(q,db);
  const source=q.get('source')||(view==='deals'?'all':'tgdd');
  const limit=Number(q.get('limit')||(view==='deals'?20:50)),offset=Number(q.get('offset')||0);
  const perGroup=Number(q.get('perGroup')||5);
  const sourceAllowed=DAILY_SOURCES.includes(source)||(source==='all'&&view==='deals');
  if((day!=null&&!dailyValidDay(day))||!sourceAllowed||!['changes','prices','deals'].includes(view)||
    !Number.isInteger(limit)||limit<1||limit>100||!Number.isInteger(offset)||offset<0||offset>100000||
    !Number.isInteger(perGroup)||perGroup<2||perGroup>5){
    throw dailyBadRequest('Ngày, nguồn giá hoặc trang kết quả không hợp lệ');
  }
  const run=await dailySnapshot(db,q.get('run'),day);
  const base={day:run?.day??day??dailyDate(Date.now()),slot:run?.slot??null,source,view,observed:0,matched:0};
  const empty={total:0,hasMore:false,rows:[],...(view==='deals'?{groups:[],perGroup}:{}),...(view==='changes'?{facets:emptyFacets}:{})};
  if(!run)return {...base,previousDay:null,previousSlot:null,previousStatus:null,previousAvailable:false,...empty};
  let previous=await dailyPreviousSnapshot(db,run);
  const against=q.get('against');
  if(against){
    const baseline=await dailySnapshot(db,against);
    if(baseline.scheduled_at>=run.scheduled_at||baseline.status==='running')throw dailyBadRequest('Chọn lượt đã lưu trước lượt quét hiện tại.');
    previous={day:baseline.day,slot:baseline.slot,status:baseline.status,key:baseline.slot==='legacy'?baseline.day:baseline.id};
  }
  const summary={...base,runId:run.id,previousDay:previous.day,previousSlot:previous.slot,
    previousAvailable:!!previous.key,previousStatus:previous.status};
  const query=dailySnapshotQuery(run,previous,source);
  const observed=await db.prepare(query.sql+` SELECT COUNT(*) AS observed,COUNT(previousPrice) AS matched,
    COUNT(CASE WHEN delta!=0 THEN 1 END) AS changed FROM observed_prices`).bind(...query.args).first();
  summary.observed=observed.observed;
  summary.matched=observed.matched;
  if(view==='deals'){
    if(run.status==='running')return {...summary,...empty,pending:true};
    return {...summary,...await dailyRankedDeals(db,query,limit,offset,perGroup)};
  }
  if(view==='changes'){
    const manual=dailyManualPrices(source);
    const groupName=dailyCategorySql(source,'o.category');
    const sql=`${query.sql}, manual_meta AS (
      SELECT ${manual.item} AS itemId,${manual.code} AS productCode,${manual.brand} AS brand,${manual.group} AS product_group,
        ROW_NUMBER() OVER (PARTITION BY ${manual.item},${manual.code} ORDER BY checked_at DESC) AS seq
      FROM ${manual.table} WHERE day IN (?,?)
    ), comparison AS (
      SELECT o.*,COALESCE(NULLIF(o.saved_brand,''),NULLIF(o.previous_brand,''),NULLIF(m.brand,'')) AS brand,
        COALESCE(CASE WHEN o.product_group NOT IN ('','Chưa phân nhóm',o.category,${groupName}) THEN o.product_group END,
          NULLIF(NULLIF(m.product_group,''),'Chưa phân nhóm'),
          NULLIF(o.previous_group,''),${groupName}) AS "group"
      FROM observed_prices o LEFT JOIN manual_meta m ON m.seq=1 AND m.itemId=o.itemId AND m.productCode=o.productCode
    )`;
    const filtered=await comparisonPage(db,sql,'comparison',[...query.args,run.day,previous.day],q,{limit,offset,defaultDirection:'changed'});
    return {...summary,...filtered,rows:filtered.rows.map(row=>dailyPublicPrice(row,query.legacy))};
  }
  const result=await db.prepare(`${query.sql} SELECT * FROM observed_prices
    ORDER BY name COLLATE NOCASE,itemId LIMIT ? OFFSET ?`).bind(...query.args,limit,offset).all();
  const total=observed.observed;
  const rows=result.results.map(row=>dailyPublicPrice(row,query.legacy));
  return {...summary,total,hasMore:offset+rows.length<total,rows};
}
