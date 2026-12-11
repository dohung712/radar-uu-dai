import fs from 'node:fs';
fs.mkdirSync('dist/server',{recursive:true});fs.mkdirSync('dist/.openai',{recursive:true});
const core=fs.readFileSync('worker/delivery.mjs','utf8').replaceAll('export ','')+'\n'+fs.readFileSync('worker/dmx-categories.mjs','utf8').replaceAll('export ','')+'\n'+fs.readFileSync('worker/scan-groups.mjs','utf8').replaceAll('export ','')+'\n'+fs.readFileSync('worker/core.mjs','utf8').replace("import {SCAN_GROUPS} from './scan-groups.mjs';",'').replace("import {DMX_SECTORS,DMX_GROUPS} from './dmx-categories.mjs';",'').replace("import {DELIVERY_DESTINATION,qualifyDelivery} from './delivery.mjs';",'').replaceAll('export ','')+'\n'+fs.readFileSync('worker/product-image.mjs','utf8').replaceAll('export ','')+'\n'+fs.readFileSync('worker/access.mjs','utf8').replaceAll('export ','');
const usedCore=fs.readFileSync('worker/used.mjs','utf8').replace("import {cached} from './core.mjs';",'').replaceAll('export ','');
const historyCore=fs.readFileSync('worker/history.mjs','utf8').replace("import {api} from './core.mjs';",'').replace("import {usedApi} from './used.mjs';",'').replaceAll('export ','');
const scheduleSource=['worker/daily-scan.mjs','worker/scheduled-access.mjs'].map(file=>fs.readFileSync(file,'utf8').replace(/^import .+;\r?\n/gm,'').replaceAll('export ','')).join('\n');
const filters=fs.readFileSync('worker/filters.mjs','utf8').replaceAll('export ','');
const content=fs.readFileSync('worker/content.mjs','utf8').replaceAll('export ','');
const composer=fs.readFileSync('worker/composer.mjs','utf8')+'\n'+fs.readFileSync('worker/poster.mjs','utf8')+'\n'+fs.readFileSync('worker/history-client.mjs','utf8')+'\n'+fs.readFileSync('worker/retailer-client.mjs','utf8')+'\n'+fs.readFileSync('worker/used-client.mjs','utf8');
const client=fs.readFileSync('worker/client.mjs','utf8').replace('/* FILTER_FUNCTIONS */',filters).replace('/* CONTENT_FUNCTIONS */',content).replace('/* COMPOSER_SCRIPT */',composer);
const html=fs.readFileSync('worker/ui.html','utf8').replace('/* CLIENT_SCRIPT */',client),accessHtml=fs.readFileSync('worker/access-ui.html','utf8');
const zipPath='assets/radar-windows.zip',zip=fs.existsSync(zipPath)?fs.readFileSync(zipPath).toString('base64'):'';
fs.writeFileSync('dist/server/index.js',core+'\n'+usedCore+'\n'+historyCore+'\n'+scheduleSource+'\nconst HTML='+JSON.stringify(html)+';\nconst ACCESS_HTML='+JSON.stringify(accessHtml)+';\nconst WINDOWS_ZIP='+JSON.stringify(zip)+`;\n
export default {async fetch(request,env={},ctx={}){
  const url=new URL(request.url);let viewer=null;
  if(url.pathname==='/mcp')return scheduledAccess(request,env,ctx);
  if(env.ACCESS_AUTH_REQUIRED!=='0'){
    const gate=await accessGate(request,env,ACCESS_HTML);if(gate.response)return gate.response;viewer=gate.user;
  }
  if(request.method!=='GET')return new Response('Method not allowed',{status:405});
  const path=url.pathname,isViewer=viewer?.role==='viewer',isAdmin=viewer?.role==='admin'&&viewer.email===ACCESS_ADMIN;
  if(path==='/auth/admin/daily-scan'||path==='/auth/admin/daily-scan/changes'){
    if(!isAdmin)return accessJson({error:'Không có quyền quản trị.'},403);
    try{
      return accessJson(path.endsWith('/changes')?await dailyScanChanges(url,env.DB):await listDailyScanRuns(env.DB));
    }catch(error){
      if(error.status===400)return accessJson({error:error.message},400);
      console.error('Daily scan dashboard request failed',error);
      return accessJson({error:'Chưa đọc được kết quả quét buổi sáng.'},502);
    }
  }
  if(isViewer&&(path==='/api/price-history'||path==='/api/used'||path.startsWith('/api/used/'))){
    return accessJson({error:'Chức năng dành cho quản trị.'},403);
  }
  if(url.pathname==='/download/radar-windows.zip'){
    if(viewer&&viewer.role!=='admin')return new Response('Bản web không cung cấp bản chạy độc lập cho tài khoản người xem.',{status:403});
    if(!WINDOWS_ZIP)return new Response('Use the downloaded local package',{status:404});
    const bytes=Uint8Array.from(atob(WINDOWS_ZIP),c=>c.charCodeAt(0));return new Response(bytes,{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename=Radar-uu-dai-Da-Nang.zip','Cache-Control':'no-store'}});
  }
  if(url.pathname==='/product-image')return productImage(url);
  if(url.pathname.startsWith('/api/')){try{return Response.json(await radarApi(url,ctx,env,{fresh:isViewer||(isAdmin&&url.searchParams.get('fresh')==='1'),saveHistory:!isViewer}),{headers:{'Cache-Control':'no-store'}})}catch(e){return Response.json({error:e.message},{status:502,headers:{'Cache-Control':'no-store'}})}}
  if(url.pathname!=='/')return new Response('Not found',{status:404});
  const page=viewer?HTML.replace('<body>',(isViewer?'<body data-radar-role="viewer">':'<body>')+accessAppHeader(viewer)).replaceAll('<a class="btn" href="/download/radar-windows.zip" download>','<a class="btn" href="/download/radar-windows.zip" download '+(isAdmin?'':'hidden')+'>'):HTML;
  return new Response(page,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':viewer?'no-store':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
}};`);
if(fs.existsSync('.openai/hosting.json'))fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
if(fs.existsSync('drizzle'))fs.cpSync('drizzle','dist/drizzle',{recursive:true});
console.log('Worker built with optional server-side email access');
