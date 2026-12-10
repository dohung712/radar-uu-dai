let historyRun=0,historyBusy=false,historyKey='',historyCoverage=null;
const historyProducts=new Map();
let historyState={up:{rows:[],offset:0,more:true,errors:0},down:{rows:[],offset:0,more:true,errors:0}};
function historyScopeKey(){return JSON.stringify([activeRetailer,sector,$('group').value,$('brand').value,$('history-date').value,$('history-sort').value])}
function invalidateHistory(){if(historyKey&&historyKey!==historyScopeKey()){historyRun++;historyKey='';historyBusy=false;historyProducts.clear();for(const d of ['up','down']){$('history-'+d).innerHTML='';$('history-more-'+d).disabled=true}$('history-status').textContent='Bộ lọc đã đổi. Bấm So sánh giá để cập nhật danh sách.';$('history-load').disabled=false}}
function resetCatalogHistory(status){
  if(!canViewAdminData)return;
  historyRun++;
  historyKey='';
  historyBusy=false;
  historyCoverage=null;
  historyProducts.clear();
  for(const direction of ['up','down']){
    $('history-'+direction).innerHTML='';
    $('history-more-'+direction).disabled=true;
    $('history-count-'+direction).textContent='';
  }
  $('history-load').disabled=false;
  $('history-status').textContent=status;
}
function renderHistoryDirection(direction){
  const state=historyState[direction];
  $('history-'+direction).innerHTML=state.rows.length?state.rows.map((p,i)=>'<article class="history-row"><div class="history-name"><span class="row-rank">'+(i+1)+'</span>'+selectedCheckbox(p,true)+' <a href="'+esc(p.url)+'" target="_blank" rel="noopener">'+esc(p.name)+'</a><small>'+esc(p.brand)+' · '+esc(p.group)+'</small></div><div><small>Giá ngày '+esc($('history-date').value)+'</small><b>'+money(p.previousPrice)+'</b><small>'+time(p.previousCheckedAt)+'</small></div><div><small>Giá hôm nay</small><b>'+money(p.price)+'</b><small>'+time(p.priceCheckedAt)+'</small></div><div class="'+(direction==='up'?'history-rise':'history-fall')+'"><small>Biến động giá bán</small><b>'+(p.delta>0?'+':'−')+money(Math.abs(p.delta))+'</b><span>'+(p.delta>0?'+':'−')+pct(Math.abs(p.deltaPercent))+'</span><small>'+esc(availabilityText(stocks.get(p.code)))+'</small></div></article>').join(''):'<p class="note">Chưa có sản phẩm '+(direction==='up'?'tăng':'giảm')+' giá đã đối chiếu được.</p>';
  $('history-count-'+direction).textContent=state.rows.length+' sản phẩm';
  const b=$('history-more-'+direction);b.disabled=historyBusy||!state.more;b.textContent=state.more?'Xem / dò thêm 50 sản phẩm':'Đã dò hết phạm vi đã lưu';
}
async function findHistory(direction,run){
  const state=historyState[direction],target=state.rows.length+50;let checked=0;
  while(state.rows.length<target&&state.more&&checked<200&&run===historyRun){
    const params=new URLSearchParams({retailer:activeRetailer,date:$('history-date').value,direction,sort:$('history-sort').value||'amount',sector,group:$('group').value,brand:$('brand').value,offset:String(state.offset),limit:String(Math.min(50,target-state.rows.length))});
    const j=await get('/api/price-history?'+params);if(run!==historyRun)return;
    historyCoverage=j.coverage;state.offset=j.nextOffset;state.more=j.hasMore;
    await pool(j.rows,2,async p=>{try{const st=await check(p);if(run!==historyRun)return;if(hasAvailability(st)){historyProducts.set(p.code,p);state.rows.push(p)}}catch{state.errors++}});
    if(run!==historyRun)return;checked+=j.rows.length;
    // Stock requests complete out of order; restore the server's price ranking.
    const field=$('history-sort').value==='percent'?'deltaPercent':'delta';state.rows.sort((a,b)=>Math.abs(b[field])-Math.abs(a[field])||Math.abs(b.delta)-Math.abs(a.delta)||a.code.localeCompare(b.code));
    renderHistoryDirection(direction);if(!j.rows.length)break;
  }
}
async function loadHistory(direction=null){
  if(!canViewAdminData||historyBusy)return;
  if(running){$('history-status').textContent='Đợi quét giá kết thúc rồi bấm So sánh giá để có danh sách ổn định.';return}
  invalidateHistory();if(direction&&!historyKey)return;
  if(!direction){historyRun++;historyProducts.clear();historyCoverage=null;historyState={up:{rows:[],offset:0,more:true,errors:0},down:{rows:[],offset:0,more:true,errors:0}};historyKey=historyScopeKey()}
  const run=historyRun;historyBusy=true;$('history-load').disabled=true;for(const d of ['up','down'])renderHistoryDirection(d);
  $('history-status').textContent='Đang xếp hạng biến động và kiểm tra tồn tại Đà Nẵng…';
  try{
    await Promise.all((direction?[direction]:['up','down']).map(d=>findHistory(d,run)));if(run!==historyRun)return;
    const c=historyCoverage,failures=historyState.up.errors+historyState.down.errors;
    $('history-status').textContent=!c?.baseline?'Chưa lưu giá của ngày đối chiếu. Lịch sử bắt đầu từ các lần quét sau khi bật chức năng này; không tự suy đoán giá cũ.':!c.today?'Hôm nay chưa có giá đã lưu trong bộ lọc này. Bấm Quét nhóm/ngành rồi so sánh lại.':'Có '+c.matched+' / '+c.today+' sản phẩm hôm nay có giá cùng mã để đối chiếu ngày đã chọn. '+(c.today-c.matched)+' sản phẩm thiếu giá ngày cũ. Mỗi lần dò tối đa 200 ứng viên/chiều; bấm dò thêm nếu còn. '+(failures?failures+' lượt kiểm tra tồn chưa thành công; so sánh lại để thử lại.':'')+' Kết quả trong phạm vi các lần quét, không khẳng định toàn bộ thị trường.';
  }catch(e){if(run===historyRun)$('history-status').textContent='Chưa so sánh được: '+e.message}
  finally{if(run===historyRun){historyBusy=false;$('history-load').disabled=false;for(const d of ['up','down'])renderHistoryDirection(d)}}
}
if(canViewAdminData){
  $('history-load').onclick=()=>loadHistory();
  for(const d of ['up','down']){$('history-more-'+d).onclick=()=>loadHistory(d);$('history-'+d).addEventListener('change',e=>{const input=e.target.closest('[data-select-product]');if(input)selectProduct(input.dataset.selectProduct,input.checked)})}
  for(const id of ['history-date','history-sort'])$(id).onchange=invalidateHistory;
  const historyYesterday=new Date(Date.now()+7*3600000-86400000).toISOString().slice(0,10);
  $('history-date').value=historyYesterday;
  $('history-date').max=historyYesterday;
}
function showTopDiscounts(limit){$('view').value='all';$('discount-filter').value='discounted';$('result-limit').value=String(limit);chooseSort(metric.startsWith('amount')?'amount':'percent')}
$('top-discounts-50').onclick=()=>showTopDiscounts(50);$('top-discounts-100').onclick=()=>showTopDiscounts(100);
$('more-results').onclick=()=>{const next=Math.min(1000,displayLimit()+50);if(![...$('result-limit').options].some(o=>o.value===String(next)))$('result-limit').insertAdjacentHTML('beforeend','<option value="'+next+'">'+next+' sản phẩm</option>');$('result-limit').value=String(next);requestScopeCheck()};
