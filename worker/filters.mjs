export function textKey(value){return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLocaleLowerCase('vi').trim()}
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
export function filterProducts(products,scope={}){
  return products.filter(p=>(!scope.sector||scope.sector==='all'||p.sector===scope.sector)&&(!scope.group||p.group===scope.group)&&(!scope.brand||p.brand===scope.brand)&&(!scope.model||p.model===scope.model)&&(scope.discount==='discounted'?p.amount>0:scope.discount==='none'?!(p.amount>0):true)&&matchesSearch(p,scope.query));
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
