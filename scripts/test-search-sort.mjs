import assert from 'node:assert/strict';
import vm from 'node:vm';
import {clientSource} from './client-source.mjs';
import {filterProducts,compareProducts,rankingTasks} from '../worker/filters.mjs';
import {api,normalize} from '../worker/core.mjs';
const stamp=new Date().toISOString();
const phone={code:'0131491005069',sector:'dtdd',group:'Điện thoại',brand:'Samsung',modelId:'361951',model:'Samsung Galaxy S26 Ultra 5G 12GB/256GB',name:'Samsung Galaxy S26 Ultra 5G 12GB/256GB',price:34990000,original:40990000,amount:6000000,percent:6000000/40990000*100,priceCheckedAt:stamp,detailLookup:true};
const higher={...phone,code:'0131491005072',modelId:'361952',name:'Samsung Galaxy S26 Ultra 5G 12GB/512GB',model:'Samsung Galaxy S26 Ultra 5G 12GB/512GB',price:38790000,original:46990000,amount:8200000,percent:8200000/46990000*100,detailLookup:false};
assert.equal(filterProducts([phone,higher],{query:'s26 ultral 12/256GB'}).length,1);
assert.equal(filterProducts([phone,higher],{query:'256 GB ultra S26 12GB'}).length,1);
assert.equal(filterProducts([higher],{query:'s26 ultra 12/256GB'}).length,0);
const regular={...phone,code:'100098',name:'iPhone 18 Pro Max 256GB',model:'iPhone 18 Pro Max 256GB',brand:'Apple',original:41490000,price:41490000,amount:0,percent:0};
assert.equal(filterProducts([regular],{query:'Điện thoại iPhone 18 Pro Max 256GB'}).length,1);
assert.equal(filterProducts([regular,phone],{discount:'discounted'}).length,1);
assert.equal(filterProducts([regular,phone],{discount:'none'})[0].code,regular.code);
const rawRegular={productCode:'100098',name:regular.name,url:'dtdd/test',productPrices:[{scenario:0,isCanBuy:true,price:41490000,sysPrice:41490000}]};
assert.equal(normalize(rawRegular,'dtdd').amount,0);assert.equal(normalize(rawRegular,'dtdd').hasDiscount,false);
assert.equal(normalize({...rawRegular,productPrices:[{...rawRegular.productPrices[0],sysPrice:0}]},'dtdd').original,null);
assert.equal(normalize({productCode:'123456',name:higher.name,productNameSKU:higher.name,modelName:phone.name,url:'dtdd/test',productPrices:[{scenario:0,isCanBuy:true,price:10,sysPrice:20}]},'dtdd').model,higher.name);
const fixture=Array.from({length:35},(_,i)=>({...phone,code:String(100000+i),name:'Sản phẩm '+i,model:'Model '+i,price:500000+i*100000,amount:4000000-i*10000,percent:35-i}));
for(const sort of ['percent','percent-asc','amount','amount-asc','price-asc','price-desc','name-asc','name-desc']){
 const sorted=[...fixture].sort((a,b)=>compareProducts(a,b,sort));
 assert.equal(rankingTasks(fixture,'all',sort,20)[0].products[0].code,sorted[0].code);
 const descending=!sort.endsWith('-asc'),key=sort.split('-')[0];
 for(let i=1;i<sorted.length;i++)assert(key==='name'?(descending?sorted[i-1].name.localeCompare(sorted[i].name,'vi',{numeric:true})>=0:sorted[i-1].name.localeCompare(sorted[i].name,'vi',{numeric:true})<=0):(descending?sorted[i-1][key]>=sorted[i][key]:sorted[i-1][key]<=sorted[i][key]));
}
// Execute real client: model beyond top 20 remains searchable, sorts expose candidates not yet checked.
const elements=new Map(),element=id=>{if(!elements.has(id))elements.set(id,{value:'',innerHTML:'',textContent:'',disabled:false,style:{},classList:{toggle(){}},insertAdjacentHTML(){},addEventListener(){}});return elements.get(id)};
element('view').value='all';element('result-limit').value='20';
const context=vm.createContext({document:{getElementById:element,querySelectorAll:()=>[]},console,Intl,Date,Map,Set,setTimeout,clearTimeout,AbortSignal,Blob,URL});
const script=clientSource();vm.runInContext(script.slice(0,script.lastIndexOf('try{\n  const config=')),context);
assert.equal(vm.runInContext(`productSecondary({
  name:'OPPO Reno16F 5G 8GB/256GB',brand:'OPPO',group:'Điện thoại',
  model:'Điện thoại OPPO Reno16F 5G 8GB/256GB',retailerName:'Thế Giới Di Động'
})`,context),'<small>Điện thoại</small>');
assert(vm.runInContext(`productSecondary({
  name:'OPPO Reno16F 5G 8GB/256GB', brand:'OPPO',group:'Điện thoại',
  model:'Điện thoại OPPO Reno16F 5G 8GB/256GB',variant:'Tím'
})`,context).includes('<small>Tím</small>'));
context.fixture=fixture;context.higher=higher;context.phone=phone;let variantCalls=0;
context.fetch=async path=>{if(path.includes('/api/variants')){variantCalls++;return {ok:true,json:async()=>({products:[phone,higher],problems:[]})}}return {ok:true,json:async()=>({stores:[{name:'Đà Nẵng'}],checkedAt:stamp})}};
vm.runInContext('data=fixture;sectors=[{id:"dtdd",name:"Điện thoại"}];',context);
await vm.runInContext('verifyScoped()',context);
assert(!element('cards').innerHTML.includes('Sản phẩm 34</a>'));
vm.runInContext('metric="price-desc"',context);await vm.runInContext('verifyScoped()',context);
assert(element('cards').innerHTML.includes('Sản phẩm 34</a>'));
element('search').value='Model 34';await vm.runInContext('verifyScoped()',context);assert(element('cards').innerHTML.includes('Sản phẩm 34</a>'));
vm.runInContext('data=[higher];resolvedFamilies.clear();stocks.clear()',context);element('search').value='s26 ultral 12/256GB';await vm.runInContext('verifyScoped()',context);
assert(element('cards').innerHTML.includes('12GB/256GB</a>'));assert(!element('cards').innerHTML.includes('12GB/512GB</a>'));
const old=variantCalls;await vm.runInContext('verifyScoped()',context);assert.equal(variantCalls,old);
// Selected variant refresh uses its exact code, not the representative catalogue row.
context.fetch=async path=>({ok:true,json:async()=>path.includes('/api/product?')?{product:phone,checkedAt:stamp}:{stores:[{name:'Đà Nẵng'}],checkedAt:stamp}});
const refreshed=await vm.runInContext('refreshContentProducts([phone])',context);assert.equal(refreshed.ready[0].code,phone.code);
context.regular={...regular,priceCheckedAt:stamp};element('search').value='';element('discount-filter').value='none';
vm.runInContext('data=[regular,phone];stocks.set(regular.code,{stores:[{name:"Đà Nẵng"}],checkedAt:new Date().toISOString()});render()',context);
assert(element('cards').innerHTML.includes('iPhone 18 Pro Max 256GB</a>'));assert(element('cards').innerHTML.includes('Không giảm'));assert(!element('cards').innerHTML.includes('deal-old'));
element('discount-filter').value='discounted';vm.runInContext('render()',context);assert(!element('cards').innerHTML.includes('iPhone 18 Pro Max 256GB</a>'));
element('discount-filter').value='all';element('search').value='Điện thoại iPhone 18 Pro Max 256GB';vm.runInContext('render()',context);assert(element('cards').innerHTML.includes('iPhone 18 Pro Max 256GB</a>'));
// Server detail endpoint requests the selected province and keeps the 256/512 prices distinct.
const previous=globalThis.fetch;const calls=[];
try{globalThis.fetch=async(url,options)=>{calls.push([url,options.method]);const code=new URL(url).searchParams.get('productCode');return Response.json({code:0,data:{productCode:code,name:code===phone.code?phone.name:higher.name,url:'dtdd/test',categoryName:'Điện thoại',brand:{brandName:'Samsung'},productPrices:[{scenario:0,isCanBuy:true,price:code===phone.code?34990000:38790000,sysPrice:code===phone.code?40990000:46990000}],lstUrlMapProductCode:[{productCode:phone.code},{productCode:higher.code}]}})};
 const j=await api(new URL('http://local/api/variants?sector=dtdd&code='+higher.code));assert.equal(j.products.length,2);assert.equal(j.products.find(p=>p.code===phone.code).price,34990000);assert(calls.every(([url,method])=>new URL(url).searchParams.get('provinceId')==='1020'&&method==='GET'));
 await assert.rejects(api(new URL('http://local/api/product?sector=bad&code='+phone.code)),/không hợp lệ/);
}finally{globalThis.fetch=previous}
console.log('Full-catalogue search beyond 20, memory notation/Ultra typo, eight sort directions, variant lookup and exact-price content refresh passed');
