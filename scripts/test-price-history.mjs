import assert from 'node:assert/strict';
import fs from 'node:fs';
import {localHistoryDB} from './local-history-db.mjs';
import {recordPrices,historyApi,historyDate,radarApi} from '../worker/history.mjs';
const db=localHistoryDB(),now=Date.parse('2026-12-10T09:00:00Z');
const product=(i,price,extra={})=>({code:String(100000+i),sector:'dtdd',group:'Điện thoại',brand:'Samsung',model:'Fixture '+i,name:'Sản phẩm '+i,price,original:20000000,amount:20000000-price,percent:20,url:'https://www.thegioididong.com/dtdd/fixture',...extra});
const query=(params={})=>historyApi(new URL('http://localhost/api/price-history?'+new URLSearchParams({date:'2026-12-09',...params})),db,now);
try{
 assert.equal(historyDate('2026-12-09T16:59:59Z'),'2026-12-09');assert.equal(historyDate('2026-12-09T17:00:00Z'),'2026-12-10');
 await recordPrices(db,[product(9999,2000000,{priceCheckedAt:'2026-12-09T16:59:59Z'})],'2026-12-09T17:00:01Z');assert.equal(db.prepare('SELECT day FROM radar_prices WHERE code=?').bind('109999').first().day,'2026-12-09');
 const old=Array.from({length:240},(_,i)=>product(i,10000000));
 await recordPrices(db,old,'2026-12-09T09:00:00Z');
 const current=old.map((p,i)=>({...p,price:i<120?10000000-(120-i)*10000:10000000+(i-119)*10000}));
 current.push(product(999,5000000));await recordPrices(db,current,'2026-12-10T09:00:00Z');
 let j=await query();assert.equal(j.rows.length,50);assert.equal(j.total,120);assert.equal(j.rows[0].delta,-1200000);assert.equal(j.rows[0].previousPrice,10000000);assert.equal(j.coverage.today,241);assert.equal(j.coverage.matched,240);assert(j.hasMore);
 const page2=await query({offset:50});assert.equal(page2.rows.length,50);assert(!page2.rows.some(p=>j.rows.some(v=>v.code===p.code)));assert.equal(page2.nextOffset,100);
 const page3=await query({offset:100});assert.equal(page3.rows.length,20);assert(!page3.hasMore);
 j=await query({direction:'up'});assert.equal(j.rows[0].delta,1200000);assert.equal(j.rows[0].deltaPercent,12);
 assert.equal((await query({brand:'Apple'})).rows.length,0);assert.equal((await query({group:'Laptop'})).coverage.today,0);
 assert.equal((await query({date:'2026-12-08'})).coverage.baseline,0);assert.equal((await query({date:'2026-12-08'})).rows.length,0);
 await assert.rejects(query({date:'2026-02-30'}));await assert.rejects(query({date:'2026-12-10'}));await assert.rejects(query({offset:-1}));await assert.rejects(query({direction:'sql'}));
 // Last sample of a day wins; an older cached request must never overwrite it.
 await recordPrices(db,[product(0,6000000)],'2026-12-10T10:00:00Z');await recordPrices(db,[product(0,9900000)],'2026-12-10T08:00:00Z');
 j=await query();assert.equal(j.rows[0].price,6000000);assert.equal(j.rows[0].delta,-4000000);
 // Percent ordering differs from money ordering and uses previous sale price, never MSRP.
 await recordPrices(db,[product(1000,100000),product(1001,10000000)],'2026-12-09T09:00:00Z');await recordPrices(db,[product(1000,50000),product(1001,8000000)],'2026-12-10T09:00:00Z');
 j=await query({sort:'percent'});assert.equal(j.rows[0].code,'101000');assert.equal(j.rows[0].deltaPercent,-50);
 // A source failure does not fabricate snapshots; a storage failure does not hide valid prices.
 const orig=globalThis.fetch;try{globalThis.fetch=async()=>Response.json({code:0,data:{products:[{productCode:'888888',name:'Real source fixture',url:'/dtdd/fixture',brand:{brandName:'Test'},cateName:'Điện thoại',productPrices:[{scenario:0,isCanBuy:true,price:5000000,sysPrice:6000000}]}],totalProduct:1,remainingQuantity:0}});const live=await radarApi(new URL('http://localhost/api/catalog?sector=dtdd&page=0'),{},{});assert.equal(live.products.length,1);assert.equal(live.historySaved,false);assert(live.historyWarning)}finally{globalThis.fetch=orig}
 console.log('SQL history: VN midnight, daily last sample, 50+50 pagination, exact-date gaps, filters, money/percent, same SKU and storage failure passed');
}finally{db.close()}
// Exercise the same persistent database adapter shipped in the standalone app.
const name='price-history-test-'+process.pid+'.sqlite';
try{let file=localHistoryDB(name);await recordPrices(file,[product(0,1000000)],'2026-12-09T09:00:00Z');file.close();file=localHistoryDB(name);assert.equal(file.prepare('SELECT COUNT(*) AS n FROM radar_prices').first().n,1);file.close();console.log('Local history survives closing and reopening the app')}finally{for(const suffix of ['','-wal','-shm'])if(fs.existsSync(name+suffix))fs.unlinkSync(name+suffix)}
