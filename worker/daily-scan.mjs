import {api,SECTORS} from './core.mjs';
import {DMX_SECTORS} from './dmx-categories.mjs';
import {usedApi,USED_CATEGORIES} from './used.mjs';

const DAILY_SOURCES=['tgdd','dmx','used'];
const DAILY_PAGE_LIMIT=100;
const DAILY_RETENTION_DAYS=30;
const DAILY_LEASE_MS=90000;
const DAILY_RETRIES=2;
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
    const guard=leaseToken?' WHERE EXISTS (SELECT 1 FROM radar_daily_scan_runs WHERE id=? AND lease_token=?)':'';
    const args=batch.flatMap(job=>dailyJobValues(runId,job));
    if(leaseToken)args.push(runId,leaseToken);
    statements.push(db.prepare(`INSERT OR IGNORE INTO radar_daily_scan_jobs
      (run_id,job_key,source,kind,category,label,page,model,cate_code)
      SELECT * FROM (VALUES ${batch.map(()=>'(?,?,?,?,?,?,?,?,?)').join(',')})${guard}`).bind(...args));
  }
  return statements;
}

async function dailyEnsureRun(db,day,now){
  const id='daily-'+day;
  if(await db.prepare('SELECT id FROM radar_daily_scan_runs WHERE id=?').bind(id).first())return id;
  const jobs=DAILY_SOURCES.flatMap(source=>DAILY_DIMS[source].categories.map(({id:category,name:label})=>({
    source,kind:DAILY_DIMS[source].kind,category,label,page:0
  })));
  await db.batch([
    db.prepare(`UPDATE radar_daily_scan_runs
      SET status='partial',updated_at=?,finished_at=?,lease_token=NULL,lease_until=NULL
      WHERE day<? AND status='running' AND COALESCE(lease_until,0)<=?`).bind(now,now,day,Date.now()),
    db.prepare('DELETE FROM radar_daily_scan_runs WHERE day<?').bind(dailyDayBefore(day,DAILY_RETENTION_DAYS-1)),
    db.prepare("INSERT OR IGNORE INTO radar_daily_scan_runs (id,day,status,started_at,updated_at) VALUES (?,?,'running',?,?)").bind(id,day,now,now),
    ...dailyInsertJobs(db,id,jobs)
  ]);
  return id;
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
    return [{
      itemId,code,category:job.category,name:String(product.name||code).slice(0,240),price:product.price,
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

function dailyInsertPrices(db,day,source,rows,runId,token){
  const statements=[];
  // The lease guard prevents a stale runner from writing after another caller takes over.
  for(let i=0;i<rows.length;i+=9){
    const batch=rows.slice(i,i+9);
    const values=batch.flatMap(row=>[day,source,row.itemId,row.code,row.category,row.name,row.price,row.original,row.checkedAt,row.url]);
    statements.push(db.prepare(`INSERT INTO radar_daily_scan_prices
      (day,source,item_id,product_code,category,name,price,original,checked_at,url)
      SELECT * FROM (VALUES ${batch.map(()=>'(?,?,?,?,?,?,?,?,?,?)').join(',')})
      WHERE EXISTS (SELECT 1 FROM radar_daily_scan_runs WHERE id=? AND lease_token=?)
      ON CONFLICT(day,source,item_id) DO UPDATE SET
        product_code=excluded.product_code, category=excluded.category, name=excluded.name, price=excluded.price,
        original=excluded.original, checked_at=excluded.checked_at, url=excluded.url
      WHERE excluded.checked_at>radar_daily_scan_prices.checked_at`).bind(...values,runId,token));
  }
  return statements;
}

async function dailyCommitJob(db,day,runId,leaseToken,job,result){
  const attempts=job.attempts+1;
  const status=result.error?(attempts>=DAILY_RETRIES?'failed':'queued'):result.issue?'failed':'complete';
  const mark=db.prepare(`UPDATE radar_daily_scan_jobs SET attempts=?,status=?,message=?
    WHERE run_id=? AND job_key=? AND status='queued'
      AND EXISTS (SELECT 1 FROM radar_daily_scan_runs WHERE id=? AND lease_token=?)`)
    .bind(attempts,status,result.error||result.issue||null,runId,job.job_key,runId,leaseToken);
  const prices=dailyInsertPrices(db,day,job.source,result.rows||[],runId,leaseToken);
  const children=dailyInsertJobs(db,runId,result.children||[],leaseToken);
  // Keep the job queued until all chunks are durable. Its prices and descendants have stable keys.
  const writes=[...prices,...children,mark];
  for(let i=0;i<writes.length;i+=35)await db.batch(writes.slice(i,i+35));
}

function dailyOrder(){
  return "CASE source WHEN 'tgdd' THEN 0 WHEN 'dmx' THEN 1 ELSE 2 END";
}

async function dailyReadRuns(db,runId=null){
  const where=runId?'WHERE r.id=?':'';
  const args=runId?[runId]:[];
  const fetched=await db.prepare(`SELECT r.id,r.day,r.status,r.started_at,r.updated_at,r.finished_at,
    (SELECT COUNT(*) FROM radar_daily_scan_prices WHERE day=r.day AND source='tgdd') AS tgdd,
    (SELECT COUNT(*) FROM radar_daily_scan_prices WHERE day=r.day AND source='dmx') AS dmx,
    (SELECT COUNT(*) FROM radar_daily_scan_prices WHERE day=r.day AND source='used') AS used,
    (SELECT COUNT(*) FROM radar_daily_scan_jobs WHERE run_id=r.id AND status='queued') AS remaining,
    (SELECT COUNT(*) FROM radar_daily_scan_jobs WHERE run_id=r.id AND status='failed') AS failed
    FROM radar_daily_scan_runs r ${where} ORDER BY day DESC LIMIT 30`).bind(...args).all();
  if(!fetched.results.length)return {runs:[]};
  const ids=fetched.results.map(run=>run.id);
  const errorsById=new Map(ids.map(id=>[id,[]]));
  const errors=await db.prepare(`SELECT run_id,source,label,page,message FROM (
    SELECT run_id,source,label,page,message,
      ROW_NUMBER() OVER(PARTITION BY run_id ORDER BY ${dailyOrder()}, label, page) AS rank
    FROM radar_daily_scan_jobs WHERE status='failed' AND run_id IN (${ids.map(()=>'?').join(',')})
  ) WHERE rank<=20 ORDER BY run_id,rank`).bind(...ids).all();
  for(const item of errors.results)errorsById.get(item.run_id).push({
    source:item.source,label:item.label+' · trang '+(item.page+1),message:item.message
  });
  return {runs:fetched.results.map(r=>({
    id:r.id,day:r.day,status:r.status,startedAt:r.started_at,updatedAt:r.updated_at,finishedAt:r.finished_at,
    counts:{tgdd:r.tgdd,dmx:r.dmx,used:r.used},remaining:r.remaining,failed:r.failed,errors:errorsById.get(r.id)
  }))};
}

export async function listDailyScanRuns(db){
  if(!db)throw Error('Chưa cấu hình kho quét hằng ngày');
  return dailyReadRuns(db);
}

export async function advanceDailyScan(db,{
  now=Date.now(),ctx,maxRequests=40,timeBudgetMs=18000,catalogApi=api,usedCatalogApi=usedApi
}={}){
  if(!db)throw Error('Chưa cấu hình kho quét hằng ngày');
  const openedAt=Date.now();
  const day=dailyDate(now);
  const id=await dailyEnsureRun(db,day,now);
  const leaseToken=crypto.randomUUID();
  const acquired=await db.prepare(`UPDATE radar_daily_scan_runs SET lease_token=?,lease_until=?,updated_at=?
    WHERE id=? AND status='running' AND COALESCE(lease_until,0)<=? RETURNING id`)
    .bind(leaseToken,Date.now()+DAILY_LEASE_MS,now,id,Date.now()).first();
  if(!acquired){
    const run=(await dailyReadRuns(db,id)).runs[0];
    return {...run,busy:run.status==='running',pagesProcessed:0};
  }
  let requests=0;
  try{
    while(requests<maxRequests&&(requests===0||Date.now()-openedAt<timeBudgetMs)){
      const pending=await db.prepare(`SELECT job_key,source,kind,category,label,page,model,cate_code,attempts
        FROM radar_daily_scan_jobs WHERE run_id=? AND status='queued'
        ORDER BY attempts, ${dailyOrder()}, job_key LIMIT ?`).bind(id,Math.min(5,maxRequests-requests)).all();
      if(!pending.results.length)break;
      const results=await Promise.all(pending.results.map(job=>dailyReadJob(job,id,ctx,catalogApi,usedCatalogApi,db)));
      for(let i=0;i<pending.results.length;i++)await dailyCommitJob(db,day,id,leaseToken,pending.results[i],results[i]);
      requests+=pending.results.length;
    }
    const finishedAt=Date.now();
    await db.prepare(`UPDATE radar_daily_scan_runs SET
      updated_at=?,
      finished_at=CASE WHEN EXISTS (SELECT 1 FROM radar_daily_scan_jobs WHERE run_id=? AND status='queued') THEN NULL ELSE ? END,
      status=CASE WHEN EXISTS (SELECT 1 FROM radar_daily_scan_jobs WHERE run_id=? AND status='queued') THEN 'running'
        WHEN EXISTS (SELECT 1 FROM radar_daily_scan_jobs WHERE run_id=? AND status='failed') THEN 'partial' ELSE 'complete' END
      WHERE id=? AND lease_token=?`).bind(finishedAt,id,finishedAt,id,id,id,leaseToken).run();
  }finally{
    await db.prepare('UPDATE radar_daily_scan_runs SET lease_token=NULL,lease_until=NULL WHERE id=? AND lease_token=?').bind(id,leaseToken).run();
  }
  return {...(await dailyReadRuns(db,id)).runs[0],pagesProcessed:requests};
}

export async function dailyScanChanges(url,db){
  if(!db)throw Error('Chưa cấu hình kho quét hằng ngày');
  const q=url.searchParams;
  const day=q.get('day')||(await db.prepare('SELECT day FROM radar_daily_scan_runs ORDER BY day DESC LIMIT 1').first())?.day||dailyDate(Date.now());
  const source=q.get('source')||'tgdd';
  const view=q.get('view')||'changes';
  const limit=Number(q.get('limit')||50),offset=Number(q.get('offset')||0);
  if(!dailyValidDay(day)||!DAILY_SOURCES.includes(source)||!['changes','prices'].includes(view)||
    !Number.isInteger(limit)||limit<1||limit>100||!Number.isInteger(offset)||offset<0||offset>100000){
    const error=Error('Ngày, nguồn giá hoặc trang kết quả không hợp lệ');
    error.status=400;
    throw error;
  }
  const previousDay=dailyDayBefore(day);
  const join=`FROM radar_daily_scan_prices current
    LEFT JOIN radar_daily_scan_prices prior
      ON prior.day=? AND prior.source=current.source AND prior.item_id=current.item_id AND prior.product_code=current.product_code
    WHERE current.day=? AND current.source=?`;
  const args=[previousDay,day,source];
  const {observed,matched,changed}=await db.prepare(`SELECT COUNT(*) AS observed,COUNT(prior.item_id) AS matched,
    COUNT(CASE WHEN current.price!=prior.price THEN 1 END) AS changed ${join}`).bind(...args).first();
  const changes=view==='changes';
  const filter=changes?' AND current.price!=prior.price':'';
  const order=changes?'ABS(current.price-prior.price) DESC, current.name ASC':'current.name COLLATE NOCASE ASC';
  const result=await db.prepare(`SELECT current.name,current.product_code AS productCode,current.category,
    current.price,current.original,prior.price AS previousPrice,current.price-prior.price AS delta,
    (current.price-prior.price)*100.0/prior.price AS deltaPercent,current.checked_at AS checkedAt,current.url
    ${join}${filter} ORDER BY ${order},current.item_id LIMIT ? OFFSET ?`).bind(...args,limit,offset).all();
  const total=changes?changed:observed;
  return {day,previousDay,source,view,observed,matched,total,hasMore:offset+result.results.length<total,rows:result.results};
}
