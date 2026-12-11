import assert from 'node:assert/strict';
import fs from 'node:fs';
import {localAccessDB} from './local-access-db.mjs';
const {default:worker}=await import('../dist/server/index.js?test='+Date.now());
const DB=localAccessDB(),env={ACCESS_AUTH_REQUIRED:'1',ACCESS_SETUP_ALLOWED:'1',RADAR_ACCESS_PEPPER:'fixture-only-testing-pepper-not-production',DB},origin='https://radar.test';
const call=(path,{method='GET',data,cookie,owner=false,csrf}={})=>worker.fetch(new Request(origin+path,{method,headers:{...(data?{'Content-Type':'application/json',Origin:origin}:{}),...(cookie?{Cookie:cookie}:{}),...(owner?{'oai-authenticated-user-email':'dohung712@gmail.com'}:{}),...(csrf?{'X-Radar-CSRF':csrf}:{})},...(data?{body:JSON.stringify(data)}:{})}),env,{});
try{
 assert.equal((await worker.fetch(new Request(origin+'/api/config'),{},{})).status,503);
 assert.equal((await call('/')).status,303);for(const path of ['/api/config','/api/used/config','/api/used/groups?category=tu-lanh','/api/catalog?retailer=dmx&sector=tu-lanh','/api/price-history?date=2026-12-09','/api/catalog?sector=dtdd','/api/product?sector=dtdd&code=0131491005412','/product-image?url=https://cdn.tgdd.vn/test.jpg','/download/radar-windows.zip'])assert.equal((await call(path)).status,401);
 const setup=await call('/auth/setup',{method:'POST',data:{password:'Fixture-only-setup-1234'},owner:true});assert.equal(setup.status,200);const admin=setup.headers.get('set-cookie').split(';')[0];
 const me=await (await call('/auth/me',{cookie:admin})).json();const invite=await (await call('/auth/admin/invite',{method:'POST',cookie:admin,csrf:me.csrf,data:{email:'viewer@example.com'}})).json();
 const token=new URLSearchParams(new URL(invite.link).hash.slice(1)).get('token');const activated=await call('/auth/activate',{method:'POST',data:{token,password:'Fixture-only-viewer-1234'}});const viewer=activated.headers.get('set-cookie').split(';')[0];
 const page=await call('/',{cookie:viewer});assert.equal(page.status,200);const html=await page.text();assert(html.includes('viewer@example.com'));assert(!html.includes('Quản trị Radar'));assert(html.includes('id="share-poster"'));assert.equal(page.headers.get('cache-control'),'no-store');
 const viewerStatus=await (await call('/auth/me',{cookie:viewer})).json();
 assert.equal((await call('/auth/profile',{method:'POST',cookie:viewer,csrf:viewerStatus.csrf,data:{name:'Nguyễn Văn An',phone:'0912345678'}})).status,200);
 const viewerWithContact=await (await call('/',{cookie:viewer})).text();
 assert(viewerWithContact.includes('data-contact-name="Văn An" data-contact-phone="0912345678"'));
 assert(!viewerWithContact.includes('href="/admin#history"'));
 assert(html.includes('<body data-radar-role="viewer">'));
 assert.equal((await call('/api/config',{cookie:viewer})).status,200);assert.equal((await (await call('/api/config?retailer=dmx',{cookie:viewer})).json()).sectors.length,30);assert.equal((await call('/download/radar-windows.zip',{cookie:viewer})).status,403);assert.equal((await call('/admin',{cookie:viewer})).status,403);
 for(const path of ['/api/used/config','/api/used/compare','/api/price-history','/auth/admin/daily-scan','/auth/admin/daily-scan/changes']){
   assert.equal((await call(path,{cookie:viewer})).status,403);
   assert.equal((await call(path)).status,401);
 }
 assert.equal((await call('/api/used/config',{cookie:admin})).status,200);
 assert.deepEqual(await (await call('/auth/admin/daily-scan',{cookie:admin})).json(),{runs:[]});
 const mcpCall=async(email,method,params)=>worker.fetch(new Request(origin+'/mcp',{method:'POST',headers:{
   'Content-Type':'application/json',...(email?{'oai-authenticated-user-id':'identity-fixture','oai-authenticated-user-email':email}:{})
 },body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}),env,{});
 const tools=await (await mcpCall(null,'tools/list')).json();
 assert.equal(tools.result.tools[0].name,'radar_daily_scan');
 assert.deepEqual(tools.result.tools[0].inputSchema.properties.slot.enum,['06:00','21:10']);
 const action={name:'radar_daily_scan',arguments:{action:'status'}};
 assert.equal((await mcpCall(null,'tools/call',action)).status,403);
 assert.equal((await mcpCall('viewer@example.com','tools/call',action)).status,403);
 const serviceStatus=await (await mcpCall('dohung712@gmail.com','tools/call',action)).json();
 assert.deepEqual(JSON.parse(serviceStatus.result.content[0].text),{status:'not_started',terminal:false});
 const eveningStatus={name:'radar_daily_scan',arguments:{action:'status',slot:'21:10',date:'2026-12-10'}};
 const knownSlot=await (await mcpCall('dohung712@gmail.com','tools/call',eveningStatus)).json();
 assert.deepEqual(JSON.parse(knownSlot.result.content[0].text),{status:'not_started',terminal:false});
 const invalidSlot={name:'radar_daily_scan',arguments:{action:'advance',slot:'22:10'}};
 const deniedSlot=await (await mcpCall('dohung712@gmail.com','tools/call',invalidSlot)).json();
 assert.equal(deniedSlot.error.code,-32602);
 const fetchBeforeSlotTest=globalThis.fetch;
 const realNow=Date.now;
 try{
   globalThis.fetch=async url=>Response.json({code:0,data:String(url).includes('used-product')
     ?{items:[],remain:0,total:0}
     :{products:[],totalProduct:0,remainingQuantity:0}});
   for(const slot of ['06:00','21:10']){
     Date.now=()=>Date.parse('2026-12-10T'+slot+':25+07:00');
     const params={name:'radar_daily_scan',arguments:{action:'advance',slot,date:'2026-12-10'}};
     const reply=await (await mcpCall('dohung712@gmail.com','tools/call',params)).json();
     const saved=JSON.parse(reply.result.content[0].text);
     assert.equal(saved.slot,slot);
     assert.equal(saved.id,'daily-2026-12-10-'+slot.replace(':',''));
   }
 }finally{
   Date.now=realNow;
   globalThis.fetch=fetchBeforeSlotTest;
 }
 const savedSlots=await (await call('/auth/admin/daily-scan',{cookie:admin})).json();
 assert.deepEqual(savedSlots.runs.map(r=>r.slot),['21:10','06:00']);
 // A second staff click must read upstream again even while the normal cache is hot.
 const realFetch=globalThis.fetch;
 let upstreamCalls=0;
 try{
   globalThis.fetch=async()=>{
     upstreamCalls++;
     const price=8000000-upstreamCalls*100000;
     return Response.json({code:0,data:{products:[
       {productCode:'9998765432111',name:'Fixture',url:'fixture',productPrices:[{scenario:0,isCanBuy:true,price,sysPrice:10000000}]}
     ],totalProduct:1,remainingQuantity:0}});
   };
   const catalog='/api/catalog?retailer=tgdd&sector=dtdd';
   const first=await (await call(catalog,{cookie:viewer})).json();
   const second=await (await call(catalog,{cookie:viewer})).json();
   assert.equal(upstreamCalls,2);
   assert.equal(first.products[0].original,10000000);
   assert.equal(second.products[0].price,7800000);
   assert.equal(DB.sqlite.prepare('SELECT COUNT(*) AS n FROM radar_prices').get().n,0);
 }finally{globalThis.fetch=realFetch}
 const adminPage=await (await call('/',{cookie:admin})).text();assert(adminPage.includes('Quản trị Radar'));
 assert(adminPage.includes('href="/admin#history"'));
 await call('/auth/admin/revoke',{method:'POST',cookie:admin,csrf:me.csrf,data:{email:'viewer@example.com'}});assert.equal((await call('/api/config',{cookie:viewer})).status,401);
 // The login/invite UI is valid module JavaScript, and there is no public registration endpoint.
 const portal=fs.readFileSync('worker/access-ui.html','utf8');const script=portal.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
 const vm=await import('node:vm');new vm.SourceTextModule(script);assert.equal((await call('/auth/register',{method:'POST',cookie:admin,csrf:me.csrf,data:{email:'random@example.com'}})).status,404);
 console.log('Built Worker gates HTML/API/images/downloads, preserves authenticated tool, blocks viewer admin/download, revokes sessions; portal script compiles');
}finally{DB.close()}
