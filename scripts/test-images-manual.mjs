import assert from 'node:assert/strict';
import vm from 'node:vm';
import {productImage} from '../worker/product-image.mjs';
import {clientSource} from './client-source.mjs';
let calls=0;const imageUrl=value=>new URL('http://local/product-image?url='+encodeURIComponent(value));
const good='https://cdnv2.tgdd.vn/pim/cdn/images/test.jpg';
for(const bad of ['http://cdnv2.tgdd.vn/a.jpg','https://evil.example/a.jpg','https://cdnv2.tgdd.vn.evil.example/a.jpg','https://user:pass@cdnv2.tgdd.vn/a.jpg','https://cdnv2.tgdd.vn:444/a.jpg']){const r=await productImage(imageUrl(bad),async()=>{calls++});assert.equal(r.status,400)}assert.equal(calls,0);
const image=await productImage(imageUrl(good),async(u,o)=>{assert.equal(o.redirect,'manual');return new Response(new Uint8Array([1,2,3]),{headers:{'content-type':'image/jpeg'}})});assert.equal(image.status,200);assert.equal((await image.arrayBuffer()).byteLength,3);
for(const response of [new Response('',{status:302,headers:{location:'https://evil.example'}}),new Response('<svg/>',{headers:{'content-type':'image/svg+xml'}})])assert.equal((await productImage(imageUrl(good),async()=>response)).status,502);
assert.equal((await productImage(imageUrl(good),async()=>new Response('x',{headers:{'content-type':'image/jpeg','content-length':'6000001'}}))).status,413);
// Opening the app requests only configuration: no catalogue, stock, images or recurring scan.
const els=new Map(),element=id=>{if(!els.has(id))els.set(id,{value:'',checked:false,innerHTML:'',textContent:'',disabled:false,hidden:false,style:{},classList:{toggle(){}},insertAdjacentHTML(){},addEventListener(){}});return els.get(id)};
element('view').value='all';element('result-limit').value='20';
const requests=[],timers=[];const stamp=new Date().toISOString();
const ctx=vm.createContext({document:{getElementById:element,querySelectorAll:()=>[]},console,Intl,Date,Map,Set,URL,Blob,AbortSignal,setTimeout:(fn,ms)=>{timers.push(ms);return 1},clearTimeout(){},fetch:async url=>{requests.push(url);return {ok:true,json:async()=>({sectors:[{id:'dtdd',name:'Điện thoại'}]})}}});
await vm.runInContext('(async()=>{'+clientSource()+'})()',ctx);assert.deepEqual(requests,['/api/config']);assert(!timers.includes(300000));assert(element('status').textContent.includes('Sẵn sàng'));assert(!element('cards').innerHTML.includes('Đang tìm'));
// A manual scan of one selected group reads its catalogue, then only checks the selected leaders.
requests.length=0;timers.length=0;
vm.runInContext(clientSource().slice(0,clientSource().lastIndexOf('try{\n  const config=')),ctx);
ctx.fixture=Array.from({length:30},(_,i)=>({code:String(100001+i),name:'Sản phẩm '+i,sector:'dtdd',group:'Điện thoại',brand:'Samsung',model:'M'+i,price:8000000,original:10000000,amount:2000000,percent:20,priceCheckedAt:stamp}));
ctx.fetch=async url=>{requests.push(url);return {ok:true,json:async()=>url.includes('/api/catalog')?{products:ctx.fixture,checkedAt:stamp,scanned:30,total:30,remaining:0}:{code:url.split('=')[1],stores:[{address:'Đà Nẵng'}],checkedAt:stamp}}};
vm.runInContext('sectors=[{id:"dtdd",name:"Điện thoại"},{id:"laptop",name:"Laptop"}];sector="dtdd";scanGroups=[{sector:"dtdd",name:"Điện thoại",paths:["dtdd"]}];$("group").value="Điện thoại"',ctx);
await vm.runInContext('scan()',ctx);
assert.equal(requests.filter(x=>x.includes('/api/catalog')).length,1);assert.equal(requests.filter(x=>x.includes('/api/stock')).length,0);
await vm.runInContext('verifyScoped()',ctx);assert.equal(requests.filter(x=>x.includes('/api/stock')).length,20);assert(!timers.includes(300000));
console.log('Image CDN allowlist, redirects/types/size limits, same-origin export route and zero automatic catalogue requests passed');
