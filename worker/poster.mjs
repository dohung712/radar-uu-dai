const PROMOTION_KEY='radar-danang.promotion.v1';
const POSTER_TIME_SIZES={small:20,medium:27,large:38};
const POSTER_SLOGANS={sale:'SALE SỐC',good:'GIÁ TỐT',cheap:'GIÁ BAO RẺ'};
function promotionOptions(raw={}){
  const clean=(text,length)=>String(text??'').normalize('NFKC').replace(/[\r\n\t]+/g,' ').trim().slice(0,length);
  const slogan=['sale','good','cheap','up-to','custom'].includes(raw.slogan)?raw.slogan:'';
  return {
    employeeName:clean(raw.employeeName,80),employeeContact:clean(raw.employeeContact,100),
    showTime:raw.showTime===true,timeText:clean(raw.timeText,120),
    timeSize:Object.hasOwn(POSTER_TIME_SIZES,raw.timeSize)?raw.timeSize:'medium',
    slogan,sloganCustom:clean(raw.sloganCustom,45)
  };
}
function loadPromotionOptions(){try{return promotionOptions(JSON.parse(localStorage.getItem(PROMOTION_KEY))||{})}catch{return promotionOptions()}}
let promoOptions=loadPromotionOptions(),promotionTimer=null;
const posterAccount=$('radar-account')?.dataset;
let posterPage=0,posterRevision=-1,posterExpiresAt=0,posterProducts=[],posterShop=null,posterLoading=false;
const posterImages=new Map(),posterImageCache=new Map();
let posterExport=null,posterExportJob=0,posterSharing=false;
function posterExportKey(){return JSON.stringify([posterRevision,posterPage,$('poster-layout').value,posterExpiresAt,promoOptions])}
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
function posterBadge(c,p,x,y,w,h){
  if(!(p.amount>0))return;
  posterRound(c,x,y,w,h,h/2,'#ffec68');
  c.save();
  c.textAlign='center';
  posterFitText(c,'−'+pct(p.percent),x+w/2,y+h*.71,w-18,Math.round(h*.60),'#7a0031');
  c.restore();
}
function posterOldPrice(c,p,x,y,size,color){if(!(p.amount>0))return;const label='Giá gốc '+money(p.original);c.fillStyle=color;c.font=size+'px Arial, sans-serif';c.fillText(label,x,y);c.fillRect(x,y-size*.3,c.measureText(label).width,1)}
function posterBackdrop(c){
  c.fillStyle=posterGradient(c,60,0,1060,1240,[[0,'#fff279'],[.48,'#ffdf12'],[1,'#ffc100']]);
  c.fillRect(0,0,1080,1350);
  const glow=c.createRadialGradient(525,420,80,525,420,720);
  glow.addColorStop(0,'#fffcd8');glow.addColorStop(1,'#fffcd800');
  c.fillStyle=glow;c.fillRect(0,0,1080,1200);
  // Graphic rays sit behind the photo area, leaving all pricing text on solid panels.
  for(const [x,y,edges,color] of [[0,190,[[375,533],[0,310]],'#fff9caaa'],[0,755,[[315,565],[0,833]],'#fff4a488'],[1080,206,[[724,509],[1080,300]],'#fff8c2b0'],[1080,695,[[785,551],[1080,761]],'#fff3a388']]){
    c.fillStyle=color;c.beginPath();c.moveTo(x,y);
    for(const [edgeX,edgeY] of edges)c.lineTo(edgeX,edgeY);
    c.fill();
  }
}
function posterSlogan(batch){
  const {slogan,sloganCustom}=promoOptions;
  if(slogan==='custom')return sloganCustom;
  if(slogan==='up-to'){
    const maximum=Math.max(0,...batch.map(product=>product.amount>0&&Number.isFinite(product.percent)?product.percent:0));
    const label=pct(maximum);
    return label==='0%'?'':'GIẢM ĐẾN '+label;
  }
  return POSTER_SLOGANS[slogan]||'';
}
function posterCampaignTime(c,y){
  if(!promoOptions.showTime||!promoOptions.timeText)return y;
  let size=POSTER_TIME_SIZES[promoOptions.timeSize],lines;
  for(;;size--){
    c.font='700 '+size+'px Arial, sans-serif';
    lines=staffLines(c,promoOptions.timeText,908);
    if(lines.length<=2||size===12)break;
  }
  const lineHeight=Math.ceil(size*1.14),height=lines.length*lineHeight+14;
  const width=Math.max(340,...lines.map(line=>c.measureText(line).width+50));
  posterRound(c,540-width/2,y,width,height,16,'#fff6c8');
  c.fillStyle='#701d3d';
  lines.forEach((line,index)=>c.fillText(line,540,y+lineHeight+3+index*lineHeight));
  return y+height;
}
function posterHeader(c,batch){
  const single=batch.length===1,slogan=posterSlogan(batch);
  c.save();c.textAlign='center';
  posterRound(c,252,30,576,50,25,'#171318');
  posterFitText(c,posterShop.name,540,64,534,25,'#ffec68');
  if(single&&slogan){
    c.font='700 34px Arial, sans-serif';
    const width=Math.min(934,Math.max(250,c.measureText(slogan).width+60));
    posterRound(c,540-width/2,93,width,50,25,'#a90046');
    posterFitText(c,slogan,540,129,width-46,34,'#fff6b3');
  }else if(!single){
    const headline=slogan||(batch.some(product=>product.amount>0)?'ƯU ĐÃI NỔI BẬT':'SẢN PHẨM NỔI BẬT');
    posterFitText(c,headline,540,145,940,59,slogan?'#a90046':'#221322');
  }
  const headerBottom=posterCampaignTime(c,single?(slogan?153:94):163);
  c.restore();
  return single?Math.max(196,headerBottom+65):Math.max(244,headerBottom+16);
}
function posterFooter(c){
  const contact=promoOptions.employeeContact||posterShop.contact||'';
  if(posterAccount){
    const signature=[posterAccount.contactName,posterAccount.contactPhone].filter(Boolean).join(' ');
    if(signature){
      // Keep the signature separate from prices and the address so it stays legible in shared images.
      posterRound(c,56,1132,968,50,25,'#fff8d4c9');
      c.save();c.textAlign='center';
      posterFitText(c,signature,540,1167,910,27,'#5a3c29');
      c.restore();
    }
  }else if(promoOptions.employeeName||contact){
    posterRound(c,56,1132,968,50,25,'#fff8d4');
    if(promoOptions.employeeName&&contact){
      posterFitText(c,promoOptions.employeeName,78,1167,420,24,'#281b23');
      c.save();c.textAlign='right';
      posterFitText(c,contact,995,1167,474,27,'#93103d');
      c.restore();
    }else{
      c.save();c.textAlign='center';
      posterFitText(c,contact||promoOptions.employeeName,540,1167,920,27,'#93103d');
      c.restore();
    }
  }
  c.fillStyle='#171318';c.fillRect(0,1204,1080,146);
  posterRound(c,497,1227,86,5,3,'#ffe43e');
  c.save();c.textAlign='center';
  const comma=posterShop.address.indexOf(',');
  if(comma>0){
    posterFitText(c,posterShop.address.slice(0,comma).trim(),540,1280,958,39,'#ffffff');
    posterFitText(c,posterShop.address.slice(comma+1).trim(),540,1321,958,28,'#ffffff');
  }else{
    posterTitle(c,posterShop.address,540,1277,958,30,2,'#ffffff');
  }
  c.restore();
}
function posterSavings(p){
  return p.amount>0?'Tiết kiệm '+money(p.amount):p.original===null?'Chưa có giá gốc đối chiếu':'Không có giảm giá trực tiếp';
}
function posterSingle(c,p,titleY){
  c.save();c.textAlign='center';
  const titleLines=posterTitle(c,p.name,540,titleY,968,62,2,'#221322');
  c.restore();
  const photoTop=Math.max(291,titleY+(titleLines-1)*72+21);
  posterRound(c,100,photoTop+14,896,856-(photoTop+14),54,'#edb800');
  posterRound(c,86,photoTop,908,843-photoTop,54,'#ffffff');
  posterPhoto(c,p,113,photoTop+12,854,824-(photoTop+12));

  posterRound(c,63,849,954,272,28,'#8d073f');
  const pricePanel=posterGradient(c,58,837,1022,1113,[[0,'#d0004d'],[1,'#a20047']]);
  posterRound(c,56,837,968,273,28,pricePanel);
  const discounted=p.amount>0;
  c.fillStyle='#fff1a0';c.font='700 22px Arial, sans-serif';
  c.fillText(discounted?'GIÁ KHUYẾN MÃI':'GIÁ BÁN',91,887);
  posterOldPrice(c,p,91,927,27,'#ffedf5');
  if(discounted)posterBadge(c,p,780,869,213,66);
  posterFitText(c,money(p.price),85,1030,902,116,'#ffffff');
  posterFitText(c,posterSavings(p),92,1076,896,30,'#fff178');
  if(p.warning){c.fillStyle='#ffedf5';posterText(c,p.warning,92,1098,896,'14px Arial, sans-serif',16,1)}
}
function posterSmall(c,p,x,y,h=414){
  posterRound(c,x+3,y+5,480,h,24,'#c588004a');
  posterRound(c,x,y,480,h,24,'#ffffff');
  posterPhoto(c,p,x+26,y+12,428,177);
  posterTitle(c,p.name,x+20,y+221,440,27,2,'#221322');
  posterOldPrice(c,p,x+20,y+284,19,'#625865');
  posterBadge(c,p,x+314,y+255,146,38);
  posterRound(c,x+10,y+303,460,99,16,'#a90046');
  posterFitText(c,money(p.price),x+23,y+354,434,48,'#ffffff');
  posterFitText(c,posterSavings(p),x+24,y+382,432,19,'#fff178');
  if(p.warning){c.fillStyle='#ffedf5';posterText(c,p.warning,x+24,y+396,432,'11px Arial, sans-serif',13,1)}
}
function posterWide(c,p,x,y,h=430){
  posterRound(c,x+3,y+5,984,h,24,'#c588004a');
  posterRound(c,x,y,984,h,24,'#ffffff');
  posterPhoto(c,p,x+14,y+24,369,h-48);
  posterTitle(c,p.name,x+408,y+78,547,37,3,'#221322');
  posterOldPrice(c,p,x+408,y+234,24,'#625865');
  posterBadge(c,p,x+808,y+198,150,44);
  posterRound(c,x+395,y+254,568,h-270,17,'#a90046');
  posterFitText(c,money(p.price),x+411,y+325,537,62,'#ffffff');
  posterFitText(c,posterSavings(p),x+413,y+357,530,24,'#fff178');
  if(p.warning){c.fillStyle='#ffedf5';posterText(c,p.warning,x+413,y+373,530,'13px Arial, sans-serif',14,1)}
}
function drawPoster(){
  renderPosterControls();if(!posterValid())return;
  const canvas=$('poster-canvas');canvas.hidden=false;
  $('poster-title').textContent=$('poster-layout').value.startsWith('list-')?'Triển khai nội bộ · Danh sách giá':'Truyền thông · Ảnh đăng Facebook / Zalo';
  const limit=posterPerPage(),batch=posterProducts.slice(posterPage*limit,posterPage*limit+limit).map(contentFacts),pages=Math.ceil(posterProducts.length/limit);
  if($('poster-layout').value.startsWith('list-')){
    try{drawStaffList(canvas,batch,pages);$('poster-counter').textContent='Ảnh danh sách '+(posterPage+1)+' / '+pages+' · '+batch.length+' sản phẩm trên ảnh · '+posterProducts.length+' sản phẩm đủ dữ liệu';preparePosterExport()}
    catch(e){posterRevision=-1;discardPosterExport();renderPosterControls();$('poster-feedback').textContent=e.message}return;
  }
  canvas.width=1080;canvas.height=1350;const c=canvas.getContext('2d');
  c.clearRect(0,0,1080,1350);posterBackdrop(c);
  const contentStart=posterHeader(c,batch);
  if(batch.length===1)posterSingle(c,batch[0],contentStart);
  else if(batch.length===2){posterWide(c,batch[0],48,contentStart,414);posterWide(c,batch[1],48,contentStart+430,414)}
  else if(batch.length===3){posterWide(c,batch[0],48,contentStart,396);posterSmall(c,batch[1],48,contentStart+422,414);posterSmall(c,batch[2],552,contentStart+422,414)}
  else batch.forEach((p,i)=>posterSmall(c,p,48+(i%2)*504,contentStart+Math.floor(i/2)*430));
  posterFooter(c);
  $('poster-counter').textContent='Ảnh '+(posterPage+1)+' / '+pages+' · '+batch.length+' sản phẩm trên ảnh · '+posterProducts.length+' sản phẩm đủ dữ liệu';
  if(batch.some(p=>!p.image||!posterImages.has(p.code))){discardPosterExport();$('poster-feedback').textContent='Chưa có đúng ảnh nguồn của một số sản phẩm trên ảnh này. Bấm Cập nhật giá và tạo lại ảnh; bản nội bộ vẫn xuất được khi thiếu ảnh.';renderPosterControls();return}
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
  $('poster-feedback').textContent=$('poster-layout').value.startsWith('list-')?'Đã xác minh '+posterProducts.length+'/'+selectedProducts.size+' sản phẩm. Xuất bảng giá đầy đủ; không cần tải ảnh sản phẩm.'+(posterProducts.length<selectedProducts.size?' Các sản phẩm chưa đủ dữ liệu không được đưa vào ảnh; mở Tạo nội dung để xem chi tiết.':''):'Đã kiểm tra '+posterProducts.length+' sản phẩm · tải được '+posterImages.size+' ảnh.'+(missing?' '+missing+' ảnh chưa tải được; chưa cho tải ảnh truyền thông thiếu ảnh nguồn. Bấm cập nhật để thử lại.':' Có thể tải PNG để đăng Facebook, Zalo.');
  drawPoster();
}
$('open-poster').onclick=()=>{if(!selectedProducts.size)return;applyPosterPurpose('marketing');$('poster-dialog').showModal();createPoster()};
$('open-list-poster').onclick=()=>{if(!selectedProducts.size)return;applyPosterPurpose('internal');$('poster-dialog').showModal();createPoster()};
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

function applyPosterPurpose(mode){const internal=mode==='internal',previous=$('poster-layout').value;$('poster-purpose').value=internal?'internal':'marketing';$('poster-marketing-options').hidden=internal;const values=internal?['list-10','list-20','list-30']:['single','collection'];$('poster-layout').innerHTML=values.map(v=>'<option value="'+v+'">'+(v==='single'?'Một sản phẩm · ảnh nổi bật':v==='collection'?'Bộ ưu đãi · tối đa 4 sản phẩm/ảnh':'Danh sách '+v.slice(5)+' sản phẩm/ảnh')+'</option>').join('');$('poster-layout').value=values.includes(previous)?previous:internal?'list-'+Math.min(30,displayLimit()):'single';posterPage=0}
function updatePromotionOptions(immediate=false){
  promoOptions=promotionOptions({
    employeeName:posterAccount?'':$('poster-employee-name').value,employeeContact:posterAccount?'':$('poster-employee-contact').value,
    showTime:$('poster-show-time').checked,timeText:$('poster-time-text').value,timeSize:$('poster-time-size').value,
    slogan:$('poster-slogan').value,sloganCustom:$('poster-slogan-custom').value
  });
  $('poster-slogan-custom-field').hidden=promoOptions.slogan!=='custom';
  try{localStorage.setItem(PROMOTION_KEY,JSON.stringify(promoOptions))}catch{}
  clearTimeout(promotionTimer);
  renderPosterControls();
  if(!posterValid())return;
  if(immediate===true)drawPoster();
  else promotionTimer=setTimeout(()=>{if(posterValid())drawPoster()},250);
}
$('poster-employee-name').value=posterAccount?posterAccount.contactName:promoOptions.employeeName;
$('poster-employee-contact').value=posterAccount?posterAccount.contactPhone:promoOptions.employeeContact;
if(posterAccount){
  $('poster-employee-name').readOnly=$('poster-employee-contact').readOnly=true;
  $('poster-account-contact').hidden=false;
}
$('poster-show-time').checked=promoOptions.showTime;$('poster-time-text').value=promoOptions.timeText;$('poster-time-size').value=promoOptions.timeSize;
$('poster-slogan').value=promoOptions.slogan;$('poster-slogan-custom').value=promoOptions.sloganCustom;
$('poster-slogan-custom-field').hidden=promoOptions.slogan!=='custom';
for(const id of ['poster-employee-name','poster-employee-contact','poster-time-text','poster-slogan-custom'])$(id).oninput=updatePromotionOptions;
for(const id of ['poster-show-time','poster-time-size','poster-slogan'])$(id).onchange=()=>updatePromotionOptions(true);
$('poster-purpose').onchange=()=>{applyPosterPurpose($('poster-purpose').value);$('poster-layout').onchange()};if($('poster-layout').value)applyPosterPurpose($('poster-layout').value.startsWith('list-')?'internal':'marketing');
