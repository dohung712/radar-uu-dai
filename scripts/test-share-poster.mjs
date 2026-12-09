import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const els=new Map(),revoked=[],payloads=[],downloads=[];
const el=id=>{if(!els.has(id))els.set(id,{value:'',hidden:false,disabled:false,textContent:'',src:'',scrollIntoView(){},removeAttribute(name){this[name]=''}});return els.get(id)};
el('poster-layout').value='single';el('poster-save-panel').hidden=true;
el('poster-canvas').toBlob=cb=>cb(new Blob(['actual-png-bytes'],{type:'image/png'}));
let urlId=0;
const context=vm.createContext({$:el,Blob,File,Date,Map,console,selectedRevision:7,composerBusy:false,selectedProducts:new Map([['p',{}]]),URL:{createObjectURL:()=>`blob:test-${++urlId}`,revokeObjectURL:u=>revoked.push(u)},document:{body:{appendChild(){}},createElement:()=>({click(){downloads.push({href:this.href,name:this.download})},remove(){}})},navigator:{canShare:({files})=>files[0] instanceof File,share:payload=>{payloads.push(payload);return Promise.resolve()}}});
vm.runInContext(fs.readFileSync('worker/poster.mjs','utf8'),context);
const run=s=>vm.runInContext(s,context);
run('posterProducts=[{}];posterRevision=selectedRevision;posterExpiresAt=Date.now()+60000;preparePosterExport()');
assert(!el('save-poster').disabled);assert(!el('share-poster').disabled);assert(!el('download-poster').disabled);
// The native API is called synchronously from the click, with a ready File (no encoding await).
const sharing=run('$("share-poster").onclick()');assert.equal(payloads.length,1);assert(el('share-poster').disabled);await sharing;
assert.equal(payloads[0].files[0].type,'image/png');assert.equal(await payloads[0].files[0].text(),'actual-png-bytes');assert(!('url' in payloads[0]));assert(!el('share-poster').disabled);
let finishShare,calls=0;context.navigator.share=()=>{calls++;return new Promise(resolve=>{finishShare=resolve})};
const pending=run('sharePoster()');await run('sharePoster()');assert.equal(calls,1);finishShare();await pending;
run('$("save-poster").onclick()');assert(!el('poster-save-panel').hidden);assert(el('poster-save-image').src.startsWith('blob:'));assert(el('poster-canvas').hidden);
run('$("close-save-panel").onclick()');assert(el('poster-save-panel').hidden);assert(!el('poster-canvas').hidden);
run('$("download-poster").onclick()');assert(downloads[0].name.endsWith('-1.png'));
// Unsupported file sharing has a useful save-image fallback and never shares only the site URL.
context.navigator.canShare=()=>false;await run('sharePoster()');assert.equal(payloads.length,1);assert(!el('poster-save-panel').hidden);assert(el('poster-share-feedback').textContent.includes('Nhấn giữ'));
run('$("close-save-panel").onclick()');context.navigator.canShare=()=>true;
context.navigator.share=()=>Promise.reject(Object.assign(new Error('Cancelled'),{name:'AbortError'}));await run('sharePoster()');assert(el('poster-save-panel').hidden);assert(el('poster-share-feedback').textContent.includes('hủy'));
context.navigator.share=()=>Promise.reject(Object.assign(new Error('Blocked'),{name:'NotAllowedError'}));await run('sharePoster()');assert(!el('poster-save-panel').hidden);
// Expired or changed selection invalidates save, download, share and the image preview.
run('posterExpiresAt=Date.now()-1;renderPosterControls()');assert(el('save-poster').disabled);assert(el('share-poster').disabled);assert(el('download-poster').disabled);assert(el('poster-save-panel').hidden);assert(revoked.length>0);
const before=payloads.length;await run('sharePoster()');assert.equal(payloads.length,before);
const callbacks=[];el('poster-canvas').toBlob=cb=>callbacks.push(cb);
run('posterExpiresAt=Date.now()+60000;posterPage=0;preparePosterExport();posterPage=1;preparePosterExport()');
callbacks[0](new Blob(['old']));assert(el('share-poster').disabled);
callbacks[1](new Blob(['new'],{type:'image/png'}));assert(!el('share-poster').disabled);assert(run('posterExport.name').endsWith('-2.png'));
run('selectedRevision++;renderPosterControls()');assert(el('share-poster').disabled);
run('posterRevision=selectedRevision');el('poster-canvas').toBlob=cb=>cb(null);run('preparePosterExport()');assert(el('share-poster').disabled);assert(el('poster-share-feedback').textContent.includes('Chưa xuất'));
console.log('Ready PNG File shares in click, native cancel/error, save preview, download and stale-frame/selection/expiry guards passed');
