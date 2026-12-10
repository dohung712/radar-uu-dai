import assert from 'node:assert/strict';
import vm from 'node:vm';
import {api,normalize} from '../worker/core.mjs';
import {recordPrices,historyApi} from '../worker/history.mjs';
import {generateContent} from '../worker/content.mjs';
import {localHistoryDB} from './local-history-db.mjs';
import {clientSource} from './client-source.mjs';
const config=id=>api(new URL('http://local/api/config?retailer='+id)),tgdd=await config('tgdd'),dmx=await config('dmx');assert.equal(tgdd.sectors.length,8);assert.equal(dmx.sectors.length,30);assert(dmx.scanGroups.some(g=>g.name==='Điều hòa'));assert(!tgdd.sectors.some(s=>s.id==='tu-lanh'));
const raw={productCode:'9898989898989',name:'Fixture fridge',modelName:'Fridge model',url:'/tu-lanh/fixture',cateName:'Tủ lạnh',brand:{brandName:'LG'},productPrices:[{scenario:0,price:8000000,sysPrice:10000000,isCanBuy:true}]};
const n=normalize(raw,'tu-lanh',Date.now(),'dmx');assert.equal(n.url,'https://www.dienmayxanh.com/tu-lanh/fixture');assert.equal(n.retailer,'dmx');assert.equal(normalize({...raw,url:'https://www.thegioididong.com/dtdd/test'},'tu-lanh',Date.now(),'dmx'),null);
const saved=globalThis.fetch,calls=[];
try{
 globalThis.fetch=async(url,o)=>{calls.push({url,...o});if(url.includes('/Store/'))return Response.json({code:0,data:{storeList:[{provinceID:1020,isStockAvailable:true,webAddress:'Đà Nẵng'}]}});if(url.includes('/Product/'))return Response.json({code:0,data:{...raw,categoryName:'Tủ lạnh',lstUrlMapProductCode:[]}});return Response.json({code:0,data:{products:[raw],totalProduct:1,remainingQuantity:0}})};
 await api(new URL('http://local/api/catalog?sector=dtdd'));await api(new URL('http://local/api/catalog?sector=tu-lanh&retailer=dmx'));assert.equal(calls[0].headers.siteid,'1');assert.equal(calls[1].headers.siteid,'2');assert.equal(calls[1].headers.os,'WebDMX');assert(calls[1].url.startsWith('https://api.dienmayxanh.com/'));
 await api(new URL('http://local/api/stock?code='+raw.productCode));await api(new URL('http://local/api/stock?retailer=dmx&code='+raw.productCode));assert.equal(JSON.parse(calls[2].body).siteId,1);assert.equal(JSON.parse(calls[3].body).siteId,2);
 await api(new URL('http://local/api/stock?retailer=dmx&code='+raw.productCode));assert.equal(calls.length,4);
 assert.equal((await api(new URL('http://local/api/product?retailer=dmx&sector=tu-lanh&code='+raw.productCode))).product.retailer,'dmx');
 await assert.rejects(api(new URL('http://local/api/config?retailer=evil')));await assert.rejects(api(new URL('http://local/api/catalog?retailer=dmx&sector=dtdd')));
}finally{globalThis.fetch=saved}
const db=localHistoryDB();try{
 const original={...n,priceCheckedAt:undefined};for(const id of ['tgdd','dmx'])await recordPrices(db,[{...original,price:10000000}],'2026-12-09T09:00:00Z',id);
 await recordPrices(db,[{...original,price:11000000}],'2026-12-10T09:00:00Z','tgdd');await recordPrices(db,[{...original,price:8000000}],'2026-12-10T09:00:00Z','dmx');
 const q=id=>historyApi(new URL('http://local/api/price-history?date=2026-12-09&direction='+ (id==='tgdd'?'up':'down')+'&retailer='+id),db,Date.parse('2026-12-10T10:00:00Z'));
 assert.equal((await q('dmx')).rows[0].delta,-2000000);assert.equal((await q('tgdd')).rows[0].delta,1000000);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM radar_prices').first().n,2);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM radar_dmx_prices').first().n,2);
}finally{db.close()}
const text=generateContent([{...n,priceCheckedAt:new Date().toISOString()}]);assert(text.includes(n.url));assert(text.includes('Nguồn giá tham khảo: Điện Máy Xanh'));assert(text.includes('351 Nguyễn Hữu Thọ'));
const els=new Map(),el=id=>{if(!els.has(id))els.set(id,{value:'',innerHTML:'',textContent:'',hidden:false,disabled:false,style:{},classList:{toggle(){}},insertAdjacentHTML(){},addEventListener(){},removeAttribute(){}});return els.get(id)};
el('view').value='all';el('result-limit').value='20';
const requests=[];let stockRelease;
const c=vm.createContext({document:{getElementById:el,querySelectorAll:()=>[]},console,Intl,Date,Map,Set,URL,URLSearchParams,AbortSignal,Blob,setTimeout:()=>1,clearTimeout(){},fetch:async path=>{requests.push(path);if(path.includes('/api/stock'))return new Promise(resolve=>{stockRelease=()=>resolve({ok:true,json:async()=>({stores:[{address:'old source'}],checkedAt:new Date().toISOString()})})});return {ok:true,json:async()=>path.includes('retailer=dmx')?dmx:tgdd}}});
const source=clientSource();vm.runInContext(source.slice(0,source.lastIndexOf('try{\n  const config=')),c);const run=s=>vm.runInContext(s,c);c.product=n;
run('data=[product];selectedProducts.set(product.code,product);stocks.set(product.code,{stores:[{}]});$("content-output").value="Old draft"');
await run('changeRetailer("dmx")');assert.equal(run('activeRetailer'),'dmx');assert.equal(run('selectedProducts.size'),0);assert.equal(run('data.length'),0);assert.equal(el('content-output').value,'');assert.equal(requests.length,1);assert(requests[0].includes('retailer=dmx'));assert(!requests.some(p=>p.includes('/api/catalog')));assert.equal(run('sector'),'tu-lanh');
run('composerBusy=true');await run('$("retailer-retry").onclick()');assert.equal(run('activeRetailer'),'dmx');run('composerBusy=false');
const pending=run('check(product)');await run('changeRetailer("tgdd")');stockRelease();await pending;assert.equal(run('stocks.size'),0);assert.equal(run('activeRetailer'),'tgdd');assert(requests.some(p=>p.includes('/api/stock')&&p.includes('retailer=dmx')));
console.log('DMX API/headers, categories, domain allowlist, separate cache/history, content source, manual-only switch, cleared selections and late stock rejection passed');
