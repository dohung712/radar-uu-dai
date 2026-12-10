export function textKey(value){return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLocaleLowerCase('vi').trim()}
export function hasAvailability(stock,now=Date.now()){if(stock?.stores?.length)return true;const d=stock?.delivery,at=Date.parse(d?.latestAt);return stock?.retailer==='dmx'&&d?.eligible===true&&d.provinceId===1020&&Number.isFinite(at)&&at>=now&&at-now<48*3600000}
export function availabilityText(stock){return stock?.stores?.length?stock.stores.length+' cửa hàng':hasAvailability(stock)?'Giao Đà Nẵng <48h':'Chưa xác nhận có hàng'}
export function searchTokens(value){return textKey(value).replace(/\bultral\b/g,'ultra').replace(/(\d)\s*(gb|tb)\b/g,'$1$2').replace(/(\d)gb\b/g,'$1').replace(/[^a-z0-9+]+/g,' ').trim().split(/\s+/).filter(Boolean)}
export function matchesSearch(product,query){const words=searchTokens([product.name,product.group,product.brand,product.model,product.variant,product.code].join(' '));return searchTokens(query).every(q=>words.some(w=>w.includes(q)))}
export function familyQuery(query){return searchTokens(textKey(query).replace(/\b\d+\s*(?:gb)?\s*\/\s*\d+\s*(?:gb|tb)?\b/g,' ').replace(/\b\d+\s*(?:gb|tb)\b/g,' ')).join(' ')}
export const SORT_LABELS={percent:'% giảm: cao → thấp','percent-asc':'% giảm: thấp → cao',amount:'Tiền giảm: cao → thấp','amount-asc':'Tiền giảm: thấp → cao','price-asc':'Giá bán: thấp → cao','price-desc':'Giá bán: cao → thấp','name-asc':'Tên: A → Z','name-desc':'Tên: Z → A'};
export function compareProducts(a,b,sort='percent'){
  const field=sort.split('-')[0];if(field!=='name'){const av=Number.isFinite(a[field]),bv=Number.isFinite(b[field]);if(av!==bv)return av?-1:1}
  let value=sort.startsWith('name-')?String(a.name).localeCompare(String(b.name),'vi',{numeric:true,sensitivity:'base'}):Number(a[sort.split('-')[0]]||0)-Number(b[sort.split('-')[0]]||0);
  if(!sort.endsWith('-asc'))value=-value;
  return value||b.amount-a.amount||a.price-b.price||String(a.code).localeCompare(String(b.code));
}
export const QUICK_PERCENT_PRESETS=[['','Tất cả'],['10','Từ 10%'],['20','Từ 20%'],['gt30','Trên 30%'],['gt40','Trên 40%'],['gt50','Trên 50%'],['gt60','Trên 60%']];
export function percentPreset(value){const text=String(value||''),strict=text.startsWith('gt');return {minPercent:Number(strict?text.slice(2):text)||0,strictPercent:strict}}
export const QUICK_AMOUNT_PRESETS=[['','Tất cả'],['500000','Từ 500 nghìn'],['1000000','Từ 1 triệu'],['2000000','Từ 2 triệu'],['5000000','Từ 5 triệu'],['10000000','Từ 10 triệu']];
export const PRICE_BANDS={all:{label:'Tất cả',min:0,max:Infinity},under1:{label:'Dưới 1 triệu',min:0,max:1000000},'1to3':{label:'1–3 triệu',min:1000000,max:3000000},'3to5':{label:'3–5 triệu',min:3000000,max:5000000},'5to10':{label:'5–10 triệu',min:5000000,max:10000000},'10to20':{label:'10–20 triệu',min:10000000,max:20000000},'20to30':{label:'20–30 triệu',min:20000000,max:30000000},from30:{label:'Từ 30 triệu',min:30000000,max:Infinity}};
export function filterProducts(products,scope={}){
  const band=Object.hasOwn(PRICE_BANDS,scope.priceBand||'all')?PRICE_BANDS[scope.priceBand||'all']:PRICE_BANDS.all;
  return products.filter(p=>(!scope.sector||scope.sector==='all'||p.sector===scope.sector)&&(!scope.group||p.group===scope.group)&&(!scope.brand||p.brand===scope.brand)&&(!scope.model||p.model===scope.model)&&(scope.discount==='discounted'?p.amount>0:scope.discount==='none'?!(p.amount>0):true)&&(!scope.minPercent||Number.isFinite(p.percent)&&(scope.strictPercent?p.percent>scope.minPercent:p.percent>=scope.minPercent))&&(!scope.minAmount||Number.isFinite(p.amount)&&p.amount>=scope.minAmount)&&(band===PRICE_BANDS.all||Number.isFinite(p.price)&&p.price>=band.min&&p.price<band.max)&&matchesSearch(p,scope.query));
}
export function facetOptions(products,scope={}){
  const sorted=values=>[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi',{numeric:true}));
  return {
    groups:sorted(filterProducts(products,{sector:scope.sector}).map(p=>p.group)),
    brands:sorted(filterProducts(products,{sector:scope.sector,group:scope.group}).map(p=>p.brand)),
    models:sorted(filterProducts(products,{sector:scope.sector,group:scope.group,brand:scope.brand}).map(p=>p.model))
  };
}
export function rankingTasks(products,view,metric,limit){
  const groups=new Map();
  for(const p of products){const key=view==='all'?'all':view==='sector'?p.sector:p.group;if(!groups.has(key))groups.set(key,new Map());groups.get(key).set(p.code,p)}
  return [...groups.values()].map(ps=>({products:[...ps.values()].sort((a,b)=>compareProducts(a,b,metric)),limit:limit??(view==='all'?20:3)}));
}
