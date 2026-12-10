function retailerTitle(){return activeRetailer==='dmx'?'Điện Máy Xanh':'Thế Giới Di Động'}
function renderRetailerNavigation(){
  $('nav').innerHTML='<button data-sector="all"'+(sector==='all'?' class="active"':'')+'><span class="ic">▦</span>Tất cả ngành hàng</button>'+sectors.map(s=>'<button data-sector="'+esc(s.id)+'"'+(sector===s.id?' class="active"':'')+'><span class="ic">'+esc(s.icon)+'</span>'+esc(s.name)+'</button>').join('');
  $('sector-filter').innerHTML='<option value="all">Chọn ngành cần quét</option>'+sectors.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('');$('sector-filter').value=sector;
  const home=activeRetailer==='dmx'?'https://www.dienmayxanh.com/':'https://www.thegioididong.com/';
  $('source-description').textContent='Dữ liệu từ '+retailerTitle();$('source-link').href=home;$('source-compare').href=home;$('source-compare').textContent='Xem giá tại '+retailerTitle();
  $('delivery-policy').textContent=activeRetailer==='dmx'?'Có hàng Đà Nẵng: có tại cửa hàng hoặc nguồn xác nhận giao tới 351 Nguyễn Hữu Thọ, phường Hòa Cường trong dưới 48 giờ. Tính theo cuối khung giờ giao; đúng 48 giờ chưa đạt.':'Thế Giới Di Động: giữ tiêu chí có cửa hàng xác nhận còn hàng tại Đà Nẵng.';
  $('source-scope').textContent='Phạm vi: '+sectors.length+' danh mục hàng mới của '+retailerTitle()+'. Nút Quét đọc ngành hàng đã chọn. Giá gốc, giá bán thông thường và tồn hàng tại Đà Nẵng được kiểm tra riêng. Mức giảm theo giá bán hiện tại, trước ưu đãi có điều kiện.';
}
async function changeRetailer(next,{force=false}={}){
  if(!['tgdd','dmx'].includes(next)||next===activeRetailer&&!force)return;
  if(running||scopeWorking||composerBusy||posterLoading||historyBusy||sourceSwitchBusy){$('retailer').value=activeRetailer;$('source-status').textContent='Đợi tác vụ đang chạy kết thúc rồi đổi nguồn giá.';return}
  sourceSwitchBusy=true;activeRetailer=next;$('retailer').disabled=true;$('refresh').disabled=true;$('source-status').textContent='Đang tải danh mục '+retailerTitle()+'…';
  scanGeneration++;scopeRevision++;clearTimeout(scopeTimer);data=[];sectors=[];scanGroups=[];reports={};stocks.clear();stockPending.clear();resolvedFamilies.clear();displayedProducts.clear();displayedStocks.clear();lastCardsScope='';lastCardsHtml='';errors=[];warnings=[];scopeState=null;sector='all';finished=null;scanStarted=null;scanTargetCount=0;
  selectedProducts.clear();selectionProblems.clear();selectedRevision++;validatedProducts=[];draftRevision=-1;$('content-output').value='';posterRevision=-1;posterProducts=[];discardPosterExport();
  posterImages.clear();$('poster-canvas').hidden=true;$('poster-dialog').close?.();$('content-dialog').close?.();$('stores').close?.();
  resetCatalogHistory('Đã đổi nguồn. Chọn ngày để so sánh giá trong cùng nguồn.');
  for(const id of ['group','brand','model']){$(id).innerHTML='<option value="">Tất cả</option>';$(id).value=''}$('search').value='';clearQuickFilters();
  $('cards').innerHTML='<div class="empty">Đang tải danh mục nguồn mới…</div>';
  renderRetailerNavigation();
  try{
    const config=await get('/api/config');sectors=config.sectors;scanGroups=config.scanGroups||[];sector=activeRetailer==='dmx'?(sectors[0]?.id||'all'):'all';renderRetailerNavigation();updateFacets();render();
    $('source-status').textContent='Đã chọn '+retailerTitle()+'. Chọn ngành hàng rồi bấm Quét.';$('status').textContent='Sẵn sàng · '+retailerTitle();$('timestamp').textContent='Chưa quét nguồn này';
  }catch(e){errors=[e.message];$('source-status').textContent='Chưa tải được danh mục: '+e.message+' · Bấm Thử tải lại danh mục.';render()}
  finally{sourceSwitchBusy=false;$('retailer').disabled=false;updateScanTarget();renderContentControls()}
}
$('retailer').onchange=()=>changeRetailer($('retailer').value);
$('retailer-retry').onclick=()=>changeRetailer(activeRetailer,{force:true});
