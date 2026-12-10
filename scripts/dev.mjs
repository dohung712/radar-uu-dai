import http from 'node:http';
import {localHistoryDB} from './local-history-db.mjs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import worker from '../dist/server/index.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const historyDB=localHistoryDB(path.join(root,'data','price-history.sqlite'));
const installationId=createHash('sha256').update(root.toLowerCase()).digest('hex').slice(0,16);
const port=Number(process.env.RADAR_PORT||8787);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('RADAR_PORT must be an integer from 1024 to 65535');
const server=http.createServer(async(req,res)=>{try{
  if(req.method==='GET'&&req.url==='/local-control/status'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({application:'radar-uu-dai',pid:process.pid,installationId}));return}
  const r=await worker.fetch(new Request('http://127.0.0.1:'+port+req.url),{DB:historyDB},{waitUntil:p=>p.catch(()=>{})});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
}catch(e){res.writeHead(500);res.end(e.message)}});
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'Cong '+port+' dang duoc su dung. Hay tat ban Radar khac hoac doi RADAR_PORT.':e.message);process.exit(1)});
server.listen(port,'127.0.0.1',()=>console.log('Radar: http://127.0.0.1:'+port));
