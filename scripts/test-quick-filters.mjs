import assert from 'node:assert/strict';
import vm from 'node:vm';
import {filterProducts,PRICE_BANDS} from '../worker/filters.mjs';
import {clientSource} from './client-source.mjs';
const samples=[999999,1000000,2999999,3000000,4999999,5000000,9999999,10000000,19999999,20000000,29999999,30000000].map((price,i)=>({code:String(100000+i),price,percent:i%2?20:19.99,amount:i%2?500000:499999,brand:i%2?'Samsung':'Apple',sector:'dtdd',group:'Điện thoại',model:'Model',name:'Mẫu '+i}));
for(const [key,band]of Object.entries(PRICE_BANDS)){if(key==='all')continue;const result=filterProducts(samples,{priceBand:key});assert(result.every(p=>p.price>=band.min&&p.price<band.max))}
assert.equal(filterProducts(samples,{priceBand:'1to3'}).length,2);assert.equal(filterProducts(samples,{priceBand:'3to5'})[0].price,3000000);assert.equal(filterProducts(samples,{priceBand:'from30'})[0].price,30000000);
assert.equal(filterProducts(samples,{minPercent:20}).length,6);assert.equal(filterProducts(samples,{minAmount:500000}).length,6);
assert.equal(filterProducts(samples,{brand:'Samsung',minPercent:20,minAmount:500000,priceBand:'5to10'}).length,1);
assert.equal(filterProducts([{...samples[0],percent:null,amount:null}],{minPercent:10}).length,0);assert.equal(filterProducts([{...samples[0],percent:null,amount:null}],{minAmount:1}).length,0);assert.equal(filterProducts(samples,{}).length,samples.length);
const els=new Map(),el=id=>{if(!els.has(id))els.set(id,{value:'',innerHTML:'',textContent:'',hidden:false,disabled:false,style:{},classList:{toggle(){}},events:{},addEventListener(name,fn){this.events[name]=fn},insertAdjacentHTML(){}});return els.get(id)};el('view').value='all';el('result-limit').value='20';
const c=vm.createContext({document:{getElementById:el,querySelectorAll:()=>[]},console,Intl,Date,Map,Set,URL,URLSearchParams,Blob,AbortSignal,setTimeout:()=>1,clearTimeout(){}});const script=clientSource();vm.runInContext(script.slice(0,script.lastIndexOf('try{\n  const config=')),c);const run=s=>vm.runInContext(s,c);
c.fixture=Array.from({length:150},(_,i)=>({...samples[1],code:String(200000+i),name:'Sản phẩm '+i,price:(i+1)*500000,priceCheckedAt:new Date().toISOString()}));run('sectors=[{id:"dtdd",name:"Điện thoại"}];sector="dtdd";data=fixture;for(const p of data)stocks.set(p.code,{stores:[{}],checkedAt:new Date().toISOString()});render()');
const click=(kind,value)=>el('quick-filters').events.click({target:{closest:()=>({dataset:{quickKind:kind,quickValue:value}})}});
click('price','from30');assert.equal(run('scope().priceBand'),'from30');assert.equal(run('filtered().length'),91);assert(run('filtered().every(p=>p.price>=30000000)'));assert(el('cards').innerHTML.includes('200059'));
click('percent','20');click('amount','500000');assert.equal(run('scope().minPercent'),20);assert.equal(run('scope().minAmount'),500000);
el('group').value='Điện thoại';el('brand').value='Samsung';el('clear-quick').onclick();assert.equal(el('group').value,'Điện thoại');assert.equal(el('brand').value,'Samsung');assert.equal(run('scope().priceBand'),'all');assert.equal(run('filtered().length'),150);
click('percent','50');assert.equal(run('filtered().length'),0);el('clear-filters').onclick();assert.equal(run('scope().minPercent'),0);assert.equal(run('scope().priceBand'),'all');assert.equal(run('sector'),'all');
console.log('Quick discount/cash thresholds, price-band boundaries, combined facets, unknown reference prices, full-catalogue filtering and clear controls passed');
