import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
export function localHistoryDB(filename=':memory:'){
  if(filename!==':memory:')fs.mkdirSync(path.dirname(filename),{recursive:true});
  const sqlite=new DatabaseSync(filename);sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000');
  if(!sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='radar_prices'").get())sqlite.exec(fs.readFileSync(new URL('../drizzle/0001_price_history.sql',import.meta.url),'utf8'));
  if(!sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='radar_dmx_prices'").get())sqlite.exec(fs.readFileSync(new URL('../drizzle/0002_dmx_prices.sql',import.meta.url),'utf8'));
  if(!sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='radar_used_prices'").get())sqlite.exec(fs.readFileSync(new URL('../drizzle/0003_used_prices.sql',import.meta.url),'utf8'));
  function prepared(sql,args=[]){return {bind(...args){return prepared(sql,args)},first(){return sqlite.prepare(sql).get(...args)||null},all(){return {results:sqlite.prepare(sql).all(...args)}},run(){const info=sqlite.prepare(sql).run(...args);return {success:true,meta:{changes:Number(info.changes)}}}}}
  return {sqlite,prepare:prepared,batch(statements){sqlite.exec('BEGIN IMMEDIATE');try{const result=statements.map(s=>s.run());sqlite.exec('COMMIT');return result}catch(e){sqlite.exec('ROLLBACK');throw e}},close(){sqlite.close()}};
}
