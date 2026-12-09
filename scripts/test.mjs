import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {normalize,compare,filterStores,source,SECTORS} from '../worker/core.mjs';
import {clientSource} from './client-source.mjs';
const now=Date.parse('2026-12-09T04:00:00Z');
const p={productCode:'1234567890123',name:'Test',url:'dtdd/test',cateName:'Điện thoại',productPrices:[{scenario:0,isCanBuy:true,price:800,sysPrice:1000,startDate:'2026-12-01T00:00:00',endDate:'2026-12-31T23:59:59'}]};
const n=normalize(p,'dtdd',now);assert.equal(n.amount,200);assert.equal(n.percent,20);
assert.equal(normalize({...p,productPrices:[{...p.productPrices[0],isCanBuy:false}]},'dtdd',now),null);
assert.equal(normalize({...p,productPrices:[{...p.productPrices[0],endDate:'2026-12-08T23:59:59'}]},'dtdd',now),null);
assert.equal(normalize({...p,productPrices:[{...p.productPrices[0],scenario:1}]},'dtdd',now),null);
assert.equal(normalize({...p,productPrices:[{...p.productPrices[0],sysPrice:800}]},'dtdd',now).amount,0);
assert.deepEqual(filterStores({storeList:[{provinceID:1020,isStockAvailable:true,storeID:1},{provinceID:1027,isStockAvailable:true},{provinceID:1020,isStockAvailable:false}]}).map(s=>s.id),[1]);
assert.throws(()=>filterStores({}));assert.equal([{percent:10,amount:500,price:50,code:'b'},{percent:20,amount:200,price:50,code:'a'}].sort((a,b)=>compare(a,b,'amount'))[0].code,'b');
new vm.SourceTextModule(clientSource());
const d=await source('/Cate/GetproductCateV2',{pageIndex:0,pageSize:500,provinceId:1020,urlCate:'dtdd',filters:[]});assert.equal(d.remainingQuantity,0);assert(d.products.length>=d.totalProduct);
const live=d.products.map(p=>normalize(p,'dtdd')).filter(Boolean).sort((a,b)=>compare(a,b));assert(live.length>0);
let found=[];for(let p of live){let st=filterStores(await source('/Store/GetStoreByDeliveryPolicy',{productCode:p.code,provinceId:1020,wardId:0,haveStock:true,haveStore:true,siteId:1}));if(st.length)found.push({...p,stores:st});if(found.length===3)break}
assert(found.length>0);fs.writeFileSync('../leaders-phones.json',JSON.stringify(found,null,2));console.log(JSON.stringify({tests:'passed',catalogProducts:d.totalProduct,discounted:live.length,leaders:found.map(p=>({name:p.name,price:p.price,original:p.original,percent:p.percent,stores:p.stores.length}))},null,2));
