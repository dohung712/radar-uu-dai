import assert from 'node:assert/strict';
import vm from 'node:vm';
import {DEFAULT_SHOP,generateContent,ownShopStock,contentFacts} from '../worker/content.mjs';
import {clientSource} from './client-source.mjs';
const stamp=new Date().toISOString();
const p={code:'100001',name:'Điện thoại kiểm thử 256GB',sector:'dtdd',model:'Model kiểm thử',brand:'Hãng kiểm thử',price:14490000,original:15490000,amount:99,percent:99,priceCheckedAt:stamp,stockCheckedAt:stamp,url:'https://www.thegioididong.com/dtdd/test',stores:[{address:'325 Điện Biên Phủ, Phường Thanh Khê, Thành phố Đà Nẵng'}]};
for(const type of ['post','consult','intro']){
  const result=generateContent([p],{type});assert(result.includes('14.490.000₫'));assert(result.includes('1.000.000₫'));assert(result.includes('6,5%'));assert(result.includes(DEFAULT_SHOP.address));assert(result.includes(DEFAULT_SHOP.name));assert(!result.includes('325 Điện Biên Phủ'));assert(!result.includes('Đã xác nhận còn hàng tại địa chỉ cửa hàng'));assert(!result.includes('99%'));
}
assert.equal(ownShopStock(p.stores),false);
const own=[{address:'351 Nguyễn Hữu Thọ, Phường Hòa Cường, Thành phố Đà Nẵng, Việt Nam'}];
assert.equal(ownShopStock(own),true);
assert.equal(ownShopStock([{address:'351 Nguyễn Hữu Thọ, Thành phố khác'}]),false);
assert.equal(ownShopStock([{address:'3510 Nguyễn Hữu Thọ, Đà Nẵng'}]),false);
assert(generateContent([{...p,stores:own}]).includes('Đã xác nhận còn hàng tại địa chỉ cửa hàng bên dưới lúc'));
assert(!generateContent([p],{includeLinks:false}).includes(p.url));
assert.equal(generateContent([p,{...p,code:'100002',name:'Sản phẩm thứ hai'}],{layout:'separate'}).split(DEFAULT_SHOP.address).length-1,2);
assert.throws(()=>generateContent([],{}));assert.throws(()=>contentFacts({...p,price:0}));
assert.throws(()=>generateContent([p],{shop:{name:'',address:''}}));
for(const type of ['post','consult','intro']){
 const text=generateContent([{...p,original:p.price}],{type});assert(text.includes('Không có giảm giá trực tiếp'));assert(!/Giảm 0|giảm 0|Tiết kiệm 0/.test(text));
 const unknown=generateContent([{...p,original:null}],{type});assert(unknown.includes('Chưa có giá gốc để đối chiếu'));assert(!unknown.includes('Giá tham chiếu: 0₫'));assert(!unknown.includes('0%'));
}
const elements=new Map(),element=id=>{if(!elements.has(id))elements.set(id,{value:'',checked:false,innerHTML:'',textContent:'',disabled:false,style:{},classList:{toggle(){}},insertAdjacentHTML(){},addEventListener(){}});return elements.get(id)};
element('view').value='all';element('content-type').value='consult';element('content-layout').value='combined';element('content-links').checked=true;
const saved=new Map(),context=vm.createContext({document:{getElementById:element,querySelectorAll:()=>[]},localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},console,Intl,Date,Map,Set,setTimeout,clearTimeout,AbortSignal,Blob,URL});
const source=clientSource();new vm.SourceTextModule(source);vm.runInContext(source.slice(0,source.lastIndexOf('try{\n  const config=')),context);
context.fixture=p;
vm.runInContext('data=[fixture];sectors=[{id:"dtdd",name:"Điện thoại"}];selectedProducts.set(fixture.code,fixture)',context);
const calls=[];
context.fetch=async url=>{calls.push(url);const body=url.includes('/api/catalog')?{products:[{...p,price:13990000,amount:1500000,percent:9.7}],checkedAt:stamp,remaining:0,scanned:1}: {code:p.code,stores:own,checkedAt:stamp};return {ok:true,json:async()=>body}};
await vm.runInContext('createContent()',context);
assert(calls.some(x=>x.startsWith('/api/catalog')));assert(calls.some(x=>x.startsWith('/api/stock')));
assert(element('content-output').value.includes('13.990.000₫'));assert(element('content-output').value.includes('1.500.000₫'));assert.equal(element('copy-content').disabled,false);
// Changing the selection must invalidate an existing draft rather than copying stale prices.
vm.runInContext('selectedProducts.delete(fixture.code);selectionChanged()',context);assert.equal(element('copy-content').disabled,true);
// A source failure must never fall back to a stale selected price.
vm.runInContext('selectedProducts.set(fixture.code,fixture);selectionChanged();get=async()=>{throw Error("source unavailable")}',context);
await vm.runInContext('createContent()',context);assert.equal(element('copy-content').disabled,true);assert(element('content-feedback').textContent.includes('Chưa có sản phẩm đủ dữ liệu'));
assert.equal(element('shop-address').value,DEFAULT_SHOP.address);
element('shop-contact').value='0900 000 000';vm.runInContext('$("shop-form").onsubmit({preventDefault(){}})',context);assert([...saved.values()].some(v=>v.includes('0900 000 000')));
console.log('3 content formats, exact discounts, own-store evidence, refreshed prices, stale-draft blocking and shop persistence passed');
