import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
export function localAccessDB(filename=':memory:'){
  const sqlite=new DatabaseSync(filename);
  if(!sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='radar_users'").get())sqlite.exec(fs.readFileSync('drizzle/0000_access.sql','utf8'));
  if(!sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='radar_prices'").get())sqlite.exec(fs.readFileSync('drizzle/0001_price_history.sql','utf8'));
  if(!sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='radar_dmx_prices'").get())sqlite.exec(fs.readFileSync('drizzle/0002_dmx_prices.sql','utf8'));
  if(!sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='radar_used_prices'").get())sqlite.exec(fs.readFileSync('drizzle/0003_used_prices.sql','utf8'));
  if(!sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='radar_access_requests'").get())sqlite.exec(fs.readFileSync('drizzle/0004_access_requests.sql','utf8'));
  if(!sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='radar_daily_scan_runs'").get())sqlite.exec(fs.readFileSync('drizzle/0005_daily_scan.sql','utf8'));
  if(!sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='radar_timed_scan_runs'").get())sqlite.exec(fs.readFileSync('drizzle/0006_timed_scan.sql','utf8'));
  if(!sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='radar_contact_profiles'").get())sqlite.exec(fs.readFileSync('drizzle/0007_contact_profiles.sql','utf8'));
  if(!sqlite.prepare('PRAGMA table_info(radar_timed_scan_prices)').all().some(column=>column.name==='brand'))sqlite.exec(fs.readFileSync('drizzle/0008_timed_price_brand.sql','utf8'));
  function prepared(sql,args=[]){return {sql,args,bind(...args){return prepared(sql,args)},async first(){return sqlite.prepare(sql).get(...args)||null},async all(){return {results:sqlite.prepare(sql).all(...args)}},async run(){const info=sqlite.prepare(sql).run(...args);return {success:true,meta:{changes:Number(info.changes)}}}}}
  return {sqlite,prepare:prepared,async batch(statements){sqlite.exec('BEGIN IMMEDIATE');try{const results=[];for(const statement of statements)results.push(await statement.run());sqlite.exec('COMMIT');return results}catch(e){sqlite.exec('ROLLBACK');throw e}},close(){sqlite.close()}};
}
