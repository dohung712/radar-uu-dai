import assert from 'node:assert/strict';
import vm from 'node:vm';
import {normalizeUsed,saveUsed,compareUsed,usedApi,usedDay} from '../worker/used.mjs';
import {localHistoryDB} from './local-history-db.mjs';
import {filterProducts,percentPreset,QUICK_PERCENT_PRESETS} from '../worker/filters.mjs';
import {clientSource} from './client-source.mjs';
for(const n of [30,40,50,60]){assert(QUICK_PERCENT_PRESETS.some(([key])=>key==='gt'+n));const f=percentPreset('gt'+n);assert.equal(filterProducts([{price:100,percent:n},{price:100,percent:n+.01}],f).length,1)}
const raw={oldId:10001,productCode:'300001',modelCode:'123',productName:'Tủ lạnh cũ',productUrl:'tu-lanh-cu',category:{categoryName:'Tủ lạnh'},brand:{brandName:'LG'},priceAfterPromotion:40000,price:60000,price2:60000,productPrice:100000,inventoryStatusId:2,quantity:1,provinceId:1020,siteId:2,storeId:12,storeName:'Điện Máy Xanh Đà Nẵng',storeAddress:'Đà Nẵng',isLocking:false,imei:'PRIVATE-SERIAL-NOT-FOR-OUTPUT',seImei:'PRIVATE',representImage:'https://cdnv2.tgdd.vn/used/test.jpg'};
const p=normalizeUsed(raw,'tu-lanh','2026-12-10T09:00:00Z');assert.equal(p.price,40000);assert.equal(p.percent,60);assert(!('imei' in p));assert(!('seImei' in p));assert(p.url.includes('oldid=10001'));assert.equal(usedDay('2026-12-09T17:00:00Z'),'2026-12-10');
for(const extra of [{oldId:0},{quantity:0},{isLocking:true},{provinceId:1027},{siteId:1},{priceAfterPromotion:0},{productUrl:'https://attacker.test'}])assert.equal(normalizeUsed({...raw,...extra},'tu-lanh',p.checkedAt),null);
const db=localHistoryDB(),now=Date.parse('2026-12-10T10:00:00Z');
const compare=(params={})=>compareUsed(new URL('http://local/api/used/compare?'+new URLSearchParams({scan:'scanA',date:'2026-12-09',...params})),db,now);
try{
 const make=(unitId,price,extra={})=>({...p,unitId:String(unitId),price,original:100000,...extra});
 await saveUsed(db,[make(1,50000),make(2,50000),make(3,60000),make(4,60000)],'2026-12-09T09:00:00Z','oldScan');
 await saveUsed(db,[make(1,44999),make(2,45000),make(3,50000),make(4,49000),make(5,30000),make(6,30000,{productCode:'999999'})],'2026-12-10T09:00:00Z','scanA');
 let j=await compare();assert.deepEqual(j.rows.map(p=>p.unitId),['4','1']);assert.equal(j.stats.missing,2);assert.equal(j.rows[1].extraPercent,10.002);assert.equal(j.rows[1].percent,55.001);
 assert.equal((await compare({view:'missing'})).rows.length,2);assert.equal((await compare({view:'discounted'})).rows.length,5);assert.equal((await compare({brand:'Samsung'})).total,0);assert.equal((await compare({date:'2026-12-08'})).total,0);
 assert.equal((await compare({limit:'1'})).hasMore,true);assert.equal((await compare({limit:'1',offset:'1'})).rows[0].unitId,'1');await assert.rejects(compare({date:'2026-12-10'}));await assert.rejects(compare({date:'2026-02-30'}));
 // Another device's newer scan must not replace scanA's current-price snapshot.
 await saveUsed(db,[make(1,49000)],'2026-12-10T09:30:00Z','scanB');assert.equal((await compare()).rows.find(p=>p.unitId==='1').price,44999);
 await saveUsed(db,[make(1,20000)],'2026-12-10T08:00:00Z','scanA');assert.equal((await compare()).rows.find(p=>p.unitId==='1').price,44999);
 // Same used ID but a different SKU is never a valid price comparison.
 await saveUsed(db,[make(6,60000,{productCode:'300001'})],'2026-12-09T09:00:00Z','oldOther');assert(!(await compare()).rows.some(p=>p.unitId==='6'));
 const fetchBefore=globalThis.fetch,calls=[];try{globalThis.fetch=async(url,o)=>{calls.push({url,...o});return Response.json({code:0,data:url.endsWith('category/by-url')?{items:[{modelCode:'123',category:{categoryCode:'38'},modelName:'Fridge'}],total:1,remain:0}:{items:[raw],total:1,pageSize:20}})};
 const groups=await usedApi(new URL('http://local/api/used/groups?category=tu-lanh&page=0'),db);assert.equal(groups.groups[0].modelCode,'123');const units=await usedApi(new URL('http://local/api/used/items?category=tu-lanh&model=123&cate=38&scan=apiScan&page=0'),db);assert.equal(units.products[0].unitId,'10001');assert(calls.every(c=>c.url.startsWith('https://api.dienmayxanh.com/gw/mwg-utilities/api/used-product/')));assert(calls.every(c=>c.headers.siteid==='2'&&JSON.parse(c.body).provinceId===1020));
 }finally{globalThis.fetch=fetchBefore}
}finally{db.close()}
const els=new Map(),el=id=>{if(!els.has(id))els.set(id,{value:'',textContent:'',innerHTML:'',hidden:false,disabled:false,style:{},classList:{toggle(){}},setAttribute(){},addEventListener(){},insertAdjacentHTML(){}});return els.get(id)};el('view').value='all';el('result-limit').value='20';el('used-category').value='tu-lanh';el('used-view').value='qualified';el('used-limit').value='50';
const requests=[],c=vm.createContext({document:{getElementById:el,querySelectorAll:()=>[]},console,Intl,Date,Map,Set,URL,URLSearchParams,Blob,AbortSignal,setTimeout:()=>1,clearTimeout(){},fetch:async path=>{requests.push(path);let data=path.includes('/config')?{categories:[{id:'tu-lanh',name:'Tủ lạnh'}]}:path.includes('/groups')?{groups:[{modelCode:'123',cateCode:'38',name:'Fridge'}],remaining:0,scanned:1}:path.includes('/items')?{products:[p],remaining:0,scanned:1}:{rows:[],stats:{scanned:1,discounted:1,missing:1},total:0,nextOffset:0,hasMore:false};return {ok:true,json:async()=>data}}});
const script=clientSource();vm.runInContext(script.slice(0,script.lastIndexOf('try{\n  const config=')),c);const run=s=>vm.runInContext(s,c);await run('showCatalogTab(true)');assert.equal(requests.length,1);assert(requests[0].includes('/api/used/config'));assert(el('new-products-pane').hidden);assert(!el('used-products-pane').hidden);await run('scanUsed()');assert(requests.some(p=>p.includes('/items')&&p.includes('scan=')));assert(el('used-results').innerHTML.includes('Chưa có máy đạt'));assert(el('used-summary').textContent.includes('1 máy thiếu giá'));
console.log('Used-unit identity/privacy, strict >50% AND >10%, exact-date gaps, separate device snapshots, pagination, source API shape and manual-only tab flow passed');
