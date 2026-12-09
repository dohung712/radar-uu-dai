// Only retailer CDN images are proxied, keeping canvas exports same-origin.
export async function productImage(url,fetcher=fetch){
  let target;try{target=new URL(url.searchParams.get('url'))}catch{return new Response('Ảnh không hợp lệ',{status:400})}
  if(target.protocol!=='https:'||!['cdn.tgdd.vn','cdnv2.tgdd.vn','cdnv2-tmdt.tgdd.vn'].includes(target.hostname)||target.port||target.username||target.password)return new Response('Nguồn ảnh không được hỗ trợ',{status:400});
  try{
    const r=await fetcher(target.href,{redirect:'manual',headers:{'User-Agent':'Mozilla/5.0 (compatible; RadarUuDai/1.0)'},signal:AbortSignal.timeout(15000)});
    const type=(r.headers.get('content-type')||'').split(';')[0].toLowerCase();
    if(!r.ok||!['image/jpeg','image/png','image/webp'].includes(type))return new Response('Chưa tải được ảnh sản phẩm',{status:502});
    if(Number(r.headers.get('content-length'))>6000000)return new Response('Ảnh quá lớn',{status:413});
    const reader=r.body.getReader(),chunks=[];let size=0;
    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>6000000){await reader.cancel();return new Response('Ảnh quá lớn',{status:413})}chunks.push(value)}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
    return new Response(bytes,{headers:{'Content-Type':type,'Cache-Control':'private, max-age=600','X-Content-Type-Options':'nosniff'}});
  }catch{return new Response('Chưa tải được ảnh sản phẩm. Vui lòng thử lại.',{status:502})}
}
