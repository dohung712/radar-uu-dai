import {api} from './core.mjs';
import {usedApi} from './used.mjs';
function historyStorage(db,id='tgdd'){if(!['tgdd','dmx'].includes(id))throw Error('Nguồn giá không hợp lệ');const table=id==='dmx'?'radar_dmx_prices':'radar_prices';return {prepare:sql=>db.prepare(sql.replaceAll('radar_prices',table)),batch:statements=>db.batch(statements)}}
export function historyDate(value=Date.now()){return new Date(new Date(value).getTime()+7*3600000).toISOString().slice(0,10)}
export async function recordPrices(db,products,checkedAt,retailerId='tgdd'){
  if(!db)throw Error('Chưa cấu hình kho lịch sử giá');
  db=historyStorage(db,retailerId);
  const stamp=new Date(checkedAt).toISOString(),day=historyDate(stamp);
  const values=p=>{const observed=p.priceCheckedAt?new Date(p.priceCheckedAt).toISOString():stamp;return [observed===stamp?day:historyDate(observed),p.code,p.sector,p.group,p.brand,p.price,observed,JSON.stringify({...p,priceCheckedAt:observed})]};
  const ps=[...new Map(products.filter(p=>/^\d{6,30}$/.test(p.code)&&Number.isFinite(p.price)&&p.price>0).map(p=>[p.code,p])).values()];
  // 12 rows × 8 values stays below D1's 100-parameter limit and avoids a query per product.
  const statements=[];
  for(let i=0;i<ps.length;i+=12){const rows=ps.slice(i,i+12);statements.push(db.prepare(`INSERT INTO radar_prices(day,code,sector,product_group,brand,price,checked_at,product_json) VALUES ${rows.map(()=>'(?,?,?,?,?,?,?,?)').join(',')} ON CONFLICT(day,code) DO UPDATE SET sector=excluded.sector,product_group=excluded.product_group,brand=excluded.brand,price=excluded.price,checked_at=excluded.checked_at,product_json=excluded.product_json WHERE excluded.checked_at > radar_prices.checked_at`).bind(...rows.flatMap(values)))}
  for(let i=0;i<statements.length;i+=40)await db.batch(statements.slice(i,i+40));
}
export async function historyApi(url,db,now=Date.now()){
  if(!db)throw Error('Chưa cấu hình kho lịch sử giá');
  db=historyStorage(db,url.searchParams.get('retailer')||'tgdd');
  const today=historyDate(now),q=url.searchParams,date=q.get('date')||historyDate(now-86400000);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||date>=today)throw Error('Chọn ngày đối chiếu hợp lệ trước hôm nay');
  const direction=q.get('direction')||'down',sort=q.get('sort')||'amount';
  const offset=Number(q.get('offset')||0),limit=Number(q.get('limit')||50);
  if(!['up','down'].includes(direction)||!['amount','percent'].includes(sort)||!Number.isInteger(offset)||offset<0||offset>100000||!Number.isInteger(limit)||limit<1||limit>100)throw Error('Tham số xếp hạng không hợp lệ');
  let where='c.day=?';const args=[today];
  for(const [param,col]of [['sector','sector'],['group','product_group'],['brand','brand']]){const v=q.get(param);if(v&&v!=='all'){if(v.length>180)throw Error('Bộ lọc quá dài');where+=' AND c.'+col+'=?';args.push(v)}}
  const coverage=await db.prepare(`SELECT COUNT(*) AS today, COUNT(b.code) AS matched FROM radar_prices c LEFT JOIN radar_prices b ON b.day=? AND b.code=c.code WHERE ${where}`).bind(date,...args).first();
  const base=await db.prepare('SELECT COUNT(*) AS count FROM radar_prices WHERE day=?').bind(date).first();
  const joined=`FROM radar_prices c JOIN radar_prices b ON b.code=c.code AND b.day=? WHERE ${where} AND c.price ${direction==='up'?'>':'<'} b.price`;
  const bindings=[date,...args],total=await db.prepare('SELECT COUNT(*) AS count '+joined).bind(...bindings).first();
  const order=sort==='percent'?'ABS((c.price-b.price)/b.price)':'ABS(c.price-b.price)';
  const result=await db.prepare(`SELECT c.product_json, c.checked_at, b.price AS previous_price, b.checked_at AS previous_checked_at, c.price-b.price AS delta, (c.price-b.price)*100.0/b.price AS delta_percent ${joined} ORDER BY ${order} DESC, ABS(c.price-b.price) DESC, c.code ASC LIMIT ? OFFSET ?`).bind(...bindings,limit,offset).all();
  const rows=result.results.map(r=>({...JSON.parse(r.product_json),priceCheckedAt:r.checked_at,previousPrice:r.previous_price,previousCheckedAt:r.previous_checked_at,delta:r.delta,deltaPercent:r.delta_percent}));
  return {today,date,direction,sort,rows,total:total.count,coverage:{...coverage,baseline:base.count},offset,nextOffset:offset+rows.length,hasMore:offset+rows.length<total.count};
}
export async function radarApi(url,ctx,env={},{fresh=false,saveHistory=true}={}){
  if(url.pathname.startsWith('/api/used/'))return usedApi(url,env.DB,{fresh});
  if(url.pathname==='/api/price-history')return historyApi(url,env.DB);
  const result=await api(url,ctx,{fresh});
  if(saveHistory&&['/api/catalog','/api/product','/api/variants'].includes(url.pathname)){
    try{await recordPrices(env.DB,result.products||(result.product?[result.product]:[]),result.checkedAt,url.searchParams.get('retailer')||'tgdd');result.historySaved=true}
    catch{result.historySaved=false;result.historyWarning='Đọc giá thành công nhưng chưa lưu được lịch sử. Hãy thử quét lại; lần này có thể thiếu trong bảng so sánh theo ngày.'}
  }
  return result;
}
