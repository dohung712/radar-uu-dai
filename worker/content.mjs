export const DEFAULT_SHOP={name:'TOPZONE – THẾ GIỚI DI ĐỘNG',address:'351 Nguyễn Hữu Thọ, P. Hòa Cường, Đà Nẵng (Ngã tư Phan Đăng Lưu)',contact:''};
export const CONTENT_TYPES={post:'Bài đăng truyền thông',consult:'Tin nhắn tư vấn',intro:'Lời giới thiệu sản phẩm'};
export function cleanText(value){return String(value??'').normalize('NFKC').replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim()}
export function shopSettings(raw=DEFAULT_SHOP){return {name:cleanText(raw.name).slice(0,200),address:cleanText(raw.address).slice(0,500),contact:cleanText(raw.contact).slice(0,100)}}
export function contentMoney(n){return new Intl.NumberFormat('vi-VN').format(n)+'₫'}
export function contentPercent(n){return new Intl.NumberFormat('vi-VN',{maximumFractionDigits:1}).format(n)+'%'}
export function contentTime(value){return new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric',hour12:false}).format(new Date(value))}
export function ownShopStock(stores,shop=DEFAULT_SHOP){
  const key=s=>cleanText(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase().replace(/[.]/g,'').trim();
  const street=key(shop.address.split(',')[0]).replace(/^(so|dia chi)\s+/,'');
  if(!/^\d+\s+\S/.test(street))return false;
  return (stores||[]).some(s=>[s.address,s.oldAddress].some(a=>{const address=key(a||'');return (address.startsWith(street+',')||address.startsWith(street+' ')||address===street)&&/da nang/.test(address)}));
}
export function contentFacts(product){
  const price=Number(product.price),original=product.original==null?null:Number(product.original);
  if(!Number.isFinite(price)||price<=0||!Number.isInteger(price)||(original!==null&&(!Number.isFinite(original)||original<=0||!Number.isInteger(original))))throw Error('Giá sản phẩm không hợp lệ: '+cleanText(product.name));
  if(!product.priceCheckedAt||!Number.isFinite(Date.parse(product.priceCheckedAt)))throw Error('Thiếu thời điểm kiểm tra giá');
  const amount=original===null?null:Math.max(0,original-price);
  return {...product,name:cleanText(product.name),price,original,amount,percent:original===null?null:amount/original*100,hasDiscount:amount>0};
}
export function discountText(p){return p.amount>0?'Giảm '+contentMoney(p.amount)+' ('+contentPercent(p.percent)+')':p.original==null?'Chưa có giá gốc để đối chiếu':'Không có giảm giá trực tiếp'}
export function generateContent(products,options={}){
  if(!products?.length)throw Error('Hãy chọn ít nhất một sản phẩm');
  if(products.length>30)throw Error('Mỗi lần tạo nội dung tối đa 30 sản phẩm');
  const shop=shopSettings(options.shop||DEFAULT_SHOP),type=options.type||'post';
  if(!shop.name||!shop.address)throw Error('Cần tên và địa chỉ cửa hàng');
  if(!CONTENT_TYPES[type])throw Error('Loại nội dung không hợp lệ');
  const ps=[...new Map(products.map(p=>[p.code,contentFacts(p)])).values()];
  const includeLinks=options.includeLinks!==false;
  function piece(p){
    const sale=contentMoney(p.price),old=contentMoney(p.original),off=contentMoney(p.amount),percent=contentPercent(p.percent);
    let lines=type==='consult'?[p.name,'• Giá bán đang ghi nhận: '+sale+'.','• Giá tham chiếu: '+old+'.','• Tiết kiệm '+off+' ('+percent+').']:type==='intro'?[p.name+' đang có giá '+sale+', so với giá tham chiếu '+old+'.','Mức giảm '+off+', tương đương '+percent+'.']:[p.name,'Giá bán: '+sale,'Giá tham chiếu: '+old,'Giảm '+off+' ('+percent+')'];
    if(!p.hasDiscount)lines=[p.name,'Giá bán: '+sale,...(p.original!==null?['Giá tham chiếu: '+old]:[]),discountText(p)];
    if(p.retailer==='dmx'&&p.delivery?.eligible&&!(p.stores?.length)){lines.push('Có hàng tại Đà Nẵng theo tiêu chí giao dưới 48 giờ.');lines.push('Giao dự kiến '+cleanText(p.delivery.window)+' · trước '+contentTime(p.delivery.latestAt)+'. Điểm nhận đối chiếu: '+cleanText(p.delivery.address)+'.');if(p.delivery.fee>0)lines.push('Phí giao theo nguồn: '+contentMoney(p.delivery.fee)+'.');lines.push('Lịch giao dự kiến có thể thay đổi; liên hệ xác nhận trước khi đặt hàng.')}
    if(p.warning)lines.push('Điều kiện theo nguồn: '+cleanText(p.warning));
    if(ownShopStock(p.stores,shop)&&p.stockCheckedAt)lines.push('Đã xác nhận còn hàng tại địa chỉ cửa hàng bên dưới lúc '+contentTime(p.stockCheckedAt)+'.');
    if(includeLinks&&/^https:\/\/www\.(?:thegioididong|dienmayxanh)\.com\//.test(p.url||''))lines.push('Xem sản phẩm: '+p.url);
    if(p.retailer==='dmx')lines.push('Nguồn giá tham khảo: Điện Máy Xanh. Liên hệ cửa hàng để xác nhận giá áp dụng.');
    lines.push('Giá ghi nhận lúc '+contentTime(p.priceCheckedAt)+'.');return lines.join('\n');
  }
  function compose(batch){
    let intro=type==='consult'?'Dạ, em gửi anh/chị thông tin '+(batch.length===1?'mẫu '+batch[0].name:'các sản phẩm đang có mức giảm để mình tham khảo')+'.':type==='intro'?'Mời anh/chị tham khảo '+(batch.length===1?batch[0].name:'những sản phẩm đang có ưu đãi')+' tại '+shop.name+'.':'✨ '+(batch.length===1?batch[0].name+' — giảm '+contentMoney(batch[0].amount):'ƯU ĐÃI ĐÁNG THAM KHẢO')+'\n'+shop.name;
    if(batch.some(p=>!p.hasDiscount))intro=type==='post'?'✨ '+(batch.length===1?batch[0].name:'SẢN PHẨM ĐÁNG THAM KHẢO')+'\n'+shop.name:type==='consult'?'Dạ, em gửi anh/chị thông tin sản phẩm để mình tham khảo.':'Mời anh/chị tham khảo sản phẩm tại '+shop.name+'.';
    const cta=type==='consult'?'Anh/chị cho em biết nhu cầu và ngân sách, em sẽ hỗ trợ so sánh phiên bản để mình dễ chọn hơn.':type==='intro'?'Mời anh/chị ghé cửa hàng để tham khảo sản phẩm và được tư vấn lựa chọn phù hợp.':'Nhắn tin để được tư vấn phiên bản và xác nhận ưu đãi trước khi ghé cửa hàng.';
    const footer=[shop.name,'📍 '+shop.address,shop.contact?'Liên hệ: '+shop.contact:'',cta,'Giá và ưu đãi có thể thay đổi. Vui lòng liên hệ cửa hàng để xác nhận giá áp dụng và tình trạng hàng trước khi đến.'].filter(Boolean).join('\n');
    return intro+'\n\n'+batch.map(piece).join('\n\n')+'\n\n'+footer+(type==='post'?'\n\n#TopZone #TheGioiDiDong #DaNang':'');
  }
  return options.layout==='separate'?ps.map(p=>compose([p])).join('\n\n────────────────────────\n\n'):compose(ps);
}
