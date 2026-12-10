import {cached} from './core.mjs';
export const USED_CATEGORIES=[
  ['tu-lanh','Tủ lạnh'],['tivi','Tivi'],['may-giat','Máy giặt'],['may-lanh','Máy lạnh'],
  ['may-say-quan-ao','Máy sấy quần áo'],['tu-dong','Tủ đông / tủ mát'],
  ['may-loc-nuoc','Máy lọc nước'],['may-nuoc-nong','Máy nước nóng'],['may-rua-chen','Máy rửa chén'],
  ['dien-gia-dung','Điện gia dụng'],['noi-com-dien','Nồi cơm điện'],['noi-chien-khong-dau','Nồi chiên không dầu'],
  ['bep-tu','Bếp từ'],['bep-hong-ngoai','Bếp hồng ngoại'],['bep-ga','Bếp ga'],
  ['binh-dun-sieu-toc','Ấm siêu tốc'],['may-xay-sinh-to','Máy xay sinh tố'],['may-ep-trai-cay','Máy ép trái cây'],
  ['quat','Quạt'],['quat-dieu-hoa','Quạt điều hòa'],
  ['dien-thoai','Điện thoại'],['laptop','Laptop'],['may-tinh-bang','Tablet'],['phu-kien','Phụ kiện'],
  ['cay-nuoc-nong-lanh','Cây nước nóng lạnh'],['man-hinh-may-tinh','Màn hình máy tính'],
  ['may-in','Máy in'],['may-say-toc','Máy sấy tóc'],['may-tinh-nguyen-bo','Máy tính để bàn'],
  ['quat-tran','Quạt trần'],['xe-dap','Xe đạp'],['dong-ho','Đồng hồ']
].map(([id,name])=>({id,name}));
export function usedDay(value=Date.now()){return new Date(new Date(value).getTime()+7*3600000).toISOString().slice(0,10)}
async function usedSource(path,body,fresh=false){return cached('used:'+path+':'+JSON.stringify(body),async()=>{
  let r;const started=Date.now();for(let attempt=0;attempt<2;attempt++){try{r=await fetch('https://api.dienmayxanh.com/gw/mwg-utilities/api/used-product/'+path,{method:'POST',headers:{'Content-Type':'application/json','User-Agent':'Mozilla/5.0 (compatible; RadarUuDai/1.0)',os:'WebDMX',siteid:'2',platform:'1',provinceid:'1020',deviceid:'radar-public-web'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)});break}catch(e){if(attempt||!(e instanceof TypeError)||Date.now()-started>3000)throw e;await new Promise(resolve=>setTimeout(resolve,400))}}
  if(!r.ok)throw Error('Nguồn máy cũ trả HTTP '+r.status);const j=await r.json();if(j.code!==0||!j.data)throw Error('Chưa đọc được nguồn máy cũ');return {data:j.data,checkedAt:new Date().toISOString()}},null,fresh)}
export function normalizeUsed(p,category,checkedAt){
  if(!/^\d{1,15}$/.test(String(p.oldId||''))||!/^\d{6,30}$/.test(String(p.productCode||''))||Number(p.provinceId)!==1020||Number(p.siteId)!==2||!(Number(p.quantity)>0)||p.isLocking===true||![2,4,7,8].includes(Number(p.inventoryStatusId))||!(Number(p.storeId)>0))return null;
  const price=Number(p.priceAfterPromotion),original=Number.isFinite(Number(p.productPrice))&&Number(p.productPrice)>0?Number(p.productPrice):null;if(!Number.isFinite(price)||price<=0)return null;
  const slug=String(p.productUrl||'');if(!/^[a-z0-9-]+$/.test(slug)||!/^\d+$/.test(String(p.modelCode||'')))return null;
  const url=new URL('/may-doi-tra/'+category+'/'+slug+'/detail','https://www.dienmayxanh.com');url.search=new URLSearchParams({oldid:String(p.oldId),pid:String(p.modelCode),type:String(p.inventoryStatusId)}).toString();
  return {unitId:String(p.oldId),productCode:String(p.productCode),modelCode:String(p.modelCode),name:p.productName||p.modelName||'Máy cũ',model:p.modelName||p.productName||'',category,group:p.category?.categoryName||'',brand:p.brand?.brandName||p.manufacturerName||'',price,original,amount:original===null?null:Math.max(0,original-price),percent:original===null?null:(original-price)*100/original,condition:({2:'Đã sử dụng',4:'Hàng thu mua',7:'Trưng bày',8:'Thanh lý'}[p.inventoryStatusId]||'Máy cũ')+(p.status?' · '+p.status:''),inventoryStatusId:Number(p.inventoryStatusId),storeId:Number(p.storeId),storeName:p.storeName||'',storeAddress:p.storeAddress||'',wardName:p.wardName||'',warranty:p.warrantyInfo||p.warrantyStatus||'',url:url.href,image:/^https:\/\/(?:cdn|cdnv2)\.tgdd\.vn\//.test(p.representImage||'')?p.representImage:'',checkedAt};
}
export async function saveUsed(db,products,stamp,scanId){
  if(!db)throw Error('Chưa có kho lịch sử máy cũ');const day=usedDay(stamp),statements=[];
  const unique=[...new Map(products.map(p=>[p.unitId,{...p,amount:p.original>0?Math.max(0,p.original-p.price):null,percent:p.original>0?(p.original-p.price)*100/p.original:null}])).values()];
  for(let i=0;i<unique.length;i+=10){const rows=unique.slice(i,i+10),values=rows.flatMap(p=>[day,p.unitId,p.productCode,p.category,p.price,p.original,stamp,JSON.stringify(p)]);
    statements.push(db.prepare(`INSERT INTO radar_used_prices(day,unit_id,product_code,category,price,original,checked_at,product_json) VALUES ${rows.map(()=>'(?,?,?,?,?,?,?,?)').join(',')} ON CONFLICT(day,unit_id) DO UPDATE SET product_code=excluded.product_code,category=excluded.category,price=excluded.price,original=excluded.original,checked_at=excluded.checked_at,product_json=excluded.product_json WHERE excluded.checked_at>radar_used_prices.checked_at`).bind(...values));
    statements.push(db.prepare(`INSERT INTO radar_used_scan_items(scan_id,day,unit_id,product_code,category,price,original,checked_at,product_json) VALUES ${rows.map(()=>'(?,?,?,?,?,?,?,?,?)').join(',')} ON CONFLICT(scan_id,unit_id) DO UPDATE SET price=excluded.price,original=excluded.original,checked_at=excluded.checked_at,product_json=excluded.product_json WHERE excluded.checked_at>radar_used_scan_items.checked_at`).bind(...rows.flatMap(p=>[scanId,day,p.unitId,p.productCode,p.category,p.price,p.original,stamp,JSON.stringify(p)])));
  }if(statements.length)await db.batch(statements);
}
export async function compareUsed(url,db,now=Date.now()){
  if(!db)throw Error('Chưa có kho lịch sử máy cũ');const q=url.searchParams,date=q.get('date')||usedDay(now-86400000),today=usedDay(now),scanId=q.get('scan')||'',view=q.get('view')||'qualified',offset=Number(q.get('offset')||0),limit=Number(q.get('limit')||50);
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(scanId)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||date>=today||!['qualified','missing','discounted'].includes(view)||!Number.isInteger(offset)||offset<0||offset>100000||!Number.isInteger(limit)||limit<1||limit>100)throw Error('Ngày đối chiếu hoặc bộ lọc máy cũ không hợp lệ');
  let where='c.scan_id=? AND c.day=?',args=[scanId,today];const brand=q.get('brand');if(brand){if(brand.length>180)throw Error('Tên hãng quá dài');where+=" AND json_extract(c.product_json,'$.brand')=?";args.push(brand)}
  const join=`FROM radar_used_scan_items c LEFT JOIN radar_used_prices b ON b.day=? AND b.unit_id=c.unit_id AND b.product_code=c.product_code WHERE ${where}`;
  const stats=await db.prepare(`SELECT COUNT(*) AS scanned,SUM(CASE WHEN c.original>0 AND (c.original-c.price)*100.0/c.original>50 THEN 1 ELSE 0 END) AS discounted,SUM(CASE WHEN b.unit_id IS NULL THEN 1 ELSE 0 END) AS missing ${join}`).bind(date,...args).first();
  const condition=' AND c.original>0 AND (c.original-c.price)*100.0/c.original>50'+(view==='qualified'?' AND b.price>0 AND (b.price-c.price)*100.0/b.price>10':view==='missing'?' AND b.unit_id IS NULL':'');
  const total=await db.prepare('SELECT COUNT(*) AS n '+join+condition).bind(date,...args).first();
  const result=await db.prepare(`SELECT c.product_json,b.price AS previous_price,b.checked_at AS previous_checked_at,CASE WHEN b.price>0 THEN (b.price-c.price)*100.0/b.price ELSE NULL END AS extra_percent ${join}${condition} ORDER BY extra_percent DESC,(c.original-c.price)*100.0/c.original DESC,c.unit_id ASC LIMIT ? OFFSET ?`).bind(date,...args,limit,offset).all();
  return {today,date,view,stats,total:total.n,rows:result.results.map(r=>({...JSON.parse(r.product_json),previousPrice:r.previous_price,previousCheckedAt:r.previous_checked_at,extraPercent:r.extra_percent})),offset,nextOffset:offset+result.results.length,hasMore:offset+result.results.length<total.n};
}
export async function usedApi(url,db,{fresh=false,save=true}={}){
  const q=url.searchParams,path=url.pathname;if(path==='/api/used/config'){if(db)await db.prepare('DELETE FROM radar_used_scan_items WHERE day<?').bind(usedDay(Date.now()-3*86400000)).run();return {categories:USED_CATEGORIES,provinceId:1020}};
  if(path==='/api/used/compare')return compareUsed(url,db);
  const category=q.get('category'),page=Number(q.get('page')||0);if(!USED_CATEGORIES.some(c=>c.id===category)||!Number.isInteger(page)||page<0||page>100)throw Error('Ngành hoặc trang máy cũ không hợp lệ');
  if(path==='/api/used/groups'){const {data:d,checkedAt}=await usedSource('category/by-url',{provinceId:1020,wardId:0,type:-1,curl:category,o:4,pi:page,ps:20},fresh);if(!Array.isArray(d.items)||!Number.isFinite(d.remain))throw Error('Nguồn thay đổi danh mục máy cũ');const groups=[...new Map(d.items.filter(p=>/^\d+$/.test(String(p.modelCode||''))).map(p=>[String(p.modelCode),{modelCode:String(p.modelCode),cateCode:String(p.category?.categoryCode||d.cateCode),name:p.modelName||p.productName}])).values()];return {groups,total:d.total,remaining:d.remain,scanned:d.items.length,checkedAt}}
  if(path==='/api/used/items'){const model=q.get('model'),cate=q.get('cate'),scan=q.get('scan');if(!/^\d{1,15}$/.test(model||'')||!/^\d{1,10}$/.test(cate||'')||!/^[a-zA-Z0-9_-]{1,80}$/.test(scan||''))throw Error('Mã model máy cũ không hợp lệ');const {data:d,checkedAt}=await usedSource('imei-list',{provinceId:1020,wardId:0,type:-1,cateCode:cate,modelCode:model,productCode:null,colorIds:[],isHavePromotion:false,pi:page},fresh);if(!Array.isArray(d.items)||!Number.isFinite(d.total)||(!Number.isFinite(d.pageSize)||d.pageSize<=0))throw Error('Nguồn thay đổi danh sách máy cũ');const products=d.items.map(p=>normalizeUsed(p,category,checkedAt)).filter(Boolean);if(save)await saveUsed(db,products,checkedAt,scan);return {products,total:d.total,scanned:d.items.length,remaining:Math.max(0,d.total-(page+1)*d.pageSize),skipped:d.items.length-products.length,checkedAt}}
  throw Error('Không có API máy cũ này');
}
