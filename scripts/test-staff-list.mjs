import assert from 'node:assert/strict';
import vm from 'node:vm';
import {clientSource} from './client-source.mjs';
const drawn=[],ctx={font:'',fillStyle:'',measureText:t=>({width:String(t).length*13}),fillText:t=>drawn.push(String(t)),fillRect(){},clearRect(){},beginPath(){},roundRect(){},fill(){},save(){},restore(){},arc(){},stroke(){},moveTo(){},lineTo(){},drawImage(){},createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})};
const els=new Map(),el=id=>{if(!els.has(id))els.set(id,{value:'',innerHTML:'',textContent:'',hidden:false,disabled:false,style:{},classList:{toggle(){}},addEventListener(){},insertAdjacentHTML(){},getContext:()=>ctx,toBlob:cb=>cb(new Blob(['test-png'],{type:'image/png'}))});return els.get(id)};
el('view').value='all';el('result-limit').value='30';el('poster-layout').value='list-30';
const c=vm.createContext({document:{getElementById:el,querySelectorAll:()=>[]},console,Intl,Date,Map,Set,setTimeout,clearTimeout,AbortSignal,Blob,File,URL});
const script=clientSource();vm.runInContext(script.slice(0,script.lastIndexOf('try{\n  const config=')),c);const run=s=>vm.runInContext(s,c);
const stamp=new Date().toISOString();c.fixture=Array.from({length:35},(_,i)=>({code:String(100001+i),name:'Sản phẩm mẫu '+(i+1)+' 8GB/256GB',model:'Model '+i,brand:'Test',sector:'dtdd',group:'Điện thoại',price:8000000+i*10000,original:10000000+i*10000,amount:2000000,percent:20,priceCheckedAt:stamp,stockCheckedAt:stamp}));
run('data=fixture;sectors=[{id:"dtdd",name:"Điện thoại"}];for(const p of fixture)stocks.set(p.code,{stores:[{address:"Đà Nẵng"}],checkedAt:new Date().toISOString()});render()');
assert.equal((el('cards').innerHTML.match(/data-select-product=/g)||[]).length,30);
run('$("select-filtered").onclick()');assert.equal(run('selectedProducts.size'),30);assert(el('selection-feedback').textContent.includes('30 / 30'));
run('selectProduct(fixture[30].code,true)');assert.equal(run('selectedProducts.size'),30);
run('posterProducts=fixture.slice(0,30);posterShop={...DEFAULT_SHOP};posterRevision=selectedRevision;posterExpiresAt=Date.now()+60000;drawPoster()');
assert.equal(el('poster-canvas').width,1600);assert(el('poster-canvas').height>2000);assert(el('poster-canvas').height<7800);assert(el('poster-counter').textContent.includes('30 sản phẩm trên ảnh'));assert(drawn.includes('Sản phẩm mẫu 30 8GB/256GB'));assert(drawn.includes('8.000.000₫'));assert(drawn.includes('10.000.000₫'));assert(run('posterExport.name').includes('danh-sach-30'));assert(!el('share-poster').disabled);
for(const limit of [10,20,30]){drawn.length=0;el('poster-layout').value='list-'+limit;run('posterPage=0;drawPoster()');assert(el('poster-counter').textContent.includes(Math.min(limit,30)+' sản phẩm trên ảnh'));assert.equal(run('posterPerPage()'),limit)}
el('poster-layout').value='list-20';run('posterPage=1;drawPoster()');assert(el('poster-counter').textContent.includes('10 sản phẩm trên ảnh'));assert(drawn.includes('Sản phẩm mẫu 30 8GB/256GB'));
run('posterProducts=fixture.slice(0,14);posterPage=0;drawPoster()');assert(el('poster-counter').textContent.includes('14 sản phẩm trên ảnh'));assert.equal(run('posterProducts.length'),14);
// Full long names are wrapped without ellipsis; missing reference price never becomes zero.
c.longName='Laptop ASUS Vivobook S 14 OLED Intel Core Ultra 7 255H RAM 32GB SSD 1TB màn hình 14 inch 2.8K phiên bản dành cho nhân viên cần đọc đúng model';
drawn.length=0;run('posterProducts=[{...fixture[0],name:longName,original:null,amount:null,percent:null}];drawPoster()');assert(!drawn.some(t=>t.includes('…')));assert(drawn.includes('Chưa có'));assert(drawn.includes('Chưa đối chiếu'));
const wrapped=run('staffLines($("poster-canvas").getContext("2d"),longName,650)');assert.equal([...wrapped].join(' '),c.longName);
el('poster-layout').value='single';run('drawPoster()');assert.equal(el('poster-canvas').width,1080);assert.equal(el('poster-canvas').height,1350);
run('selectedRevision++;renderPosterControls()');assert(el('share-poster').disabled);assert(el('download-poster').disabled);
console.log('10/20/30 display and selection, one-image staff list, pagination, actual 14 rows, full names, prices and stale-export guards passed');

// Enlargement is reversible and must not alter the exported canvas or cached PNG.
let pressed='false',zoom=false;el('poster-zoom').getAttribute=()=>pressed;el('poster-zoom').setAttribute=(name,value)=>{pressed=value};el('poster-preview').classList.toggle=(name,value)=>{zoom=value};
const before=[el('poster-canvas').width,el('poster-canvas').height];
el('poster-zoom').onclick();assert.equal(pressed,'true');assert.equal(zoom,true);assert.equal(el('poster-zoom').textContent,'Thu gọn ảnh');
el('poster-zoom').onclick();assert.equal(pressed,'false');assert.equal(zoom,false);assert.deepEqual([el('poster-canvas').width,el('poster-canvas').height],before);
console.log('Preview zoom toggles without changing export dimensions');
