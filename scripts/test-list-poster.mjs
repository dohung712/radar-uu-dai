import assert from 'node:assert/strict';
import vm from 'node:vm';
import {clientSource} from './client-source.mjs';
import {rankingTasks} from '../worker/filters.mjs';
const elements=new Map(),drawn=[];
const gradient=()=>({addColorStop(){}});
const ctx={createLinearGradient:gradient,createRadialGradient:gradient,save(){},restore(){},arc(){},stroke(){},moveTo(){},lineTo(){},clearRect(){},beginPath(){},roundRect(){},fill(){},drawImage(){},fillRect(){},fillText(t){drawn.push(t)},measureText:t=>({width:String(t).length*13})};
const element=id=>{if(!elements.has(id))elements.set(id,{value:'',checked:false,innerHTML:'',textContent:'',disabled:false,style:{},classList:{toggle(){}},insertAdjacentHTML(){},addEventListener(){},toBlob:cb=>cb(new Blob(["test-png"],{type:"image/png"})),getContext:()=>ctx});return elements.get(id)};
element('view').value='all';element('result-limit').value='20';element('content-type').value='post';element('content-layout').value='combined';
const context=vm.createContext({document:{getElementById:element,querySelectorAll:()=>[]},console,Intl,Date,Map,Set,setTimeout,clearTimeout,AbortSignal,Blob,URL});
const script=clientSource();vm.runInContext(script.slice(0,script.lastIndexOf('try{\n  const config=')),context);
const stamp=new Date().toISOString();context.fixture=Array.from({length:25},(_,i)=>({code:String(100001+i),sector:'dtdd',group:'Điện thoại',brand:'Samsung',model:'Model '+i,name:'Sản phẩm '+i+' đầy đủ tên',price:8000000,original:10000000,amount:2000000,percent:20,priceCheckedAt:stamp,stockCheckedAt:stamp}));
vm.runInContext('data=fixture;sectors=[{id:"dtdd",name:"Điện thoại"}];for(const p of fixture)stocks.set(p.code,{stores:[{address:"Đà Nẵng"}],checkedAt:new Date().toISOString()});render()',context);
assert.equal((element('cards').innerHTML.match(/data-select-product=/g)||[]).length,20);
for(const label of ['Giá gốc','Giá bán','Tiết kiệm','Giảm %','10.000.000₫','8.000.000₫','2.000.000₫','Sản phẩm 0 đầy đủ tên'])assert(element('cards').innerHTML.includes(label));
element('result-limit').value='10';vm.runInContext('render()',context);assert.equal((element('cards').innerHTML.match(/data-select-product=/g)||[]).length,10);
vm.runInContext('$("select-filtered").onclick()',context);assert.equal(vm.runInContext('selectedProducts.size',context),10);
assert.equal(rankingTasks(context.fixture,'group','amount',10)[0].limit,10);
// Valid source images are attached to each exact product code before marketing export.
vm.runInContext('for(const p of fixture){p.image="https://cdn.tgdd.vn/fixture-"+p.code+".jpg";posterImages.set(p.code,{naturalWidth:100,naturalHeight:100})}',context);
// Twenty validated products become five distinct four-product PNG pages.
vm.runInContext('posterProducts=fixture.slice(0,20);posterShop={...DEFAULT_SHOP};posterRevision=selectedRevision;posterExpiresAt=Date.now()+60000;drawPoster()',context);
assert(element('poster-counter').textContent.includes('Ảnh 1 / 5'));assert(drawn.includes('Tiết kiệm 2.000.000₫'));assert(drawn.includes('−20%'));assert(!element('download-poster').disabled);
vm.runInContext('$("poster-next").onclick()',context);assert(element('poster-counter').textContent.includes('Ảnh 2 / 5'));
vm.runInContext('posterPage=4;drawPoster()',context);assert(element('poster-next').disabled);assert(drawn.some(t=>t.includes('Sản phẩm 19')));
vm.runInContext('selectionChanged()',context);assert(element('download-poster').disabled);assert(element('poster-canvas').hidden);
vm.runInContext('posterRevision=selectedRevision;posterExpiresAt=Date.now()-1;renderPosterControls()',context);assert(element('download-poster').disabled);
// Individual layout creates one full-size image per selected product.
element('poster-layout').value='single';vm.runInContext('posterExpiresAt=Date.now()+60000;drawPoster()',context);
assert(element('poster-counter').textContent.includes('Ảnh 5 / 20'));
vm.runInContext('posterPage=19;drawPoster()',context);assert(element('poster-next').disabled);
element('poster-layout').value='collection';vm.runInContext('posterProducts=fixture.slice(0,2);posterPage=0;drawPoster()',context);assert(element('poster-counter').textContent.includes('2 sản phẩm trên ảnh'));
vm.runInContext('posterProducts=fixture.slice(0,3);drawPoster()',context);assert(element('poster-counter').textContent.includes('3 sản phẩm trên ảnh'));
drawn.length=0;
vm.runInContext('posterProducts=[{...fixture[0],original:8000000,amount:0,percent:0}];posterPage=0;drawPoster()',context);
assert(drawn.includes('Không có giảm giá trực tiếp'));assert(drawn.includes('GIÁ BÁN'));assert(!drawn.includes('−0%'));assert(!drawn.some(t=>String(t).startsWith('Giá gốc')));assert(!drawn.some(t=>String(t).startsWith('Tiết kiệm')));
console.log('10/20 complete price rows, ranking limits, five poster pages and stale-image blocking passed');
