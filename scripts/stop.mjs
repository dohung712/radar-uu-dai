import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const installationId=createHash('sha256').update(root.toLowerCase()).digest('hex').slice(0,16);
const port=Number(process.env.RADAR_PORT||8787);if(!Number.isInteger(port)||port<1024||port>65535)throw Error('RADAR_PORT must be from 1024 to 65535');
try{const expected=Number(fs.readFileSync(path.join(root,'logs','server.pid'),'utf8'));const r=await fetch('http://127.0.0.1:'+port+'/local-control/status',{signal:AbortSignal.timeout(1500)});const s=await r.json();
if(s.application!=='radar-uu-dai'||s.pid!==expected||s.installationId!==installationId)throw Error('Khong dung tien trinh cua ban cai nay');process.kill(expected);console.log('Da dung Radar.');
}catch(e){console.log('Radar da dung hoac khong xac nhan duoc tien trinh: '+e.message)}
