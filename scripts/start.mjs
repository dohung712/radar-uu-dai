import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const installationId=createHash('sha256').update(root.toLowerCase()).digest('hex').slice(0,16);
const port=Number(process.env.RADAR_PORT||8787);if(!Number.isInteger(port)||port<1024||port>65535)throw Error('RADAR_PORT must be from 1024 to 65535');
if(Number(process.versions.node.split('.')[0])<24)throw Error('Can Node.js 24 tro len tu https://nodejs.org/');
const origin='http://127.0.0.1:'+port;
async function status(){try{const r=await fetch(origin+'/local-control/status',{signal:AbortSignal.timeout(1200)});if(!r.ok)return null;const j=await r.json();return j.application==='radar-uu-dai'?j:null}catch{return null}}
const existing=await status();
if(existing&&existing.installationId!==installationId){console.error('Cong '+port+' dang duoc dung boi ban Radar khac. Tat ban do truoc, hoac doi RADAR_PORT.');process.exit(1)}
if(!existing){
  const build=spawnSync(process.execPath,['scripts/build.mjs'],{cwd:root,stdio:'inherit',windowsHide:true});if(build.status!==0)process.exit(1);
  const logs=path.join(root,'logs');fs.mkdirSync(logs,{recursive:true});
  const out=fs.openSync(path.join(logs,'server.log'),'a'),err=fs.openSync(path.join(logs,'error.log'),'a');
  const child=spawn(process.execPath,['scripts/dev.mjs'],{cwd:root,detached:true,windowsHide:true,stdio:['ignore',out,err]});
  child.unref();fs.closeSync(out);fs.closeSync(err);fs.writeFileSync(path.join(logs,'server.pid'),String(child.pid));
  let ready=false;for(let i=0;i<40;i++){await new Promise(r=>setTimeout(r,250));const s=await status();if(s?.installationId===installationId){ready=true;break}}
  if(!ready){console.error('Khong khoi dong duoc. Xem logs/error.log; cong '+port+' co the dang duoc dung.');process.exit(1)}
}
console.log('Radar san sang: '+origin+' - khong can ChatGPT.');
if(!process.argv.includes('--no-open')){let command,args;if(process.platform==='win32'){command='cmd.exe';args=['/d','/c','start','',origin]}else{command=process.platform==='darwin'?'open':'xdg-open';args=[origin]}const browser=spawn(command,args,{detached:true,windowsHide:true,stdio:'ignore'});browser.on('error',()=>console.log('Mo trinh duyet tai '+origin));browser.unref()}
