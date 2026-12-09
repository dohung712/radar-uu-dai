import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {filterProducts,facetOptions,rankingTasks} from '../worker/filters.mjs';
import {normalize,canonicalBrand} from '../worker/core.mjs';
import {clientSource} from './client-source.mjs';
const products=[
  {code:'100001',sector:'dtdd',group:'Điện thoại',brand:'Samsung',model:'Galaxy S26',name:'Galaxy S26 256GB',percent:20,amount:200,price:800},
  {code:'100002',sector:'dtdd',group:'Điện thoại',brand:'Samsung',model:'Galaxy A57',name:'Galaxy A57 128GB',percent:10,amount:300,price:2700},
  {code:'100003',sector:'dtdd',group:'Điện thoại',brand:'Apple',model:'iPhone 17',name:'iPhone 17 256GB',percent:15,amount:400,price:2200},
  {code:'100004',sector:'phu-kien',group:'Ốp lưng',brand:'Samsung',model:'Ốp Galaxy S26',name:'Ốp lưng Galaxy S26',percent:60,amount:100,price:65},
  {code:'100005',sector:'dtdd',group:'Điện thoại',brand:'Samsung',model:'Galaxy A57',name:'Galaxy A57 256GB',percent:25,amount:500,price:1500},
];
assert.deepEqual(filterProducts(products,{sector:'dtdd',brand:'Samsung',model:'Galaxy A57'}).map(p=>p.code),['100002','100005']);
assert.deepEqual(facetOptions(products,{sector:'dtdd',group:'Điện thoại',brand:'Apple'}),{groups:['Điện thoại'],brands:['Apple','Samsung'],models:['iPhone 17']});
assert.equal(filterProducts(products,{query:'op lung'}).length,1);
assert.equal(filterProducts(products,{query:'100005'})[0].model,'Galaxy A57');
assert.equal(filterProducts(products,{sector:'laptop',brand:'Samsung'}).length,0);
assert.deepEqual(rankingTasks(filterProducts(products,{model:'Galaxy A57'}),'group','amount')[0].products.map(p=>p.code),['100005','100002']);
assert.equal(rankingTasks(products,'all','percent')[0].limit,20);
const raw={productCode:'100006',name:'Variant',modelName:'Model từ nguồn',productNameSKU:'SKU',url:'dtdd/test',brand:{brandName:' Samsung '},productPrices:[{scenario:0,isCanBuy:true,price:90,sysPrice:100}]};
assert.equal(normalize(raw,'dtdd').model,'Model từ nguồn');assert.equal(normalize(raw,'dtdd').brand,'Samsung');
assert.equal(normalize({...raw,modelName:null,productNameSKU:null},'dtdd').model,'Variant');
for(const b of ['Macbook','iPhone (Apple)','Ipad (Apple)','Apple'])assert.equal(canonicalBrand(b),'Apple');
const client=clientSource();
new vm.SourceTextModule(client);
// Execute the actual client filtering/ranking code with a minimal DOM. No source network or browser state.
const elements=new Map(),element=id=>{if(!elements.has(id))elements.set(id,{value:'',innerHTML:'',textContent:'',disabled:false,style:{},classList:{toggle(){}},insertAdjacentHTML(){},addEventListener(){}});return elements.get(id)};
element('view').value='all';element('auto').checked=false;
const context=vm.createContext({document:{getElementById:element,querySelectorAll:()=>[]},console,Intl,Date,Map,Set,setTimeout,clearTimeout,AbortSignal,Blob,URL});
const initialization=client.lastIndexOf('try{\n  const config=');assert(initialization>0);
vm.runInContext(client.slice(0,initialization),context);
context.fixture=products;
vm.runInContext('data=fixture;sectors=[{id:"dtdd",name:"Điện thoại"},{id:"phu-kien",name:"Phụ kiện"}];sector="dtdd";stocks.set("100001",{stores:[{name:"Cửa hàng"}],checkedAt:new Date().toISOString()});',context);
element('brand').value='Samsung';element('model').value='Galaxy A57';
context.stockCalls=[];
context.fetch=async url=>{const code=new URL(url,'http://local').searchParams.get('code');context.stockCalls.push(code);return {ok:true,json:async()=>({code,stores:[{name:'Cửa hàng Đà Nẵng',address:'Đà Nẵng'}],checkedAt:new Date().toISOString()})}};
await vm.runInContext('verifyScoped()',context);
assert.deepEqual([...context.stockCalls],['100005','100002']);
assert.equal(vm.runInContext('confirmed(filtered()).length',context),2);
assert.equal(element('export').disabled,false);
assert(element('scope-summary').textContent.includes('Galaxy A57'));
// Changing a parent must clear incompatible children and keep the sidebar/industry select synchronized.
vm.runInContext('chooseSector("phu-kien")',context);assert.equal(element('brand').value,'');assert.equal(element('model').value,'');assert.equal(element('group').value,'');assert.equal(element('sector-filter').value,'phu-kien');
vm.runInContext('clearTimeout(scopeTimer);scopeRevision++;scopeState=null',context);
console.log('Filter cascade, model identity, accent search, scoped stock ranking and UI syntax passed');
