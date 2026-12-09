export function textKey(value){return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLocaleLowerCase('vi').trim()}
export function filterProducts(products,scope={}){
  const q=textKey(scope.query);
  return products.filter(p=>(!scope.sector||scope.sector==='all'||p.sector===scope.sector)&&(!scope.group||p.group===scope.group)&&(!scope.brand||p.brand===scope.brand)&&(!scope.model||p.model===scope.model)&&(!q||textKey([p.name,p.brand,p.model,p.code].join(' ')).includes(q)));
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
  return [...groups.values()].map(ps=>({products:[...ps.values()].sort((a,b)=>b[metric]-a[metric]||b.amount-a.amount||a.price-b.price||a.code.localeCompare(b.code)),limit:limit??(view==='all'?20:3)}));
}
