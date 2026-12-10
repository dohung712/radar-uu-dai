const SHOP_KEY='radar-danang.shop.v1';
function loadShop(){try{const saved=JSON.parse(localStorage.getItem(SHOP_KEY));if(saved?.name&&saved?.address)return shopSettings(saved)}catch{}return {...DEFAULT_SHOP}}
let shop=loadShop(),selectedRevision=0,composerBusy=false,draftRevision=-1,draftExpiresAt=0,validatedProducts=[],draftEdited=false;
const selectedProducts=new Map(),selectionProblems=new Map();
function updateShopView(){
  $('shop-name').value=shop.name;$('shop-address').value=shop.address;$('shop-contact').value=shop.contact;
  $('shop-display-name').textContent=shop.name;$('shop-display-address').textContent=shop.address;
}
function selectedCheckbox(p,compact=false){return '<label class="choose-product'+(compact?' compact':'')+'"><input type="checkbox" data-select-product="'+esc(p.code)+'" aria-label="Chọn '+esc(p.name)+'"'+(selectedProducts.has(p.code)?' checked':'')+'><span>'+(compact?'Chọn':'Chọn sản phẩm')+'</span></label>'}
function selectionChanged(){selectedRevision++;renderSelection();renderContentControls();$('content-feedback').textContent='Lựa chọn đã thay đổi. Bấm Tạo nội dung để cập nhật giá và bản viết.'}
function renderSelection(){
  const ps=[...selectedProducts.values()];$('selection-count').textContent=ps.length+' sản phẩm đã chọn';
  $('selection-help').textContent=ps.length?'Giữ vị trí kết quả khi bạn đang chọn. Giá của sản phẩm được đối chiếu lại khi tạo nội dung.':'Chọn ô bên cạnh sản phẩm, sau đó tạo nội dung cho cửa hàng của bạn.';
  $('open-composer').disabled=!ps.length||composerBusy;$('clear-selection').disabled=!ps.length;
  $('select-filtered').disabled=!confirmed(filtered()).length;
  $('selected-list').innerHTML=ps.length?ps.map(p=>'<li><div><strong>'+esc(p.name)+'</strong><span>'+money(p.price)+' · '+discountText(p)+'</span>'+(selectionProblems.has(p.code)?'<small class="pending">'+esc(selectionProblems.get(p.code))+'</small>':'')+'</div><button class="link-btn" data-remove-selected="'+esc(p.code)+'" aria-label="Bỏ chọn '+esc(p.name)+'">Bỏ chọn</button></li>').join(''):'<li>Chọn sản phẩm từ kết quả lọc để bắt đầu.</li>';
  $('composer-count').textContent=ps.length+' sản phẩm · địa chỉ mặc định của cửa hàng';
}
function renderContentControls(){
  const valid=!!$('content-output').value.trim()&&draftRevision===selectedRevision&&!composerBusy&&Date.now()<draftExpiresAt;
  $('copy-content').disabled=!valid;$('download-content').disabled=!valid;$('generate-content').disabled=!selectedProducts.size||composerBusy;
  $('generate-content').textContent=composerBusy?'Đang kiểm tra giá…':'Tạo nội dung';
  $('content-output').readOnly=composerBusy;
  renderPosterControls();
  if(draftExpiresAt&&Date.now()>=draftExpiresAt&&draftRevision===selectedRevision)$('content-feedback').textContent='Bản viết đã quá 5 phút so với lần kiểm tra dữ liệu. Bấm Tạo nội dung để cập nhật giá trước khi sao chép.';
}
function buildDraft(){
  if(!validatedProducts.length||draftRevision!==selectedRevision)return;
  $('content-output').value=generateContent(validatedProducts,{shop,type:$('content-type').value,layout:$('content-layout').value,includeLinks:$('content-links').checked});
  draftEdited=false;$('content-edit-status').textContent='Có thể sửa trực tiếp nội dung trước khi sao chép.';renderContentControls();
}
async function refreshContentProducts(requested){
  const buckets=new Map(),ready=[],problems=new Map();
  for(const p of requested){const key=JSON.stringify([p.sector,p.catalogGroup||'',p.catalogPath||'',p.detailLookup?p.code:'']);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(p)}
  await pool([...buckets],2,async([key,ps])=>{
    const [sector,catalogGroup,catalogPath,detailCode]=JSON.parse(key);
    const wanted=new Set(ps.map(p=>p.code)),found=new Map();
    try{
      if(detailCode){const j=await get('/api/product?sector='+encodeURIComponent(sector)+'&code='+encodeURIComponent(detailCode));if(j.product)found.set(detailCode,{...j.product,priceCheckedAt:j.checkedAt})}
      else {let page=0;for(;;){const j=await get('/api/catalog?sector='+encodeURIComponent(sector)+'&page='+page+(catalogGroup?'&group='+encodeURIComponent(catalogGroup)+'&path='+encodeURIComponent(catalogPath):''));
        for(const p of j.products)if(wanted.has(p.code))found.set(p.code,{...p,priceCheckedAt:j.checkedAt});
        if(found.size===wanted.size||j.remaining<=0)break;
        if(!j.scanned||++page>100)throw Error('Chưa đọc đủ danh mục để xác minh sản phẩm');
      }}
    }catch(e){for(const p of ps)problems.set(p.code,'Chưa xác minh lại được giá: '+e.message);return}
    await pool(ps,3,async old=>{
      const p=found.get(old.code);if(!p){problems.set(old.code,'Không còn xuất hiện trong danh mục trả về; chưa đưa vào bản viết.');return}
      try{const st=await check(p);if(!hasAvailability(st)){problems.set(p.code,'Chưa xác nhận được hàng tại cửa hàng hoặc giao Điện Máy Xanh dưới 48 giờ tại Đà Nẵng; chưa đưa vào bản viết.');return}
        contentFacts(p);ready.push({...p,stores:st.stores,delivery:st.delivery,retailer:st.retailer||p.retailer,stockCheckedAt:st.checkedAt});
      }catch(e){problems.set(p.code,'Chưa xác minh lại được tồn hàng: '+e.message)}
    });
  });
  const order=new Map(requested.map((p,i)=>[p.code,i]));ready.sort((a,b)=>order.get(a.code)-order.get(b.code));return {ready,problems};
}
async function createContent(){
  if(composerBusy||!selectedProducts.size)return;
  const revision=selectedRevision,requested=[...selectedProducts.values()];composerBusy=true;selectionProblems.clear();
  $('content-feedback').textContent='Đang đối chiếu lại giá và tồn hàng của các sản phẩm đã chọn…';renderSelection();renderContentControls();
  try{
    const {ready,problems}=await refreshContentProducts(requested);
    if(revision!==selectedRevision){$('content-feedback').textContent='Lựa chọn đã đổi trong lúc kiểm tra. Bấm Tạo nội dung để kiểm tra lựa chọn mới.';return}
    for(const [code,message]of problems)selectionProblems.set(code,message);
    if(!ready.length){validatedProducts=[];draftRevision=-1;$('content-feedback').textContent='Chưa có sản phẩm đủ dữ liệu giá và tồn hàng để tạo nội dung. Xem lý do bên cạnh từng sản phẩm.';return}
    for(const p of ready)selectedProducts.set(p.code,p);
    validatedProducts=ready;draftRevision=revision;
    draftExpiresAt=Math.min(...ready.flatMap(p=>[Date.parse(p.priceCheckedAt),Date.parse(p.stockCheckedAt)]))+300000;
    draftExpiresAt=Math.min(draftExpiresAt,...ready.filter(p=>!p.stores.length&&p.delivery?.eligible).map(p=>Date.parse(p.delivery.latestAt)));
    buildDraft();
    $('content-feedback').textContent='Đã tạo nội dung cho '+ready.length+'/'+requested.length+' sản phẩm.'+(problems.size?' '+problems.size+' sản phẩm chưa đủ dữ liệu được loại khỏi bản viết.':'')+' Giá và mức giảm lấy từ lần kiểm tra ghi trong nội dung.';
  }catch(e){draftRevision=-1;$('content-feedback').textContent='Chưa tạo được nội dung: '+e.message}
  finally{composerBusy=false;renderSelection();renderContentControls();render()}
}
function openComposer(){if(!selectedProducts.size)return;$('content-dialog').showModal();renderSelection();createContent()}
function selectProduct(code,checked){
  if(checked){if(selectedProducts.size>=MAX_SELECTED_PRODUCTS&&!selectedProducts.has(code)){render();$('selection-feedback').textContent='Mỗi lần tạo tối đa 30 sản phẩm. Bỏ bớt lựa chọn trước khi thêm.';return}
    const p=historyProducts.get(code)||filtered().find(p=>p.code===code)||displayedProducts.get(code),st=stocks.get(code)||displayedStocks.get(code);
    if(!p||(!historyProducts.has(code)&&!filterProducts([p],scope()).length)||!hasAvailability(st)){render();return}selectedProducts.set(code,{...p});
  }else{selectedProducts.delete(code);selectionProblems.delete(code)}
  $('selection-feedback').textContent='';selectionChanged();render();
}
$('cards').addEventListener('change',e=>{const input=e.target.closest('[data-select-product]');if(input)selectProduct(input.dataset.selectProduct,input.checked)});
$('select-filtered').onclick=()=>{
  const ps=unique([...displayedProducts.values()]).sort((a,b)=>compare(a,b));let added=0;
  for(const p of ps){if(selectedProducts.has(p.code))continue;if(selectedProducts.size>=MAX_SELECTED_PRODUCTS)break;selectedProducts.set(p.code,{...p});added++}
  selectionChanged();render();$('selection-feedback').textContent='Đã thêm '+added+' sản phẩm theo thứ tự xếp hạng hiện tại. Đang chọn '+selectedProducts.size+' / 30 sản phẩm. Bấm 1. Ảnh triển khai nội bộ để tạo bảng giá cho nhân viên.';
};
$('clear-selection').onclick=()=>{selectedProducts.clear();selectionProblems.clear();selectionChanged();render()};
$('selected-list').onclick=e=>{const b=e.target.closest('[data-remove-selected]');if(b){selectedProducts.delete(b.dataset.removeSelected);selectionProblems.delete(b.dataset.removeSelected);selectionChanged();render()}};
$('open-composer').onclick=openComposer;$('generate-content').onclick=createContent;
$('close-content').onclick=()=>$('content-dialog').close();
$('content-dialog').onclick=e=>{if(e.target===$('content-dialog'))$('content-dialog').close()};
for(const id of ['content-type','content-layout','content-links'])$(id).onchange=()=>{buildDraft();$('content-feedback').textContent=draftRevision===selectedRevision?'Đã đổi mẫu nội dung theo dữ liệu vừa kiểm tra.':'Bấm Tạo nội dung để đối chiếu các sản phẩm đã chọn.'};
$('content-output').oninput=()=>{draftEdited=true;$('content-edit-status').textContent='Đã chỉnh sửa nội dung. Sao chép và tải xuống sẽ dùng đúng bản đang hiển thị.';renderContentControls()};
$('shop-form').onsubmit=e=>{
  e.preventDefault();const next=shopSettings({name:$('shop-name').value,address:$('shop-address').value,contact:$('shop-contact').value});
  if(!next.name||!next.address){$('shop-feedback').textContent='Cần nhập tên và địa chỉ cửa hàng.';return}
  shop=next;posterRevision=-1;try{localStorage.setItem(SHOP_KEY,JSON.stringify(shop));$('shop-feedback').textContent='Đã lưu cửa hàng mặc định trên trình duyệt này.'}catch{$('shop-feedback').textContent='Đã áp dụng trong phiên này. Trình duyệt hiện không cho lưu thông tin.'}
  updateShopView();draftRevision=-1;renderContentControls();$('content-feedback').textContent='Thông tin cửa hàng đã thay đổi. Bấm Tạo nội dung để cập nhật bản viết.';
};
$('reset-shop').onclick=()=>{shop={...DEFAULT_SHOP};posterRevision=-1;try{localStorage.removeItem(SHOP_KEY)}catch{}updateShopView();draftRevision=-1;renderContentControls();$('shop-feedback').textContent='Đã dùng lại cửa hàng TOPZONE – THẾ GIỚI DI ĐỘNG, 351 Nguyễn Hữu Thọ.'};
$('copy-content').onclick=async()=>{
  renderContentControls();if($('copy-content').disabled)return;
  try{await navigator.clipboard.writeText($('content-output').value);$('content-feedback').textContent='Đã sao chép bản nội dung đang hiển thị.'}catch{$('content-output').focus();$('content-output').select();$('content-feedback').textContent='Đã chọn nội dung. Nhấn Ctrl+C để sao chép.'}
};
$('download-content').onclick=()=>{
  renderContentControls();if($('download-content').disabled)return;
  const blob=new Blob(['\ufeff'+$('content-output').value],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='noi-dung-topzone-'+new Date().toISOString().slice(0,10)+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
updateShopView();
if(typeof window!=='undefined')setInterval(renderContentControls,30000);
