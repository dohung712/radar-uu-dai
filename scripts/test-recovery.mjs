import assert from 'node:assert/strict';
import vm from 'node:vm';
import {source} from '../worker/core.mjs';
import {clientSource} from './client-source.mjs';
let calls=0;const body={provinceId:1020};
const result=await source('/test',body,async(url,options)=>{calls++;assert.equal(JSON.parse(options.body).provinceId,1020);if(calls===1)throw new TypeError('fetch failed',{cause:{code:'ECONNRESET'}});return Response.json({code:0,data:{ok:true}})});
assert(result.ok);assert.equal(calls,2);
calls=0;await assert.rejects(source('/test',body,async()=>{calls++;throw new TypeError('network unavailable')}));assert.equal(calls,2);
calls=0;await assert.rejects(source('/test',body,async()=>{calls++;return Response.json({code:1,message:'Invalid response'})}),/Invalid response/);assert.equal(calls,1);
const elements=new Map(),element=id=>{if(!elements.has(id))elements.set(id,{value:'',checked:false,innerHTML:'',textContent:'',disabled:false,style:{},classList:{toggle(){}},insertAdjacentHTML(){},addEventListener(){},showModal(){this.open=true},close(){this.open=false}});return elements.get(id)};
element('view').value='all';element('content-type').value='post';element('content-layout').value='combined';
const context=vm.createContext({document:{getElementById:element,querySelectorAll:()=>[]},console,Intl,Date,Map,Set,setTimeout,clearTimeout,AbortSignal,Blob,URL});
const script=clientSource();vm.runInContext(script.slice(0,script.lastIndexOf('try{\n  const config=')),context);
const stamp=new Date().toISOString();context.fixture=Array.from({length:21},(_,i)=>({code:String(100001+i),sector:'dtdd',group:'Điện thoại',brand:'Samsung',model:'Model '+i,name:'Product '+i,price:8000000,original:10000000,amount:2000000,percent:20,priceCheckedAt:stamp}));
vm.runInContext('data=fixture;sectors=[{id:"dtdd",name:"Điện thoại"}];for(const p of fixture)stocks.set(p.code,{stores:[{address:"Đà Nẵng"}],checkedAt:new Date().toISOString()});for(const p of fixture)selectProduct(p.code,true);',context);
assert.equal(vm.runInContext('selectedProducts.size',context),20);assert(element('selection-feedback').textContent.includes('20'));
vm.runInContext('$("clear-selection").onclick()',context);assert.equal(vm.runInContext('selectedProducts.size',context),0);
vm.runInContext('$("select-filtered").onclick()',context);assert.equal(vm.runInContext('selectedProducts.size',context),20);
// A pending generation must not publish its result after selection changes.
let release;context.get=()=>new Promise(resolve=>{release=resolve});
const pending=vm.runInContext('createContent()',context);vm.runInContext('selectedProducts.delete(fixture[0].code);selectionChanged()',context);
release({products:context.fixture,checkedAt:stamp,remaining:0,scanned:21});await pending;
assert.equal(element('copy-content').disabled,true);assert(element('content-feedback').textContent.includes('Lựa chọn đã đổi'));
// During refresh, frozen cards must remain selectable and their store buttons must not dereference missing live data.
vm.runInContext('data=[];stocks.clear();render();',context);
assert.doesNotThrow(()=>vm.runInContext('$("cards").onclick({target:{closest(){return {dataset:{stock:fixture[0].code}}}}})',context));
vm.runInContext('selectProduct(fixture[0].code,true)',context);
assert.equal(vm.runInContext('selectedProducts.has(fixture[0].code)',context),true);
// Completing scope verification replaces loading cards with retained selections.
vm.runInContext('scopeState={pending:true};render()',context);
assert(element('cards').innerHTML.includes('Đang tìm'));
vm.runInContext('scopeState={pending:false,errors:[]};render()',context);
assert(!element('cards').innerHTML.includes('Đang tìm'));
vm.runInContext('warnings=["nguồn lệch 1 mẫu"];render()',context);
assert(element('source-notes').textContent.includes('nguồn lệch 1 mẫu'));
assert.equal(element('errors').textContent,'');
console.log('Transient connection recovery, bounded retries, selection limit, bulk clear and generation race passed');
