import {SCAN_GROUPS} from './scan-groups.mjs';
import {DMX_SECTORS,DMX_GROUPS} from './dmx-categories.mjs';
import {DELIVERY_DESTINATION,qualifyDelivery} from './delivery.mjs';
export const SECTORS = [
  {id:'dtdd',name:'Điện thoại',icon:'▯'},
  {id:'laptop',name:'Laptop',icon:'▱'},
  {id:'may-tinh-bang',name:'Tablet',icon:'▣'},
  {id:'dong-ho-thong-minh',name:'Smartwatch',icon:'◷'},
  {id:'dong-ho',name:'Đồng hồ',icon:'◴'},
  {id:'phu-kien',name:'Phụ kiện',icon:'⌁'},
  {id:'pc-may-in',name:'PC · Màn hình · Máy in',icon:'▤'},
  {id:'may-doc-sach',name:'Máy đọc sách',icon:'▥'},
];
export const BASE='https://api.thegioididong.com/gw/bus-tgdd-tmdt/api';
export const RETAILERS={tgdd:{id:'tgdd',name:'Thế Giới Di Động',home:'https://www.thegioididong.com/',base:BASE,siteId:1,os:'WebTGDD'},dmx:{id:'dmx',name:'Điện Máy Xanh',home:'https://www.dienmayxanh.com/',base:'https://api.dienmayxanh.com/gw/bus-dmx-tmdt/api',siteId:2,os:'WebDMX'}};
export function getRetailer(id='tgdd'){if(!Object.hasOwn(RETAILERS,id))throw Error('Nguồn giá không hợp lệ');return RETAILERS[id]}
export const TTL=120000;
const memory=new Map();
const deliveryProducts=new Map();
function rememberDelivery(p){if(p?.retailer!=='dmx')return;deliveryProducts.set(p.code,{product:p,at:Date.now()});if(deliveryProducts.size>3000)deliveryProducts.delete(deliveryProducts.keys().next().value)}
async function dmxDelivery(code){
  let p=deliveryProducts.get(code);p=p&&Date.now()-p.at<TTL?p.product:null;
  if(!p){const raw=await source('/Product/GetProductDetail',{productCode:code,provinceId:1020},fetch,'GET','dmx');if(String(raw.productCode)!==code)throw Error('Nguồn trả sai mã giao hàng');p=normalize(raw,raw.categoryUrl||'',Date.now(),'dmx');rememberDelivery(p)}
  const info=p?.deliveryInfo;
  if(!p||!info?.modelCode||!info.inventoryStatusId||!info.orderTypeId)return {...DELIVERY_DESTINATION,eligible:false,status:'unknown',latestAt:null};
  const dest=DELIVERY_DESTINATION;
  const options=await source('/Product/GetLogisticInfos',{sellerId:0,deliveryAddressInfo:{provinceId:dest.provinceId,districtId:dest.districtId,wardId:dest.wardId,coordinates:{deliveryAddress:dest.address,lat:0,lng:0}},ProductList:[{orderProductId:code,modelCode:info.modelCode,productId:code,inventoryStatusId:info.inventoryStatusId,quantity:1,orderTypeId:info.orderTypeId,salePrice:p.price,originalSalePrice:p.original,giftProductList:[],productScenarioType:0}]},fetch,'POST','dmx');
  return qualifyDelivery(options);
}
export function canonicalBrand(value){
  const name=String(value||'').trim();
  const aliases={'iphone (apple)':'Apple','ipad (apple)':'Apple','macbook':'Apple','hp':'HP','msi':'MSI','asus':'ASUS','oppo':'OPPO','vivo':'vivo'};
  return aliases[name.toLocaleLowerCase('vi')]||name||'Chưa rõ hãng';
}
export async function source(path,body,fetcher=fetch,method='POST',retailerId='tgdd'){
  const retailer=getRetailer(retailerId);
  const started=Date.now();let r;
  for(let attempt=0;attempt<2;attempt++){
    try{r=await fetcher(retailer.base+path+(method==='GET'?'?'+new URLSearchParams(body):''),{method,headers:{'Content-Type':'application/json','User-Agent':'Mozilla/5.0 (compatible; RadarUuDai/1.0)',os:retailer.os,siteid:String(retailer.siteId),platform:'1',provinceid:'1020',deviceid:'radar-public-web'},...(method==='GET'?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(25000)});break}
    catch(e){
      const transient=e instanceof TypeError||['ECONNRESET','EPIPE','EAI_AGAIN','UND_ERR_SOCKET'].includes(e.cause?.code);
      if(attempt||!transient||Date.now()-started>3000)throw e;
      await new Promise(resolve=>setTimeout(resolve,400));
    }
  }
  if(!r.ok)throw new Error('Nguồn trả HTTP '+r.status);
  const j=await r.json();if(j.code!==0||!j.data)throw new Error(j.message||'Nguồn trả dữ liệu không hợp lệ');return j.data;
}
export function normalize(p,sector,now=Date.now(),retailerId='tgdd'){
  const retailer=getRetailer(retailerId);
  // Use the ordinary sale price. Never add conditional vouchers, gifts or trade-in values.
  const valid=(p.productPrices||[]).filter(x=>x.scenario===0&&x.isCanBuy===true&&Number(x.price)>0&&!x.isSpecialPolicy&&!x.backtoSchool&&!x.isDiscountExtra&&!x.applyHourRange&&!x.applyDate&&(!x.startDate||Date.parse(x.startDate+'+07:00')<=now)&&(!x.endDate||Date.parse(x.endDate+'+07:00')>=now));
  const price=valid[0];if(!price||!p.productCode||!p.url||p.hiddenPrice)return null;
  const link=new URL(p.url,retailer.home);if(link.origin!==new URL(retailer.home).origin)return null;
  const sale=Number(price.price),original=Number(price.sysPrice)>0?Number(price.sysPrice):null,amount=original===null?null:Math.max(0,original-sale);
  return {...(retailer.id==='dmx'?{deliveryInfo:{modelCode:String(p.id||''),inventoryStatusId:price.inventoryStatusId,orderTypeId:price.orderTypeId,onlineStatusId:price.onlineStatusId}}:{}),retailer:retailer.id,retailerName:retailer.name,code:String(p.productCode),name:p.name,sector,group:p.cateName||'Chưa phân nhóm',brand:canonicalBrand(p.brand?.brandName),sourceBrand:p.brand?.brandName||'',model:p.productNameSKU?.trim()||p.modelName?.trim()||p.name,modelId:String(p.productIdRef||p.id||''),price:sale,original,amount,percent:original===null?null:amount/original*100,hasDiscount:amount>0,url:link.href,image:p.avatar||'',rating:p.rate||0,reviews:p.totalRate||0,variant:p.variantName||'',endsAt:price.endDate||null,priceLabel:price.label||'',warning:price.warningText||''};
}
export async function productDetail(code,sector,ctx,retailerId='tgdd',fresh=false){
  const retailer=getRetailer(retailerId);
  return cached(retailer.id+':detail:'+sector+':'+code,async()=>{
    const d=await source('/Product/GetProductDetail',{productCode:code,provinceId:1020},fetch,'GET',retailer.id);
    if(String(d.productCode)!==code)throw Error('Nguồn trả sai mã phiên bản');
    const labels=(d.filter||[]).flatMap(g=>g.values||[]).filter(v=>v.productCodes?.includes(code)).map(v=>v.name);
    const suffix=labels.filter(label=>!d.name?.replaceAll(' ','').includes(label.replaceAll(' ',''))).join(' / ');
    const p=normalize({...d,name:d.name+(suffix?' · '+suffix:''),cateName:d.categoryName,modelName:d.name,productNameSKU:d.name,variantName:labels.join(' / ')},sector,Date.now(),retailer.id);
    rememberDelivery(p);return {product:p?{...p,detailLookup:true}:null,variants:[...new Set([code,...(d.lstUrlMapProductCode||[]).map(v=>String(v.productCode))])],checkedAt:new Date().toISOString()};
  },ctx,fresh);
}
export function compare(a,b,metric='percent'){return b[metric]-a[metric]||b.amount-a.amount||a.price-b.price||a.code.localeCompare(b.code)}
export function filterStores(d){
  if(!Array.isArray(d.storeList))throw new Error('Nguồn thiếu danh sách tồn hàng');
  return d.storeList.filter(s=>Number(s.provinceID??s.provinceId)===1020&&s.isStockAvailable===true).map(s=>({id:s.storeID,name:s.additionalInfoValue||'',address:s.webAddress||'',oldAddress:s.webAddressOld||'',ward:s.wardName||'',map:s.googleMapLink||''}));
}
export async function cached(key,fn,ctx,fresh=false){
  const now=Date.now(),old=memory.get(key);if(!fresh&&old&&now-old.at<TTL)return old.value;
  // Sites isolates may expose a Cache API whose default getter is denied. Keep caching optional and in memory.
  const value=await fn();memory.set(key,{at:now,value});if(memory.size>5000)memory.delete(memory.keys().next().value);
  return value;
}
export async function api(url,ctx,{fresh=false}={}){
  const retailer=getRetailer(url.searchParams.get('retailer')||'tgdd'),retailerSectors=retailer.id==='dmx'?DMX_SECTORS:SECTORS,retailerGroups=retailer.id==='dmx'?DMX_GROUPS:SCAN_GROUPS;
  if(url.pathname==='/api/config')return {retailer:{id:retailer.id,name:retailer.name,home:retailer.home},retailers:Object.values(RETAILERS).map(({id,name,home})=>({id,name,home})),sectors:retailerSectors,scanGroups:retailerGroups,provinceId:1020,provinceName:'Đà Nẵng',refreshSeconds:0,cacheSeconds:120};
  if(['/api/product','/api/variants'].includes(url.pathname)){
    const code=url.searchParams.get('code'),sector=url.searchParams.get('sector');
    if(!/^\d{6,30}$/.test(code||'')||!retailerSectors.some(s=>s.id===sector))throw Error('Mã sản phẩm hoặc ngành không hợp lệ');
    const first=await productDetail(code,sector,ctx,retailer.id,fresh);
    if(url.pathname==='/api/product')return first;
    const codes=first.variants.slice(0,60),products=[],problems=[];let i=0;
    await Promise.all(Array.from({length:Math.min(3,codes.length)},async()=>{while(i<codes.length){const code=codes[i++];try{const j=code===codes[0]?first:await productDetail(code,sector,ctx,retailer.id,fresh);if(j.product)products.push({...j.product,priceCheckedAt:j.checkedAt})}catch(e){problems.push(code+': '+e.message)}}}));
    return {products,problems,truncated:first.variants.length>60,checkedAt:new Date().toISOString()};
  }
  if(url.pathname==='/api/catalog'){
    const sector=url.searchParams.get('sector'),page=Number(url.searchParams.get('page')||0);
    if(!retailerSectors.some(s=>s.id===sector)||!Number.isInteger(page)||page<0||page>100)throw new Error('Tham số danh mục không hợp lệ');
    const group=url.searchParams.get('group')||'',requestedPath=url.searchParams.get('path')||'';
    const entry=group?retailerGroups.find(g=>g.sector===sector&&g.name===group):null;
    if(group&&!entry||requestedPath&&!entry?.paths.includes(requestedPath))throw new Error('Nhóm hàng hoặc danh mục con không hợp lệ');
    const catalogPath=entry?(requestedPath||entry.paths[0]):sector;
    return cached(JSON.stringify(['catalog',retailer.id,sector,group,catalogPath,page]),async()=>{let d=await source('/Cate/GetproductCateV2',{pageIndex:page,pageSize:500,provinceId:1020,urlCate:catalogPath,filters:[]},fetch,'POST',retailer.id);if(!Array.isArray(d.products)||!Number.isFinite(d.totalProduct)||!Number.isFinite(d.remainingQuantity))throw new Error('Nguồn thay đổi cấu trúc danh mục');return {sector,page,total:d.totalProduct,remaining:d.remainingQuantity,scanned:d.products.length,products:d.products.map(p=>{const n=normalize(p,sector,Date.now(),retailer.id);rememberDelivery(n);return n&&(!group||n.group===group)?{...n,catalogGroup:group,catalogPath:group?catalogPath:''}:null}).filter(Boolean),checkedAt:new Date().toISOString()}},ctx,fresh);
  }
  if(url.pathname==='/api/stock'){
    const code=url.searchParams.get('code');if(!/^\d{6,30}$/.test(code||''))throw new Error('Mã sản phẩm không hợp lệ');
    return cached(retailer.id+':stock:'+code,async()=>{const d=await source('/Store/GetStoreByDeliveryPolicy',{productCode:code,provinceId:1020,wardId:0,haveStock:true,haveStore:true,siteId:retailer.siteId},fetch,'POST',retailer.id);const stores=filterStores(d),delivery=retailer.id==='dmx'&&!stores.length?await dmxDelivery(code):null;return {retailer:retailer.id,code,stores,delivery,checkedAt:new Date().toISOString()}},ctx,fresh);
  }
  throw new Error('Không tìm thấy API');
}
