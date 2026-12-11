/* FILTER_FUNCTIONS */
/* CONTENT_FUNCTIONS */
const $=id=>document.getElementById(id);
const canViewAdminData=document.body?.dataset?.radarRole!=='viewer';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('vi-VN').format(Math.round(n))+'₫';
const pct=n=>new Intl.NumberFormat('vi-VN',{maximumFractionDigits:1}).format(n)+'%';
const time=s=>new Date(s).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',second:'2-digit',day:'2-digit',month:'2-digit'});
const isLocal=typeof location!=='undefined'&&['localhost','127.0.0.1'].includes(location.hostname);
let activeRetailer='tgdd',sourceSwitchBusy=false,activeScanSector='';
let sectors=[],scanGroups=[],sector='all',metric='percent',data=[],reports={},running=false,stocks=new Map(),stockPending=new Map(),finished=null,timer=null,lastRender=0,errors=[],warnings=[],scanStarted=null;
let scopeRevision=0,scopeWorking=false,scopeState=null,scopeTimer=null,scanGeneration=0;
let lastCardsScope='',lastCardsHtml='',scanTargetCount=0;
const displayedProducts=new Map(),displayedStocks=new Map();
const resolvedFamilies=new Map();
const compare=(a,b,m=metric)=>compareProducts(a,b,m);
const MAX_SELECTED_PRODUCTS=30;
function displayLimit(){const n=Number($('result-limit').value);return Number.isInteger(n)&&n>=10&&n<=1000?n:20}
function scope(){return {sector,group:$('group').value,brand:$('brand').value,model:$('model').value,query:$('search').value,discount:$('discount-filter').value||'all',...percentPreset($('quick-percent').value),minAmount:Number($('quick-amount').value)||0,priceBand:$('quick-price').value||'all'}}
function quickFilterLabel(){const f=scope();return [f.minPercent?(f.strictPercent?'Giảm trên ':'Giảm từ ')+f.minPercent+'%':'',f.minAmount?'Tiết kiệm từ '+money(f.minAmount):'',f.priceBand!=='all'?PRICE_BANDS[f.priceBand]?.label:''].filter(Boolean).join(' · ')}
function updateQuickFilters(){for(const b of document.querySelectorAll('[data-quick-kind]')){const value=$('quick-'+b.dataset.quickKind).value||'',active=value===b.dataset.quickValue;b.classList.toggle('on',active);b.setAttribute('aria-pressed',String(active))}$('quick-summary').textContent=quickFilterLabel()||'Chưa lọc nhanh. Các mức giảm được tính từ giá gốc; phân khúc tính theo giá bán.'}
function clearQuickFilters(){$('quick-percent').value='';$('quick-amount').value='';$('quick-price').value='all';updateQuickFilters()}
function renderQuickFilters(){const presets={percent:QUICK_PERCENT_PRESETS,amount:QUICK_AMOUNT_PRESETS,price:Object.entries(PRICE_BANDS).map(([key,p])=>[key,p.label])};for(const [kind,values]of Object.entries(presets))$('quick-'+kind+'-options').innerHTML=values.map(([value,label])=>'<button type="button" class="filter-chip" data-quick-kind="'+kind+'" data-quick-value="'+value+'" aria-pressed="false">'+label+'</button>').join('');clearQuickFilters()}
function filtered(){return filterProducts(data,scope())}
function confirmed(ps=data){return ps.filter(p=>hasAvailability(stocks.get(p.code)))}
function unique(ps){return [...new Map(ps.map(p=>[p.code,p])).values()]}
function needsScopeCheck(){return ['all','group','sector'].includes($('view').value)}
async function get(path){if(activeRetailer!=='tgdd'&&path.startsWith('/api/')&&!/[?&]retailer=/.test(path))path+=(path.includes('?')?'&':'?')+'retailer='+encodeURIComponent(activeRetailer);let last;for(let i=0;i<2;i++){try{let r=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(35000)}),j=await r.json();if(!r.ok||j.error)throw Error(j.error||'Không đọc được nguồn');return j}catch(e){last=e;if(i===0)await new Promise(r=>setTimeout(r,1200))}}throw last}
async function pool(items,limit,fn){let i=0;await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{while(i<items.length){let item=items[i++];await fn(item)}}))}
function setOptions(id,values,label){const old=$(id).value;if(old&&!values.includes(old))values=[...values,old];$(id).innerHTML='<option value="">'+label+'</option>'+values.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('');$(id).value=old}
function updateFacets(){const f=facetOptions(data,scope()),preset=scanGroups.filter(g=>sector==='all'||g.sector===sector).map(g=>g.name);setOptions('group',[...new Set([...preset,...f.groups])].sort((a,b)=>a.localeCompare(b,'vi')),'Tất cả nhóm hàng');setOptions('brand',f.brands,'Tất cả hãng');setOptions('model',f.models,'Tất cả model')}
function reportHtml(){return sectors.map(s=>{let r=reports[s.id]||{};return '<tr><td>'+esc(s.name)+(r.groupLabel?'<br><small>'+esc(r.groupLabel)+'</small>':'')+'</td><td>'+new Intl.NumberFormat('vi-VN').format(r.scanned||0)+' / '+(r.total??'—')+'</td><td>'+(r.discounted??'—')+'</td><td class="'+(r.state==='Hoàn tất'?'ok':'pending')+'">'+esc(r.state||'Chờ quét')+'</td></tr>'}).join('')}
function scheduleRender(force=false){if(!force&&Date.now()-lastRender<700)return;lastRender=Date.now();render()}
function render(){
  invalidateHistory();updateQuickFilters();
  const candidates=unique(filtered()),list=unique(confirmed(filtered())).sort((a,b)=>compare(a,b));
  $('scanned').textContent=new Intl.NumberFormat('vi-VN').format(Object.values(reports).reduce((n,r)=>n+(r.scanned||0),0));
  $('confirmed').textContent=list.length;
  const percents=list.map(p=>p.percent).filter(Number.isFinite),amounts=list.map(p=>p.amount).filter(Number.isFinite);
  $('maxpct').textContent=percents.length?pct(Math.max(...percents)):'—';
  $('maxcash').textContent=amounts.length?money(Math.max(...amounts)):'—';
  $('coverage').innerHTML=reportHtml();
  const view=$('view').value;
  $('heading').textContent=view==='group'?'Dẫn đầu từng nhóm hàng':view==='sector'?'Dẫn đầu từng ngành hàng':'Sản phẩm đã xác nhận theo bộ lọc';
  let groups=new Map();
  if(view==='all'){for(let p of list.slice(0,displayLimit()))groups.set(p.code,[p])}else for(let p of list){let key=view==='sector'?p.sector:p.group;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p)}
  const cardsScope=JSON.stringify([scope(),metric,view,displayLimit(),running,!!scopeState?.pending]);
  const groupEntries=[...groups];
  if(view!=='all')groupEntries.sort((a,b)=>{const sectorOrder=ps=>Math.min(...ps.map(p=>sectors.findIndex(s=>s.id===p.sector)));return sectorOrder(a[1])-sectorOrder(b[1])||a[1][0].group.localeCompare(b[1][0].group,'vi')});
  // Keep card positions stable once selection starts; refresh selected prices again before composing.
  if(!selectedProducts.size||lastCardsScope!==cardsScope){
    displayedProducts.clear();displayedStocks.clear();
    for(const [,ps]of groupEntries)for(const p of ps.slice(0,displayLimit())){displayedProducts.set(p.code,p);const st=stocks.get(p.code);if(st)displayedStocks.set(p.code,st)}
    const nextCardsHtml=(view==='all'?productTable(list.slice(0,displayLimit())):groupEntries.map(([key,ps])=>'<section class="result-group"><h3>'+esc(view==='sector'?sectors.find(s=>s.id===key)?.name:ps[0].group)+'</h3>'+productTable(ps.slice(0,displayLimit()))+'</section>').join(''))||'<div class="empty"><strong>'+(running||scopeState?.pending?'Đang tìm ưu đãi theo bộ lọc…':'Chưa có sản phẩm phù hợp đã xác nhận')+'</strong>'+(running||scopeState?.pending?'Đang đối chiếu các sản phẩm thuộc lựa chọn của bạn với tồn hàng tại Đà Nẵng.':'Thử đổi hãng, model hoặc xóa bộ lọc. Lỗi nguồn và dữ liệu chưa kiểm tra không được xem là hết hàng.')+'</div>';
    if(nextCardsHtml!==lastCardsHtml){$('cards').innerHTML=nextCardsHtml;lastCardsHtml=nextCardsHtml}
    lastCardsScope=cardsScope;
  }
  for(const input of document.querySelectorAll('[data-select-product]'))input.checked=selectedProducts.has(input.dataset.selectProduct);
  const done=Object.values(reports).filter(r=>r.done||r.state==='Lỗi nguồn').length;
  $('progress').style.width=(done/(scanTargetCount||sectors.length||1)*100)+'%';
  $('errors').classList.toggle('hidden',!errors.length);
  $('local-fallback').classList.toggle('hidden',isLocal||data.length>0||errors.length<2);
  $('errors').textContent=errors.length?'Chưa xác minh đầy đủ: '+errors.join(' · ')+'. Kết quả chỉ trong phạm vi đã kiểm tra.':'';
  $('source-notes').classList.toggle('hidden',!warnings.length);
  $('source-notes').textContent=warnings.length?'Lưu ý phạm vi dữ liệu nguồn: '+warnings.join(' · ')+'. Đã đọc hết trang; xếp hạng trong các bản ghi nguồn trả về.':'';
  const ts=list.map(p=>p.priceCheckedAt).filter(Boolean).sort();
  $('freshness').textContent=ts.length?'Giá theo bộ lọc được đọc từ '+time(ts[0])+' đến '+time(ts.at(-1))+'. Bấm trạng thái hàng để xem cửa hàng hoặc lịch giao dự kiến. '+(running?'Đang quét — kết quả tạm thời.':errors.length?'Có phần danh mục nguồn chưa xác minh đủ.':warnings.length?'Đã đọc hết trang; có chênh lệch tổng nguồn.':'Đã kết thúc lần quét danh mục.'):running?'Đang đọc danh mục và đối chiếu cửa hàng.':'Chưa có sản phẩm còn hàng phù hợp đã xác nhận.';
  const f=scope(),selection=[sectors.find(s=>s.id===sector)?.name,f.group,f.brand,f.model,quickFilterLabel()].filter(Boolean);
  const prefix=selection.length?selection.join(' / '):'Tất cả ngành hàng';
  let state=scopeState?.pending?'Đang tra cứu phiên bản và đối chiếu tồn; kết quả tạm thời.':scopeState?.errors?.length?'Có '+scopeState.errors.length+' phần chưa xác minh; xem thông tin bên dưới. '+scopeState.errors.join(' · '):scopeState?'Đã đối chiếu '+(view==='all'?displayLimit()+' ưu đãi dẫn đầu hoặc toàn bộ nếu ít hơn':'top '+displayLimit()+' của từng '+(view==='sector'?'ngành':'nhóm'))+' theo '+SORT_LABELS[metric]+' trong bộ lọc.':'Xếp hạng từ các ứng viên của từng ngành và nhóm hàng.';
  if(running)state+=' Danh mục đang được bổ sung.';
  $('scope-summary').textContent=prefix+' · Tìm và sắp xếp trên toàn bộ '+unique(data).length+' sản phẩm đã tải (có và không giảm giá), không chỉ 20 dòng. '+candidates.length+' phù hợp · '+list.length+' đã xác nhận còn hàng · hiển thị '+Math.min(list.length,displayLimit())+(view==='all'?' dòng đầu. ':' dòng mỗi nhóm. ')+state;
  $('scope-summary').classList.toggle('pending',!!scopeState?.pending);
  $('export').disabled=!!scopeState?.pending||!list.length;
  $('more-results').disabled=running||!!scopeState?.pending||displayLimit()>=1000;updateScanTarget();renderSelection();renderContentControls();
}
function productSecondary(product){
 const title=new Set(searchTokens(product.name));
 const contains=(tokens,words)=>words.every(word=>tokens.has(word));
 const labels=[product.brand,product.group].filter((value,index,values)=>value&&values.indexOf(value)===index&&!contains(title,searchTokens(value)));
 const known=new Set([...title,...searchTokens(product.brand),...searchTokens(product.group)]);
 const detail=[product.model,product.variant].find(value=>value&&!contains(known,searchTokens(value)));
 return [labels.join(' · '),detail,product.warning].filter(Boolean).map(value=>'<small>'+esc(value)+'</small>').join('');
}
function productTable(ps){
 if(!ps.length)return '';
 const heading=(label,key)=>{const active=metric===key||metric.startsWith(key+'-'),ascending=metric.endsWith('-asc'),next=active?(ascending?(key==='percent'||key==='amount'?key:key+'-desc'):key+'-asc'):(key==='name'||key==='price'?key+'-asc':key);return '<th aria-sort="'+(active?(ascending?'ascending':'descending'):'none')+'"><button class="link-btn" data-sort="'+next+'">'+label+(active?(ascending?' ↑':' ↓'):' ↕')+'</button></th>'};
 return '<div class="deal-table-wrap"><table class="deal-table"><thead><tr><th>Chọn</th>'+heading('Sản phẩm','name')+'<th>Giá gốc</th>'+heading('Giá bán','price')+heading('Tiết kiệm','amount')+heading('Giảm %','percent')+'<th>Tồn tại Đà Nẵng</th></tr></thead><tbody>'+ps.map((p,i)=>{const st=stocks.get(p.code);return '<tr><td>'+selectedCheckbox(p,true)+'</td><td class="deal-name"><span class="row-rank">'+(i+1)+'</span><a href="'+esc(p.url)+'" target="_blank" rel="noopener">'+esc(p.name)+'</a>'+productSecondary(p)+'</td><td><span class="'+(p.amount>0?'deal-old':'')+'">'+(p.original===null?'Chưa có giá gốc':money(p.original))+'</span></td><td><strong class="deal-price">'+money(p.price)+'</strong><small>Giá '+time(p.priceCheckedAt)+'</small></td><td><strong class="deal-saving">'+(p.amount>0?money(p.amount):p.original===null?'Chưa có giá gốc':'Không giảm')+'</strong></td><td><span class="discount">'+(p.amount>0?pct(p.percent):p.original===null?'Chưa đối chiếu':'0%')+'</span></td><td><button class="link-btn" data-stock="'+esc(p.code)+'">'+esc(availabilityText(st))+'</button></td></tr>'}).join('')+'</tbody></table></div>';
}
async function check(p){let old=stocks.get(p.code);if(old&&Date.now()-Date.parse(old.checkedAt)<120000)return old;if(stockPending.has(p.code))return stockPending.get(p.code);const generation=scanGeneration,retailer=activeRetailer;let promise=get('/api/stock?code='+encodeURIComponent(p.code)).then(j=>{if(generation===scanGeneration&&retailer===activeRetailer)stocks.set(p.code,j);return j}).finally(()=>{if(stockPending.get(p.code)===promise)stockPending.delete(p.code)});stockPending.set(p.code,promise);return promise}
function requestScopeCheck(delay=180){
  scopeRevision++;clearTimeout(scopeTimer);
  if(!running&&needsScopeCheck()){scopeState={pending:true};scopeTimer=setTimeout(verifyScoped,delay)}else scopeState=null;
  render();
}
async function verifyScoped(){
  if(scopeWorking||sourceSwitchBusy||!needsScopeCheck())return;
  const revision=scopeRevision,generation=scanGeneration,problems=[];
  scopeWorking=true;
  try{
    await resolveQueryVariants(revision,generation,problems);
    const tasks=revision===scopeRevision&&generation===scanGeneration?rankingTasks(filtered(),$('view').value,metric,displayLimit()):[];
    await pool(tasks,2,async task=>{let count=0;for(let p of task.products){if(revision!==scopeRevision||generation!==scanGeneration)return;try{let st=await check(p);if(hasAvailability(st))count++}catch(e){problems.push(p.name+': '+e.message);continue}scheduleRender();if(count>=task.limit)break}})
  }
  finally{scopeWorking=false}
  if(revision!==scopeRevision||generation!==scanGeneration){if(needsScopeCheck())scopeTimer=setTimeout(verifyScoped,0);return}
  scopeState={pending:false,errors:problems,checkedAt:new Date().toISOString()};render();
}
async function resolveQueryVariants(revision,generation,problems){
  const f=scope(),query=familyQuery(f.query);
  if(query.length<3||!/[a-z]/.test(query))return;
  const families=new Map();
  for(const p of filterProducts(data,{...f,model:'',query,discount:'all'})){
    const key=p.sector+':'+(p.familyCode||p.modelId||p.code);if(!families.has(key))families.set(key,p);
  }
  const unresolved=[...families].filter(([key])=>!resolvedFamilies.has(key));
  if(unresolved.length>5)problems.push('Từ khóa còn rộng; đã tra phiên bản của 5 model. Thêm tên model để tra chính xác hơn.');
  await pool(unresolved.slice(0,5),2,async([key,p])=>{
    try{const j=await get('/api/variants?sector='+encodeURIComponent(p.sector)+'&code='+encodeURIComponent(p.code));
      if(generation!==scanGeneration||revision!==scopeRevision)return;
      if(!Array.isArray(j.products))throw Error('Nguồn thiếu phiên bản');
      data=unique([...data,...j.products.map(x=>({...x,familyCode:p.familyCode||p.modelId||p.code}))]);
      if(j.problems?.length||j.truncated)problems.push(p.name+': một số phiên bản chưa đọc được.');else{resolvedFamilies.set(key,true);for(const x of j.products)resolvedFamilies.set(x.sector+':'+x.modelId,true)}
    }catch(e){problems.push('Tra phiên bản '+p.name+': '+e.message)}
  });
  updateFacets();
}
async function leaders(ps,m){let count=0;for(let p of unique(ps).sort((a,b)=>compare(a,b,m))){try{let st=await check(p);if(hasAvailability(st))count++}catch(e){errors.push('Tồn hàng '+p.name+': '+e.message);return false}scheduleRender();if(count>=3)break}return true}
function scanTargets(){
  const selected=sectors.find(s=>s.id===sector);return selected?[{...selected,segments:[{group:'',path:''}]}]:[];
}
function updateScanTarget(){
  const selected=sectors.find(s=>s.id===sector),ready=scanTargets().length>0,name=selected?.name||'';
  $('scan-target').textContent=running
    ? 'Đang quét ngành '+activeScanSector+' tại '+retailerTitle()+'.'
    : ready ? 'Sẽ quét ngành '+name+' tại '+retailerTitle()+'.' : 'Chọn ngành hàng, sau đó bấm Quét.';
  for(const id of ['refresh','scan-selected-sector']){$(id).disabled=running||sourceSwitchBusy||!ready;$(id).textContent=running?'Đang quét: '+activeScanSector:ready?'Quét: '+name:'Chọn ngành để quét'}
  $('group').disabled=running||sourceSwitchBusy;$('sector-filter').disabled=running||sourceSwitchBusy;
}
async function scanSector(s){
  const r=reports[s.id]={scanned:0,total:null,discounted:0,state:'Đọc danh mục',groupLabel:s.segments?.[0]?.group||''};scheduleRender(true);let candidates=[],page=0;
  try{
    r.total=0;r.countMismatch=false;
    for(const segment of s.segments||[{group:'',path:''}]){
      page=0;let segmentScanned=0,segmentTotal=0;
      for(;;){let j=await get('/api/catalog?sector='+s.id+'&page='+page+(segment.group?'&group='+encodeURIComponent(segment.group)+'&path='+encodeURIComponent(segment.path):''));if(j.historyWarning&&!warnings.includes(j.historyWarning))warnings.push(j.historyWarning);r.scanned+=j.scanned;segmentScanned+=j.scanned;segmentTotal=j.total;candidates.push(...j.products.map(p=>({...p,priceCheckedAt:j.checkedAt})));r.discounted=unique(candidates).filter(p=>p.amount>0).length;scheduleRender();if(j.remaining<=0)break;if(!j.scanned)throw Error('Phân trang dừng trước khi đọc hết danh mục');if(++page>100)throw Error('Chưa đọc đủ dữ liệu trong giới hạn phân trang')}
      r.total+=segmentTotal;if(segmentScanned!==segmentTotal)r.countMismatch=true;
    }
    if(r.countMismatch)warnings.push(s.name+': nguồn công bố '+r.total+' nhưng trả '+r.scanned+' sản phẩm khi đã hết trang');
    data.push(...unique(candidates));r.state=r.countMismatch?'Đã hết trang · lệch tổng':'Đã đọc danh mục';r.done=true;updateFacets();
  }catch(e){r.state='Lỗi nguồn';errors.push(s.name+': '+e.message)}scheduleRender(true);
}
async function scan(){
  if(running||sourceSwitchBusy)return;
  const targets=scanTargets();
  if(!targets.length){
    $('status').textContent='Chọn một ngành hàng cần quét trước khi bắt đầu.';
    updateScanTarget();
    $('sector-filter').scrollIntoView?.({block:'center',behavior:'smooth'});
    $('sector-filter').focus?.();
    return;
  }
  activeScanSector=targets[0].name;scanTargetCount=targets.length;clearTimeout(timer);scanGeneration++;
  resetCatalogHistory('Quét giá mới đang chạy. So sánh lại sau khi quét xong.');
  running=true;scanStarted=new Date().toISOString();finished=null;data=[];errors=[];warnings=[];reports={};stocks.clear();resolvedFamilies.clear();scopeRevision++;clearTimeout(scopeTimer);scopeState=null;
  $('refresh').disabled=true;$('refresh').textContent='Đang quét…';$('status').textContent='Đang đọc danh mục và đối chiếu cửa hàng tại Đà Nẵng';$('timestamp').textContent='Bắt đầu '+time(scanStarted);render();
  await pool(targets,2,scanSector);running=false;finished=new Date().toISOString();$('refresh').disabled=false;$('refresh').textContent='Quét ngay';$('status').textContent=errors.length?'Đã kết thúc quét · có phần chưa xác minh':warnings.length?'Đã quét xong · có lưu ý số lượng nguồn':'Đã quét xong · ưu đãi còn hàng tại Đà Nẵng';$('timestamp').textContent='Hoàn tất '+time(finished);updateFacets();requestScopeCheck();
}

function chooseSector(value){if(running){$('sector-filter').value=sector;return}sector=value;$('sector-filter').value=value;document.querySelectorAll('[data-sector]').forEach(b=>b.classList.toggle('active',b.dataset.sector===value));for(let id of ['group','brand','model'])$(id).value='';updateFacets();requestScopeCheck()}
$('nav').addEventListener('click',e=>{const b=e.target.closest('[data-sector]');if(b)chooseSector(b.dataset.sector)});
$('sector-filter').onchange=()=>chooseSector($('sector-filter').value);
$('group').onchange=()=>{for(let id of ['brand','model'])$(id).value='';updateFacets();requestScopeCheck()};
$('brand').onchange=()=>{$('model').value='';updateFacets();requestScopeCheck()};
$('model').onchange=()=>requestScopeCheck();
$('discount-filter').onchange=()=>requestScopeCheck();
$('search').oninput=()=>{$('model').value='';requestScopeCheck(600)};
$('view').onchange=()=>requestScopeCheck();
$('result-limit').onchange=()=>requestScopeCheck();
$('quick-filters').addEventListener('click',e=>{const b=e.target.closest('[data-quick-kind]');if(!b)return;$('quick-'+b.dataset.quickKind).value=b.dataset.quickValue;updateQuickFilters();requestScopeCheck()});
$('clear-quick').onclick=()=>{clearQuickFilters();requestScopeCheck()};
$('clear-filters').onclick=()=>{clearQuickFilters();$('search').value='';$('discount-filter').value='all';chooseSector('all')};
function chooseSort(value){if(!SORT_LABELS[value])return;metric=value;$('sort-order').value=value;document.querySelectorAll('[data-metric]').forEach(x=>x.classList.toggle('on',x.dataset.metric===value));requestScopeCheck()}
$('sort-order').onchange=()=>chooseSort($('sort-order').value);
document.querySelectorAll('[data-metric]').forEach(b=>b.onclick=()=>chooseSort(b.dataset.metric));
$('refresh').onclick=scan;$('scan-selected-sector').onclick=scan;
$('pick-scan-sector').onclick=()=>{$('sector-filter').scrollIntoView?.({block:'center',behavior:'smooth'});$('sector-filter').focus?.()};
$('cards').onclick=e=>{
  const sort=e.target.closest('[data-sort]');if(sort){chooseSort(sort.dataset.sort);return}
  const b=e.target.closest('[data-stock]');if(!b)return;const code=b.dataset.stock,p=data.find(p=>p.code===code)||displayedProducts.get(code),st=stocks.get(code)||displayedStocks.get(code);
  if(!p||!hasAvailability(st)){$('selection-feedback').textContent='Thông tin sản phẩm đang cập nhật. Vui lòng thử lại sau khi quét xong.';return}
  $('store-title').textContent=p.name;const deliveryHtml=st.delivery?.latestAt?'<section class="delivery-detail"><h3>Giao hàng Điện Máy Xanh</h3><p><strong>'+esc(availabilityText(st))+'</strong></p><p>Điểm nhận: '+esc(st.delivery.address)+'.</p><p>Khung giao dự kiến: '+esc(st.delivery.window)+' · trước '+esc(contentTime(st.delivery.latestAt))+'.</p><p>Kiểm tra lúc '+esc(contentTime(st.checkedAt))+'. Tiêu chí: cuối khung giao dưới 48 giờ từ lúc kiểm tra; thời gian/phí có thể thay đổi khi xác nhận đơn.</p></section>':'';$('store-body').innerHTML=deliveryHtml+'<p><small>'+esc(p.brand)+' · '+esc(p.model)+'<br>Tồn hàng kiểm tra '+time(st.checkedAt)+' · Mã '+esc(p.code)+'</small></p><ul>'+st.stores.map(s=>'<li><b>'+esc(s.name)+'</b><br>'+esc(s.address)+(s.oldAddress?'<br><small>Địa chỉ cũ: '+esc(s.oldAddress)+'</small>':'')+(s.map?.startsWith('https://maps.google.com/')?'<br><a href="'+esc(s.map)+'" target="_blank" rel="noopener">Xem bản đồ</a>':'')+'</li>').join('')+'</ul><p><small>Xác nhận lại tồn hàng và giá tại trang sản phẩm trước khi đặt mua.</small></p>';$('stores').showModal();
};
$('close-dialog').onclick=()=>$('stores').close();$('stores').onclick=e=>{if(e.target===$('stores'))$('stores').close()};
$('export').onclick=()=>{
  if(scopeState?.pending)return;
  const ps=unique(confirmed(filtered())).sort((a,b)=>compare(a,b)),f=scope();
  const status=(running?'Danh mục đang quét':errors.length?'Danh mục có phần chưa đầy đủ':warnings.length?'Đã hết trang; chênh lệch tổng nguồn: '+warnings.join(' | '):'Danh mục đã quét')+'; '+(scopeState?.errors?.length?'Bộ lọc còn lỗi xác minh tồn':scopeState?'Đã đối chiếu ứng viên theo bộ lọc':'Đã đối chiếu ứng viên ngành/nhóm');
  const rows=[['Nguồn giá','Ngành hàng','Nhóm hàng','Hãng','Model','Mã sản phẩm','Sản phẩm','Phiên bản','Giá gốc','Giá bán','Tiền giảm','Phần trăm giảm','Giờ đọc giá','Giờ xác minh tồn','Cửa hàng còn hàng Đà Nẵng','Địa chỉ','Link','Xếp theo','Trạng thái đối chiếu','Bộ lọc nhóm','Bộ lọc hãng','Bộ lọc model','Từ khóa','Bộ lọc giảm giá','Trạng thái giá','Giảm tối thiểu %','Tiền giảm tối thiểu','Phân khúc giá bán','Trạng thái có hàng','Giao dự kiến đến','Khung giao','Điểm nhận đối chiếu','Giờ kiểm tra giao hàng','Phí giao nguồn','Điều kiện % giảm'],...ps.map(p=>{const st=stocks.get(p.code);return [p.retailerName||retailerTitle(),sectors.find(s=>s.id===p.sector)?.name,p.group,p.brand,p.model,p.code,p.name,p.variant,p.original,p.price,p.amount,p.percent==null?'':p.percent.toFixed(2),p.priceCheckedAt,st.checkedAt,st.stores.map(s=>s.name).join(' | '),st.stores.map(s=>s.address).join(' | '),p.url,SORT_LABELS[metric],status,f.group,f.brand,f.model,f.query,f.discount,discountText(p),f.minPercent,f.minAmount,PRICE_BANDS[f.priceBand]?.label,availabilityText(st),st.delivery?.latestAt,st.delivery?.window,st.delivery?.address,st.delivery?.checkedAt,st.delivery?.fee,f.minPercent?(f.strictPercent?'>':'>=')+f.minPercent+'%':'Tất cả']})];
  const cell=x=>'"'+String(x??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';
  const blob=new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=activeRetailer+'-uu-dai-da-nang-theo-bo-loc-'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
/* COMPOSER_SCRIPT */
if(!canViewAdminData){
  for(const node of document.querySelectorAll('[data-radar-admin-only]'))node.remove();
  const productsPane=$('new-products-pane');
  productsPane.removeAttribute('role');
  productsPane.removeAttribute('aria-labelledby');
}
if(isLocal)for(const link of document.querySelectorAll('a[href="/download/radar-windows.zip"]'))link.hidden=true;
try{
  const config=await get('/api/config');sectors=config.sectors;scanGroups=config.scanGroups||[];
  renderRetailerNavigation();
  updateFacets();render();$('status').textContent='Sẵn sàng · chọn ngành hàng rồi bấm Quét';$('cards').innerHTML='<div class="empty"><strong>Quét khi bạn cần</strong>Chọn ngành hàng, rồi bấm nút Quét tương ứng. Chỉ đối chiếu tồn hàng cho các ưu đãi dẫn đầu theo bộ lọc đang dùng.</div>';lastCardsHtml=$('cards').innerHTML;
}catch(e){$('status').textContent='Không kết nối được máy chủ';errors=[e.message];render()}
