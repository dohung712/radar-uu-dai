import assert from 'node:assert/strict';
import vm from 'node:vm';
import {api,SECTORS} from '../worker/core.mjs';
import {SCAN_GROUPS} from '../worker/scan-groups.mjs';
import {clientSource} from './client-source.mjs';
const stamp=new Date().toISOString(),raw={productCode:'1234567890123',name:'Pin sạc dự phòng kiểm thử',url:'sac-dtdd/test',cateName:'Sạc dự phòng',brand:{brandName:'Anker'},productPrices:[{scenario:0,isCanBuy:true,price:800000,sysPrice:1000000}]};
const savedFetch=globalThis.fetch,calls=[];
try{
 globalThis.fetch=async(url,o)=>{calls.push(JSON.parse(o.body));return Response.json({code:0,data:{products:[raw,{...raw,productCode:'1234567890124',cateName:'Tai nghe'}],totalProduct:2,remainingQuantity:0}})};
 const query=new URL('http://local/api/catalog?sector=phu-kien&group='+encodeURIComponent('Sạc dự phòng')+'&path=sac-dtdd&page=0');
 const j=await api(query);assert.equal(calls[0].urlCate,'sac-dtdd');assert.equal(j.products.length,1);assert.equal(j.products[0].catalogGroup,'Sạc dự phòng');assert.equal(j.products[0].catalogPath,'sac-dtdd');
 await api(query);assert.equal(calls.length,1);
 await assert.rejects(api(new URL('http://local/api/catalog?sector=phu-kien&group='+encodeURIComponent('Sạc dự phòng')+'&path=tai-nghe')),/không hợp lệ/);assert.equal(calls.length,1);
 await api(new URL('http://local/api/catalog?sector=phu-kien&page=0'));assert.equal(calls.length,2);assert.equal(calls[1].urlCate,'phu-kien');
}finally{globalThis.fetch=savedFetch}
const els=new Map(),el=id=>{if(!els.has(id))els.set(id,{value:'',checked:false,innerHTML:'',textContent:'',disabled:false,style:{},classList:{toggle(){}},insertAdjacentHTML(){},addEventListener(){}});return els.get(id)};
el('view').value='all';el('result-limit').value='10';el('content-type').value='post';el('content-layout').value='combined';
const requests=[],context=vm.createContext({document:{getElementById:el,querySelectorAll:()=>[]},console,Intl,Date,Map,Set,URL,Blob,AbortSignal,setTimeout:()=>1,clearTimeout(){}});
const src=clientSource();vm.runInContext(src.slice(0,src.lastIndexOf('try{\n  const config=')),context);context.sectorFixtures=SECTORS;context.groupFixtures=SCAN_GROUPS;
context.product={code:raw.productCode,name:raw.name,sector:'phu-kien',group:'Sạc dự phòng',brand:'Anker',model:'Test',price:800000,original:1000000,amount:200000,percent:20,catalogGroup:'Sạc dự phòng',catalogPath:'sac-dtdd',priceCheckedAt:stamp};
context.fetch=async url=>{requests.push(url);return {ok:true,json:async()=>url.includes('/api/catalog')?{products:[context.product],checkedAt:stamp,remaining:0,total:1,scanned:1}:{code:raw.productCode,stores:[{address:'Đà Nẵng'}],checkedAt:stamp}}};
vm.runInContext('sectors=sectorFixtures;scanGroups=groupFixtures;updateScanTarget()',context);assert(el('refresh').disabled);assert(el('scan-selected-group').disabled);await vm.runInContext('scan()',context);assert.equal(requests.length,0);
vm.runInContext('sectors=sectorFixtures;scanGroups=groupFixtures;chooseSector("phu-kien")',context);assert(el('group').innerHTML.includes('Sạc dự phòng'));assert(el('group').innerHTML.includes('Tai nghe'));
assert(el('refresh').disabled);assert.equal(vm.runInContext('scanTargets().length',context),0);
el('group').value='Sạc dự phòng';vm.runInContext('$("group").onchange()',context);assert.equal(el('refresh').textContent,'Quét: Sạc dự phòng');assert.equal(el('scan-selected-group').textContent,'Quét: Sạc dự phòng');assert.equal(el('refresh').disabled,false);
await vm.runInContext('scan()',context);const cat=requests.filter(x=>x.includes('/api/catalog'));assert.equal(cat.length,1);assert.equal(new URL(cat[0],'http://local').searchParams.get('path'),'sac-dtdd');
requests.length=0;await vm.runInContext('refreshContentProducts([product])',context);assert(requests.some(x=>new URL(x,'http://local').searchParams.get('group')==='Sạc dự phòng'));assert(!requests.some(x=>x.includes('/api/catalog')&&!x.includes('&group=')));
vm.runInContext('sector="all";$("group").value="Đồng hồ thông minh"',context);assert.equal(vm.runInContext('scanTargets().flatMap(t=>t.segments).length',context),1);
console.log('Group choices before scan, group-only API/cache validation, no unrelated sectors, scoped composer refresh and duplicate-path deduplication passed');

context.dmxConfig=await api(new URL('http://local/api/config?retailer=dmx'));requests.length=0;
vm.runInContext('activeRetailer="dmx";sectors=dmxConfig.sectors;scanGroups=dmxConfig.scanGroups;sector="tu-lanh";$("group").value="";updateScanTarget()',context);assert(el('refresh').disabled);await vm.runInContext('scan()',context);assert.equal(requests.length,0);
el('group').value='Tủ lạnh';await vm.runInContext('scan()',context);const dmxCalls=requests.filter(p=>p.includes('/api/catalog'));assert.equal(dmxCalls.length,1);const dmxQuery=new URL(dmxCalls[0],'http://local').searchParams;assert.equal(dmxQuery.get('retailer'),'dmx');assert.equal(dmxQuery.get('sector'),'tu-lanh');assert.equal(dmxQuery.get('group'),'Tủ lạnh');assert.equal(dmxQuery.get('path'),'tu-lanh');
console.log('Empty group never scans all; both scan buttons require a group; DMX fridge scan excludes other categories');
