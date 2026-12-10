import assert from 'node:assert/strict';
import vm from 'node:vm';
import {clientSource} from './client-source.mjs';
const els=new Map(),el=id=>{if(!els.has(id))els.set(id,{value:'',innerHTML:'',textContent:'',hidden:false,disabled:false,style:{},classList:{toggle(){}},insertAdjacentHTML(){},addEventListener(){}});return els.get(id)};
el('view').value='all';el('result-limit').value='20';el('history-sort').value='amount';
const c=vm.createContext({document:{getElementById:el,querySelectorAll:()=>[]},console,Intl,Date,Map,Set,URL,URLSearchParams,AbortSignal,Blob,setTimeout:()=>1,clearTimeout(){}});
const source=clientSource();vm.runInContext(source.slice(0,source.lastIndexOf('try{\n  const config=')),c);const run=s=>vm.runInContext(s,c);
const stamp=new Date().toISOString(),requests=[];
c.getHistory=async path=>{const q=new URL(path,'http://local').searchParams;requests.push(Object.fromEntries(q));const direction=q.get('direction'),offset=Number(q.get('offset')),limit=Number(q.get('limit'));return {rows:Array.from({length:Math.min(limit,120-offset)},(_,n)=>{const i=offset+n;return {code:String((direction==='up'?100000:200000)+i),name:'Test '+direction+' '+i,model:'Test',brand:'Samsung',sector:'dtdd',group:'Điện thoại',url:'https://www.thegioididong.com/dtdd/test',price:5000000,original:6000000,amount:1000000,percent:16,previousPrice:6000000,delta:(direction==='up'?1:-1)*(120-i)*10000,deltaPercent:120-i,priceCheckedAt:stamp,previousCheckedAt:stamp}}),nextOffset:Math.min(offset+limit,120),hasMore:offset+limit<120,coverage:{baseline:120,today:125,matched:120}}};
run('get=getHistory;check=async p=>{const st={stores:[{address:"Đà Nẵng"}],checkedAt:new Date().toISOString()};stocks.set(p.code,st);return st}');
await run('loadHistory()');assert.equal(run('historyState.up.rows.length'),50);assert.equal(run('historyState.down.rows.length'),50);assert.equal(requests.length,2);assert(el('history-down').innerHTML.includes('Biến động giá bán'));
await run('loadHistory("down")');assert.equal(run('historyState.down.rows.length'),100);assert.equal(run('historyState.up.rows.length'),50);
await run('loadHistory("down")');assert.equal(run('historyState.down.rows.length'),120);assert(el('history-more-down').disabled);
run('selectProduct("200000",true)');assert.equal(run('selectedProducts.size'),1);assert.equal(run('selectedProducts.get("200000").name'),'Test down 0');
el('brand').value='Apple';run('invalidateHistory()');assert.equal(run('historyProducts.size'),0);assert.equal(el('history-down').innerHTML,'');assert(el('history-more-down').disabled);
run('selectedProducts.clear();showTopDiscounts(100)');assert.equal(el('result-limit').value,'100');assert.equal(el('discount-filter').value,'discounted');assert.equal(el('brand').value,'Apple');assert.equal(run('displayLimit()'),100);
// Replacing the scope while a request is pending discards the old response.
let release;const pending=new Promise(resolve=>{release=resolve});c.delayed=()=>pending;run('get=delayed');const task=run('loadHistory()');el('group').value='Tai nghe';run('invalidateHistory()');release({rows:[],coverage:{baseline:0},nextOffset:0,hasMore:false});await task;assert.equal(run('historyProducts.size'),0);assert.equal(el('history-down').innerHTML,'');
console.log('Client 50 rises + 50 falls, independent load more, history selection, filter invalidation, top100 preserves brand, and stale requests passed');
