let posterPage=0,posterRevision=-1,posterExpiresAt=0,posterProducts=[],posterShop=null,posterLoading=false;
const posterImages=new Map(),posterImageCache=new Map();
let posterExport=null,posterExportJob=0,posterSharing=false;
function posterExportKey(){return JSON.stringify([posterRevision,posterPage,$('poster-layout').value,posterExpiresAt])}
function posterExportCurrent(){return !!posterExport&&posterValid()&&posterExport.key===posterExportKey()}
function discardPosterExport(){
  posterExportJob++;if(posterExport?.url)URL.revokeObjectURL(posterExport.url);posterExport=null;
  $('poster-save-panel').hidden=true;$('poster-save-image').removeAttribute?.('src');
}
function canSharePosterFile(){try{return posterExportCurrent()&&!!posterExport.file&&typeof navigator!=='undefined'&&typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files:[posterExport.file]})}catch{return false}}
function preparePosterExport(){
  discardPosterExport();const key=posterExportKey(),job=posterExportJob,canvas=$('poster-canvas');
  $('poster-share-feedback').textContent='Đang chuẩn bị ảnh PNG để lưu và chia sẻ…';renderPosterControls();
  if(typeof canvas.toBlob!=='function'){$('poster-share-feedback').textContent='Trình duyệt chưa xuất được PNG. Hãy thử mở bằng Safari hoặc Chrome mới hơn.';return}
  try{canvas.toBlob(blob=>{
    if(job!==posterExportJob||key!==posterExportKey()||!posterValid())return;
    if(!blob){$('poster-share-feedback').textContent='Chưa xuất được ảnh PNG. Bấm cập nhật ảnh để thử lại.';renderPosterControls();return}
    try{const layout=$('poster-layout').value||'collection',count=Math.min(posterPerPage(),posterProducts.length-posterPage*posterPerPage()),prefix=layout.startsWith('list-')?'topzone-danh-sach-'+count:'topzone-signature-'+layout;
      const name=prefix+'-'+new Date().toISOString().slice(0,10)+'-'+(posterPage+1)+'.png';
      const file=typeof File==='function'?new File([blob],name,{type:'image/png'}):null;
      posterExport={key,blob,file,name,width:canvas.width,height:canvas.height,url:URL.createObjectURL(blob)};
      $('poster-share-feedback').textContent=canSharePosterFile()?'Ảnh sẵn sàng. Bấm Chia sẻ để chọn Zalo, Facebook hoặc Lưu hình ảnh trong bảng chia sẻ của máy.':'Ảnh sẵn sàng. Bấm Lưu ảnh để mở ảnh và nhấn giữ để lưu; trình duyệt này chưa hỗ trợ chia sẻ tệp trực tiếp.';
    }catch{$('poster-share-feedback').textContent='Chưa chuẩn bị được tệp ảnh. Bấm cập nhật ảnh để thử lại.'}
    renderPosterControls();
  },'image/png')}catch{$('poster-share-feedback').textContent='Không xuất được ảnh. Bấm cập nhật ảnh để thử lại.';renderPosterControls()}
}
function showPosterSave(message){
  if(!posterExportCurrent())return;
  $('poster-save-image').src=posterExport.url;$('poster-save-image').width=posterExport.width;$('poster-save-image').height=posterExport.height;$('poster-save-panel').hidden=false;$('poster-canvas').hidden=true;
  $('poster-share-feedback').textContent=message||'Nhấn giữ ảnh bên dưới rồi chọn Lưu vào Ảnh / Tải hình ảnh. Trên iPhone cũng có thể bấm Chia sẻ và chọn Lưu hình ảnh.';
  $('poster-save-panel').scrollIntoView?.({block:'nearest',behavior:'smooth'});
}
async function sharePoster(){
  if(!posterExportCurrent()||posterSharing)return;
  if(!canSharePosterFile()){showPosterSave('Trình duyệt này chưa chia sẻ tệp ảnh trực tiếp. Nhấn giữ ảnh bên dưới để lưu, rồi đính kèm trong Zalo/Facebook. Nếu mở link trong ứng dụng, hãy thử mở bằng Safari hoặc Chrome.');return}
  const outgoing=posterExport;posterSharing=true;renderPosterControls();
  try{
    // The PNG/File is prepared before the click, so the share call retains user activation on iPhone.
    await navigator.share({files:[outgoing.file],title:'Ảnh truyền thông cửa hàng'});
    if(posterExport===outgoing&&posterExportCurrent())$('poster-share-feedback').textContent='Đã chuyển ảnh cho bảng chia sẻ của máy. Hoàn tất gửi hoặc đăng trong ứng dụng Anh/chị chọn.';
  }catch(e){
    if(posterExport===outgoing&&posterExportCurrent()){if(e?.name==='AbortError')$('poster-share-feedback').textContent='Đã hủy chia sẻ. Ảnh vẫn sẵn sàng để lưu hoặc chia sẻ lại.';
    else showPosterSave('Máy chưa mở được bảng chia sẻ ảnh. Nhấn giữ ảnh bên dưới để lưu, rồi đính kèm vào Zalo/Facebook. Có thể thử lại bằng Safari hoặc Chrome.')}
  }finally{posterSharing=false;renderPosterControls()}
}
function posterValid(){return posterProducts.length&&posterRevision===selectedRevision&&Date.now()<posterExpiresAt&&!composerBusy&&!posterLoading}
function renderPosterControls(){
  if(posterExport&&!posterExportCurrent())discardPosterExport();
  $('open-poster').disabled=!selectedProducts.size||composerBusy||posterLoading;
  $('open-list-poster').disabled=!selectedProducts.size||composerBusy||posterLoading;
  for(const id of ['download-poster','save-poster','share-poster'])$(id).disabled=!posterExportCurrent()||posterSharing;
  $('poster-prev').disabled=!posterValid()||posterPage===0;
  $('poster-next').disabled=!posterValid()||posterPage>=Math.ceil(posterProducts.length/posterPerPage())-1;
  $('refresh-poster').disabled=!selectedProducts.size||composerBusy||posterLoading;
  if(posterProducts.length&&!posterValid()&&!posterLoading){$('poster-canvas').hidden=true;$('poster-feedback').textContent='Lựa chọn, cửa hàng hoặc dữ liệu giá đã thay đổi hay quá 5 phút. Bấm cập nhật giá để tạo lại ảnh.'}
}
function posterText(ctx,text,x,y,maxWidth,font,lineHeight,maxLines){
  ctx.font=font;const words=cleanText(text).split(' '),lines=[];let line='';
  for(const word of words){const next=line?line+' '+word:word;if(ctx.measureText(next).width>maxWidth&&line){lines.push(line);line=word}else line=next}if(line)lines.push(line);
  if(lines.length>maxLines){lines.length=maxLines;while(ctx.measureText(lines[maxLines-1]+'…').width>maxWidth&&lines[maxLines-1].length)lines[maxLines-1]=lines[maxLines-1].slice(0,-1);lines[maxLines-1]+='…'}
  for(let i=0;i<lines.length;i++)ctx.fillText(lines[i],x,y+i*lineHeight);return lines.length;
}

function posterPerPage(){const layout=$('poster-layout').value;if(/^list-(10|20|30)$/.test(layout))return Number(layout.slice(5));return layout==='single'?1:4}
function staffLines(c,value,width){
  const lines=[];let line='';
  for(const word of cleanText(value).split(' ')){
    if(c.measureText(word).width>width){if(line){lines.push(line);line=''}for(const char of word){if(line&&c.measureText(line+char).width>width){lines.push(line);line=''}line+=char}continue}
    const next=line?line+' '+word:word;if(line&&c.measureText(next).width>width){lines.push(line);line=word}else line=next;
  }
  if(line)lines.push(line);return lines.length?lines:[''];
}
function drawStaffList(canvas,batch,pages){
  canvas.width=1600;let c=canvas.getContext('2d');c.font='700 25px Arial, sans-serif';
  const rows=batch.map(p=>{const lines=staffLines(c,p.name+(p.delivery?.eligible&&!p.stores?.length?' · Giao Đà Nẵng <48h':''),650);return {p,lines,height:Math.max(94,lines.length*32+28)}});
  c.font='600 24px Arial, sans-serif';const address=staffLines(c,posterShop.address,1504);
  const tableTop=232,headerHeight=62,footerHeight=150+address.length*30,height=tableTop+headerHeight+rows.reduce((n,r)=>n+r.height,0)+footerHeight;
  if(height>7800)throw Error('Tên sản phẩm quá dài cho một ảnh. Hãy chọn bố cục danh sách 10 sản phẩm/ảnh.');
  canvas.height=height;c=canvas.getContext('2d');c.fillStyle='#f1f5fa';c.fillRect(0,0,1600,height);
  c.fillStyle='#11243a';c.fillRect(0,0,1600,tableTop);c.fillStyle='#ffd34e';c.font='700 24px Arial, sans-serif';c.fillText('RADAR ƯU ĐÃI · DANH SÁCH CHO NHÂN VIÊN',48,52);
  posterFitText(c,posterShop.name,48,104,1504,34,'#ffffff');c.fillStyle='#d7e4f2';c.font='24px Arial, sans-serif';
  c.fillText(batch.length+' sản phẩm · '+(batch.some(p=>p.delivery?.eligible&&!p.stores?.length)?'Có tại cửa hàng / giao ĐMX <48h tại Đà Nẵng':'Đã xác nhận còn hàng tại Đà Nẵng')+' · Ảnh '+(posterPage+1)+'/'+pages,48,154);
  c.font='21px Arial, sans-serif';c.fillText('Nguồn giá: '+(batch[0]?.retailerName||'Thế Giới Di Động')+' · Liên hệ cửa hàng xác nhận giá áp dụng.',48,197);
  c.fillStyle='#dbe6f2';c.fillRect(40,tableTop,1520,headerHeight);c.font='700 23px Arial, sans-serif';c.fillStyle='#243e5b';
  for(const [label,x]of [['STT',52],['Tên sản phẩm',122],['Giá gốc',822],['Giá bán',1060],['Tiền giảm / %',1300]])c.fillText(label,x,tableTop+40);
  let y=tableTop+headerHeight;
  rows.forEach(({p,lines,height:rowHeight},i)=>{
    c.fillStyle=i%2?'#eef4fa':'#ffffff';c.fillRect(40,y,1520,rowHeight);c.fillStyle='#8494a8';c.fillRect(40,y+rowHeight-1,1520,1);
    c.font='23px Arial, sans-serif';c.fillStyle='#52677f';c.fillText(String(posterPage*posterPerPage()+i+1),54,y+39);
    c.font='700 25px Arial, sans-serif';c.fillStyle='#172b43';lines.forEach((line,n)=>c.fillText(line,122,y+38+n*32));
    posterFitText(c,p.original==null?'Chưa có':money(p.original),822,y+40,218,25,'#6e7f93');
    if(p.amount>0){c.font='700 25px Arial, sans-serif';c.fillStyle='#7d8ca0';c.fillRect(822,y+32,Math.min(218,c.measureText(money(p.original)).width),1)}
    posterFitText(c,money(p.price),1060,y+40,218,28,'#a73720');
    posterFitText(c,p.amount>0?money(p.amount):p.original==null?'Chưa đối chiếu':'Không giảm',1300,y+40,234,25,'#087555');
    c.font='22px Arial, sans-serif';c.fillStyle='#536a80';c.fillText(p.percent==null?'—':pct(p.percent),1300,y+72);y+=rowHeight;
  });
  const footerY=y;c.fillStyle='#11243a';c.fillRect(0,footerY,1600,height-footerY);c.font='700 23px Arial, sans-serif';c.fillStyle='#f4d57b';c.fillText('CỬA HÀNG · THÔNG TIN TRIỂN KHAI',48,footerY+43);
  c.font='600 24px Arial, sans-serif';c.fillStyle='#ffffff';address.forEach((line,i)=>c.fillText(line,48,footerY+82+i*30));
  const oldest=batch.map(p=>p.priceCheckedAt).sort()[0];c.font='21px Arial, sans-serif';c.fillStyle='#b8c8d9';c.fillText('Giá ghi nhận '+contentTime(oldest)+'. Giá và tồn có thể thay đổi; xác nhận lại trước khi tư vấn/chốt đơn.',48,height-32);
}
function posterRound(c,x,y,w,h,r,color){c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
function posterFitText(c,text,x,y,width,size,color){c.fillStyle=color;while(size>16){c.font='700 '+size+'px Arial, sans-serif';if(c.measureText(text).width<=width)break;size--}c.fillText(text,x,y)}
function posterGradient(c,x0,y0,x1,y1,stops){const g=c.createLinearGradient(x0,y0,x1,y1);for(const [at,color]of stops)g.addColorStop(at,color);return g}
function posterTitle(c,text,x,y,width,size,lines,color){
  for(;size>19;size--){c.font='700 '+size+'px Arial, sans-serif';let count=1,line='';for(const w of cleanText(text).split(' ')){if(c.measureText(line+' '+w).width>width&&line){count++;line=w}else line+=(line?' ':'')+w}if(count<=lines)break}
  c.fillStyle=color;return posterText(c,text,x,y,width,'700 '+size+'px Arial, sans-serif',Math.round(size*1.16),lines);
}
function posterPhoto(c,p,x,y,w,h){
  const img=posterImages.get(p.code);if(img){const r=Math.min(w/img.naturalWidth,h/img.naturalHeight);c.drawImage(img,x+(w-img.naturalWidth*r)/2,y+(h-img.naturalHeight*r)/2,img.naturalWidth*r,img.naturalHeight*r)}
  else{c.fillStyle='#86909c';c.font='22px Arial, sans-serif';c.fillText('Ảnh chưa tải được',x+Math.max(0,(w-190)/2),y+h/2)}
}
function posterBadge(c,p,x,y,w=148,h=50){
  const gold=posterGradient(c,x,y,x+w,y+h,[[0,'#ffe8b0'],[.5,'#edc568'],[1,'#d7a849']]);
  c.save();c.shadowColor='#00000030';c.shadowBlur=12;c.shadowOffsetY=5;posterRound(c,x,y,w,h,h/2,gold);c.restore();
  posterFitText(c,p.amount>0?'−'+pct(p.percent):'GIÁ BÁN',x+18,y+h*.7,w-36,h*.6,'#17212d');
}
function posterOldPrice(c,p,x,y,size,color){if(!(p.amount>0))return;const label='Giá gốc '+money(p.original);c.fillStyle=color;c.font=size+'px Arial, sans-serif';c.fillText(label,x,y);c.fillRect(x,y-size*.3,c.measureText(label).width,1)}
function posterBackdrop(c){
  c.fillStyle=posterGradient(c,0,0,1080,1350,[[0,'#080f1b'],[.45,'#142b43'],[1,'#080e19']]);c.fillRect(0,0,1080,1350);
  const glow=c.createRadialGradient(940,130,5,940,130,630);glow.addColorStop(0,'#d7b36b20');glow.addColorStop(1,'#d7b36b00');c.fillStyle=glow;c.fillRect(0,0,1080,900);
  c.strokeStyle='#e7ce9330';c.lineWidth=1;for(const r of [270,320,370]){c.beginPath();c.arc(1110,70,r,.5,Math.PI*1.5);c.stroke()}
  c.strokeStyle='#ffffff08';for(let i=0;i<8;i++){c.beginPath();c.moveTo(-100,760+i*100);c.lineTo(1080,340+i*100);c.stroke()}
}
function posterHeader(c,single){
  posterRound(c,48,47,7,32,3,'#e8c778');c.fillStyle='#f7f9fc';posterTitle(c,posterShop.name,72,72,936,27,1,'#f7f9fc');
  c.fillStyle='#c2ad7c';c.font='700 17px Arial, sans-serif';c.fillText(posterProducts.some(p=>!(p.amount>0))?'TUYỂN CHỌN SẢN PHẨM  /  ĐÀ NẴNG':'TUYỂN CHỌN ƯU ĐÃI  /  ĐÀ NẴNG',48,120);
  if(single){c.fillStyle='#f7f8fb';c.font='700 75px Arial, sans-serif';c.fillText(posterProducts.some(p=>!(p.amount>0))?'SẢN PHẨM':'ƯU ĐÃI',44,207);c.fillStyle='#efd394';c.fillText('ĐÁNG CHỌN.',44,282)}
  else{c.fillStyle='#f7f8fb';c.font='700 60px Arial, sans-serif';c.fillText(posterProducts.some(p=>!(p.amount>0))?'SẢN PHẨM ĐÁNG CHỌN.':'ƯU ĐÃI ĐÁNG CHỌN.',44,201);c.fillStyle='#b8c7d6';c.font='20px Arial, sans-serif';c.fillText('Công nghệ yêu thích. Mức giá đáng tham khảo.',48,235)}
}
function posterFooter(c,ps,page,pages){
  c.fillStyle='#080f1bd9';c.fillRect(0,1178,1080,172);c.fillStyle=posterGradient(c,48,0,1032,0,[[0,'#d9b66c'],[1,'#d9b66c10']]);c.fillRect(48,1178,984,2);
  c.fillStyle='#c9af77';c.font='700 16px Arial, sans-serif';c.fillText(ps.some(p=>p.delivery?.eligible&&!p.stores?.length)?'ĐIỆN MÁY XANH · GIAO HÒA CƯỜNG, ĐÀ NẴNG <48H':'NGUỒN GIÁ: '+(ps[0]?.retailerName||'Thế Giới Di Động').toUpperCase()+' · TƯ VẤN TẠI CỬA HÀNG',48,1210);
  c.fillStyle='#f4f7fb';posterText(c,posterShop.address,48,1245,984,'700 24px Arial, sans-serif',28,2);
  if(posterShop.contact){c.fillStyle='#efd394';posterText(c,'Liên hệ: '+posterShop.contact,48,1300,984,'700 20px Arial, sans-serif',23,1)}
  const oldest=ps.map(p=>p.priceCheckedAt).sort()[0];c.fillStyle='#93a4b8';posterText(c,'Giá ghi nhận '+contentTime(oldest)+'. Giá, ưu đãi và tồn hàng có thể thay đổi. Liên hệ cửa hàng để xác nhận trước khi đến.',48,1322,944,'15px Arial, sans-serif',18,2);
  c.font='14px Arial, sans-serif';c.fillText((page+1)+'/'+pages,996,1339);
}
function posterSingle(c,p){
  c.save();c.shadowColor='#00000055';c.shadowBlur=40;c.shadowOffsetY=20;posterRound(c,48,322,984,430,32,'#fff');c.restore();
  posterRound(c,72,346,180,29,14,'#f4f1e8');c.fillStyle='#8b7444';c.font='700 14px Arial, sans-serif';c.fillText('SẢN PHẨM NỔI BẬT',88,366);
  posterPhoto(c,p,152,358,776,358);posterBadge(c,p,810,343,198,76);
  posterTitle(c,p.name,48,810,984,40,3,'#f7f9fc');
  posterOldPrice(c,p,52,945,27,'#94a6b9');c.fillStyle='#d1b36f';c.font='700 16px Arial, sans-serif';c.fillText(p.amount>0?'GIÁ SAU GIẢM':'GIÁ BÁN',52,986);
  posterFitText(c,money(p.price),46,1074,986,94,'#f4d899');
  posterRound(c,48,1101,984,48,12,'#ffffff0e');c.fillStyle='#dbe8ef';c.font='700 25px Arial, sans-serif';c.fillText(p.amount>0?'Tiết kiệm '+money(p.amount):p.original===null?'Chưa có giá gốc đối chiếu':'Không có giảm giá trực tiếp',66,1134);
  if(p.warning){c.fillStyle='#d1b36f';posterText(c,p.warning,48,1168,984,'14px Arial, sans-serif',17,1)}
}
function posterSmall(c,p,x,y,h=430){
  c.save();c.shadowColor='#00000030';c.shadowBlur=22;c.shadowOffsetY=12;posterRound(c,x,y,480,h,24,'#fff');c.restore();
  posterPhoto(c,p,x+70,y+12,340,181);posterBadge(c,p,x+316,y+17,148,47);
  posterTitle(c,p.name,x+24,y+225,432,25,3,'#17293e');
  posterOldPrice(c,p,x+24,y+319,19,'#8b929b');c.fillStyle='#8d784e';c.font='700 12px Arial, sans-serif';c.fillText(p.amount>0?'GIÁ SAU GIẢM':'GIÁ BÁN',x+24,y+343);
  posterFitText(c,money(p.price),x+20,y+386,440,45,'#142a41');
  c.fillStyle='#526d62';c.font='700 21px Arial, sans-serif';c.fillText(p.amount>0?'Tiết kiệm '+money(p.amount):p.original===null?'Chưa có giá gốc đối chiếu':'Không có giảm giá trực tiếp',x+24,y+416);
  if(p.warning){c.fillStyle='#8d784e';posterText(c,p.warning,x+24,y+h-5,432,'12px Arial, sans-serif',14,1)}
}
function posterWide(c,p,x,y,h=430){
  c.save();c.shadowColor='#00000030';c.shadowBlur=22;c.shadowOffsetY=12;posterRound(c,x,y,984,h,24,'#fff');c.restore();
  posterPhoto(c,p,x+26,y+66,332,h-90);posterBadge(c,p,x+24,y+20,148,47);
  c.fillStyle='#8d784e';c.font='700 15px Arial, sans-serif';c.fillText(p.brand.toUpperCase(),x+397,y+48);
  posterTitle(c,p.name,x+397,y+92,560,31,4,'#17293e');posterOldPrice(c,p,x+397,y+243,21,'#8b929b');
  c.fillStyle='#8d784e';c.font='700 13px Arial, sans-serif';c.fillText(p.amount>0?'GIÁ SAU GIẢM':'GIÁ BÁN',x+397,y+275);posterFitText(c,money(p.price),x+391,y+335,566,60,'#142a41');
  c.fillStyle='#526d62';c.font='700 24px Arial, sans-serif';c.fillText(p.amount>0?'Tiết kiệm '+money(p.amount):p.original===null?'Chưa có giá gốc đối chiếu':'Không có giảm giá trực tiếp',x+397,y+376);
  if(p.warning){c.fillStyle='#8d784e';posterText(c,p.warning,x+397,y+h-12,560,'13px Arial, sans-serif',15,1)}
}
function drawPoster(){
  renderPosterControls();if(!posterValid())return;
  const canvas=$('poster-canvas');canvas.hidden=false;
  $('poster-title').textContent=$('poster-layout').value.startsWith('list-')?'Ảnh danh sách cho nhân viên':'Ảnh truyền thông';
  const limit=posterPerPage(),batch=posterProducts.slice(posterPage*limit,posterPage*limit+limit).map(contentFacts),pages=Math.ceil(posterProducts.length/limit);
  if($('poster-layout').value.startsWith('list-')){
    try{drawStaffList(canvas,batch,pages);$('poster-counter').textContent='Ảnh danh sách '+(posterPage+1)+' / '+pages+' · '+batch.length+' sản phẩm trên ảnh · '+posterProducts.length+' sản phẩm đủ dữ liệu';preparePosterExport()}
    catch(e){posterRevision=-1;discardPosterExport();renderPosterControls();$('poster-feedback').textContent=e.message}return;
  }
  canvas.width=1080;canvas.height=1350;const c=canvas.getContext('2d');
  c.clearRect(0,0,1080,1350);posterBackdrop(c);posterHeader(c,batch.length===1);
  if(batch.length===1)posterSingle(c,batch[0]);
  else if(batch.length===2){posterWide(c,batch[0],48,266);posterWide(c,batch[1],48,720)}
  else if(batch.length===3){posterWide(c,batch[0],48,266,408);posterSmall(c,batch[1],48,698,456);posterSmall(c,batch[2],552,698,456)}
  else batch.forEach((p,i)=>posterSmall(c,p,48+(i%2)*504,266+Math.floor(i/2)*454));
  posterFooter(c,posterProducts,posterPage,pages);
  $('poster-counter').textContent='Ảnh '+(posterPage+1)+' / '+pages+' · '+batch.length+' sản phẩm trên ảnh · '+posterProducts.length+' sản phẩm đủ dữ liệu';
  preparePosterExport();
}
function loadPosterImage(p){
  if(!p.image)return Promise.resolve(null);if(posterImageCache.has(p.image))return Promise.resolve(posterImageCache.get(p.image));
  return new Promise(resolve=>{const img=new Image(),finish=value=>{clearTimeout(timeout);img.onload=null;img.onerror=null;resolve(value)};
    const timeout=setTimeout(()=>{img.src='';finish(null)},18000);
    img.onload=()=>{if(!img.naturalWidth||!img.naturalHeight)return finish(null);if(posterImageCache.size>=40)posterImageCache.delete(posterImageCache.keys().next().value);posterImageCache.set(p.image,img);finish(img)};
    img.onerror=()=>finish(null);img.src='/product-image?url='+encodeURIComponent(p.image);
  });
}
async function createPoster(){
  if(composerBusy||posterLoading||!selectedProducts.size)return;
  posterRevision=-1;posterProducts=[];$('poster-canvas').hidden=true;$('poster-counter').textContent='';$('poster-feedback').textContent='Đang kiểm tra lại giá và tồn hàng…';renderPosterControls();
  await createContent();
  if(draftRevision!==selectedRevision||!validatedProducts.length||Date.now()>=draftExpiresAt){$('poster-feedback').textContent=$('content-feedback').textContent;renderPosterControls();return}
  posterProducts=validatedProducts.map(contentFacts);posterShop={...shop};posterRevision=selectedRevision;posterExpiresAt=draftExpiresAt;posterPage=0;
  const revision=selectedRevision;posterLoading=true;posterImages.clear();$('poster-feedback').textContent='Giá đã kiểm tra. Đang tải ảnh sản phẩm…';renderPosterControls();
  try{if(!$('poster-layout').value.startsWith('list-'))await pool(posterProducts,3,async p=>{const img=await loadPosterImage(p);if(img)posterImages.set(p.code,img)})}finally{posterLoading=false}
  if(revision!==selectedRevision||posterRevision!==revision){renderPosterControls();return}
  const missing=posterProducts.length-posterImages.size;
  $('poster-feedback').textContent=$('poster-layout').value.startsWith('list-')?'Đã xác minh '+posterProducts.length+'/'+selectedProducts.size+' sản phẩm. Xuất bảng giá đầy đủ; không cần tải ảnh sản phẩm.'+(posterProducts.length<selectedProducts.size?' Các sản phẩm chưa đủ dữ liệu không được đưa vào ảnh; mở Tạo nội dung để xem chi tiết.':''):'Đã kiểm tra '+posterProducts.length+' sản phẩm · tải được '+posterImages.size+' ảnh.'+(missing?' '+missing+' ảnh chưa tải được; ảnh xuất có ô thông báo. Bấm cập nhật để thử lại.':' Có thể tải PNG để đăng Facebook, Zalo.');
  drawPoster();
}
$('open-poster').onclick=()=>{if(!selectedProducts.size)return;$('poster-dialog').showModal();createPoster()};
$('open-list-poster').onclick=()=>{if(!selectedProducts.size)return;$('poster-layout').value='list-'+Math.min(30,displayLimit());$('poster-dialog').showModal();createPoster()};
$('refresh-poster').onclick=createPoster;
$('close-poster').onclick=()=>$('poster-dialog').close();
$('poster-dialog').onclick=e=>{if(e.target===$('poster-dialog'))$('poster-dialog').close()};
$('poster-prev').onclick=()=>{if(posterPage>0)posterPage--;drawPoster()};
$('poster-next').onclick=()=>{if(posterPage<Math.ceil(posterProducts.length/posterPerPage())-1)posterPage++;drawPoster()};
$('download-poster').onclick=()=>{
  renderPosterControls();if(!posterExportCurrent())return;
  const a=document.createElement('a');a.href=posterExport.url;a.download=posterExport.name;document.body.appendChild(a);a.click();a.remove();
};
$('save-poster').onclick=()=>showPosterSave();
$('share-poster').onclick=sharePoster;
$('close-save-panel').onclick=()=>{$('poster-save-panel').hidden=true;$('poster-canvas').hidden=!posterValid()};

$('poster-layout').onchange=()=>{posterPage=0;if(!$('poster-layout').value.startsWith('list-')&&posterProducts.some(p=>p.image&&!posterImages.has(p.code)))createPoster();else drawPoster()};

$('poster-zoom').onclick=()=>{const button=$('poster-zoom'),zoomed=button.getAttribute('aria-pressed')!=='true';button.setAttribute('aria-pressed',String(zoomed));$('poster-preview').classList.toggle('zoomed',zoomed);button.textContent=zoomed?'Thu gọn ảnh':'Phóng to để đọc giá'};
