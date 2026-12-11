export const ACCESS_ADMIN='dohung712@gmail.com';
const ACCESS_COOKIE='__Host-radar_session';
const ACCESS_SESSION_SECONDS=7*86400;
const accessEncode=new TextEncoder();
export function accessEmail(value){const e=String(value||'').trim().toLowerCase();if(e.length>254||! /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(e))throw Object.assign(Error('Địa chỉ email không hợp lệ.'),{status:400});return e}
function accessRandom(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')}
export async function accessDigest(value){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',accessEncode.encode(value))),v=>v.toString(16).padStart(2,'0')).join('')}
function accessEqual(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0}
export async function accessHash(password,salt,pepper){
  if(typeof password!=='string'||password.length<1||password.length>128)throw Object.assign(Error('Mật khẩu không được để trống và tối đa 128 ký tự.'),{status:400});
  if(!pepper||pepper.length<32)throw Error('Access secret is unavailable');
  // Workers WebCrypto caps PBKDF2 at 100000 iterations. A separate server HMAC pepper protects a DB-only leak.
  const key=await crypto.subtle.importKey('raw',accessEncode.encode(password),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-512',salt:accessEncode.encode(salt),iterations:100000},key,256);
  const hmac=await crypto.subtle.importKey('raw',accessEncode.encode(pepper),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',hmac,bits)),v=>v.toString(16).padStart(2,'0')).join('');
}
function accessHeaders(extra={}){return {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...extra}}
function accessJson(value,status=200,extra={}){return Response.json(value,{status,headers:accessHeaders(extra)})}
function accessFail(message,status=403){throw Object.assign(Error(message),{status})}
function accessRequestField(value, label, maxLength, required=false){
  if(value==null)value='';
  if(typeof value!=='string'||value.length>maxLength){
    accessFail(label+' dùng tối đa '+maxLength+' ký tự.',400);
  }
  const clean=value.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f]+/g,' ').trim();
  if(required&&!clean)accessFail('Vui lòng nhập '+label.toLowerCase()+'.',400);
  return clean;
}
function accessCookie(value,seconds=ACCESS_SESSION_SECONDS){return ACCESS_COOKIE+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+seconds}
function accessPhone(value){
  const phone=accessRequestField(value,'Số điện thoại',32,true).replace(/[ ().-]/g,'');
  if(!/^(?:0\d{9,10}|\+[1-9]\d{7,14})$/.test(phone))accessFail('Số điện thoại chưa hợp lệ. Ví dụ: 0912345678.',400);
  return phone;
}
function accessProfile(db,email){
  return db.prepare('SELECT full_name AS name,phone FROM radar_contact_profiles WHERE email=?').bind(email).first();
}
function accessToken(request){const value=(request.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(ACCESS_COOKIE+'='))?.slice(ACCESS_COOKIE.length+1);return /^[a-f0-9]{64}$/.test(value||'')?value:null}
export async function accessSession(request,env){
  const token=accessToken(request);if(!token)return null;
  return env.DB.prepare('SELECT s.token_hash,s.csrf,s.expires_at,u.email,u.role FROM radar_sessions s JOIN radar_users u ON u.email=s.email WHERE s.token_hash=? AND s.expires_at>? AND u.status=\'active\'').bind(await accessDigest(token),Date.now()).first();
}
async function accessLimit(request,env,kind,maximum=12,seconds=600){
  const now=Date.now(),window=Math.floor(now/(seconds*1000));
  const ip=request.headers.get('CF-Connecting-IP')||'unknown';
  const key=kind+':'+await accessDigest(ip)+':'+window;
  const row=await env.DB.prepare('INSERT INTO radar_limits(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts').bind(key,(window+1)*seconds*1000).first();
  if(row.attempts>maximum)accessFail('Đã thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.',429);
  await env.DB.prepare('DELETE FROM radar_limits WHERE expires_at<?').bind(now).run();
}
async function accessBody(request){
  if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))accessFail('Cần gửi dữ liệu JSON.',415);
  if(Number(request.headers.get('content-length'))>8192)accessFail('Dữ liệu quá dài.',413);
  const reader=request.body?.getReader();if(!reader)accessFail('Thiếu dữ liệu.',400);let size=0;const chunks=[];
  for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>8192){await reader.cancel();accessFail('Dữ liệu quá dài.',413)}chunks.push(value)}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}
  try{const body=JSON.parse(new TextDecoder().decode(bytes));if(!body||typeof body!=='object'||Array.isArray(body))throw Error();return body}catch{accessFail('Dữ liệu không hợp lệ.',400)}
}
async function accessCreateSession(env,email){
  const token=accessRandom(),csrf=accessRandom(),now=Date.now();
  await env.DB.batch([env.DB.prepare('DELETE FROM radar_sessions WHERE expires_at<?').bind(now),env.DB.prepare('INSERT INTO radar_sessions(token_hash,email,csrf,expires_at) VALUES(?,?,?,?)').bind(await accessDigest(token),email,csrf,now+ACCESS_SESSION_SECONDS*1000)]);
  return token;
}
async function accessOwnerSetup(request,env){
  return env.ACCESS_SETUP_ALLOWED==='1'&&request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase()===ACCESS_ADMIN&&!(await env.DB.prepare('SELECT email FROM radar_users WHERE email=?').bind(ACCESS_ADMIN).first());
}
export async function accessGate(request,env,html){
  const url=new URL(request.url),path=url.pathname;
  try{
    if(!env.DB||!env.RADAR_ACCESS_PEPPER)return {response:accessJson({error:'Đăng nhập đang được cấu hình. Vui lòng quay lại sau.'},503)};
    const session=await accessSession(request,env);
    if(request.method==='POST'){
      if(request.headers.get('origin')!==url.origin)accessFail('Yêu cầu không cùng website.',403);
      if(!path.startsWith('/auth/'))return {response:accessJson({error:'Không hỗ trợ thao tác này.'},405)};
      const publicWrite=['/auth/login','/auth/activate','/auth/setup','/auth/access-request'].includes(path);
      if(!publicWrite){if(!session)accessFail('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',401);if(!accessEqual(request.headers.get('X-Radar-CSRF'),session.csrf))accessFail('Yêu cầu không hợp lệ. Tải lại trang rồi thử lại.',403)}
      const body=await accessBody(request);
      if(path==='/auth/access-request'){
        await accessLimit(request,env,'access-request',6,600);
        const email=accessEmail(body.email);
        const name=accessRequestField(body.name,'Họ tên',80,true);
        const phone=accessPhone(body.phone);
        const unit=accessRequestField(body.unit,'Cửa hàng / bộ phận',100);
        // Keep the same response for a new request, a duplicate, and an existing account.
        await env.DB.prepare(`
          INSERT INTO radar_access_requests (email, name, unit, requested_at, phone)
          SELECT ?, ?, ?, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM radar_users WHERE email=? AND (status='active' OR role='admin'))
          ON CONFLICT(email) DO UPDATE SET phone=excluded.phone
          WHERE radar_access_requests.phone IS NULL AND radar_access_requests.name=excluded.name
        `).bind(email,name,unit,Date.now(),phone,email).run();
        return {response:accessJson({ok:true},202)};
      }
      if(path==='/auth/setup'){
        if(!await accessOwnerSetup(request,env))accessFail('Chỉ chủ website được tạo quản trị lần đầu.',403);
        const salt=accessRandom(),hash=await accessHash(body.password,salt,env.RADAR_ACCESS_PEPPER),now=Date.now();
        const r=await env.DB.prepare('INSERT OR IGNORE INTO radar_users(email,role,status,password_hash,salt,created_at,updated_at) VALUES(?,\'admin\',\'active\',?,?,?,?)').bind(ACCESS_ADMIN,hash,salt,now,now).run();
        if(r.meta.changes!==1)accessFail('Quản trị đã được khởi tạo.',409);
        const token=await accessCreateSession(env,ACCESS_ADMIN);return {response:accessJson({ok:true},200,{'Set-Cookie':accessCookie(token)})};
      }
      if(path==='/auth/login'){
        await accessLimit(request,env,'login');const email=accessEmail(body.email);
        const user=await env.DB.prepare('SELECT * FROM radar_users WHERE email=?').bind(email).first();
        // Always perform the password derivation, even for an unknown email.
        let candidate;try{candidate=await accessHash(body.password,user?.salt||'not-a-real-user-salt',env.RADAR_ACCESS_PEPPER)}catch(e){if(e.status===400)accessFail('Email, mật khẩu hoặc quyền truy cập chưa hợp lệ.',401);throw e}
        if(!user||user.status!=='active'||!accessEqual(candidate,user.password_hash))accessFail('Email, mật khẩu hoặc quyền truy cập chưa hợp lệ.',401);
        const token=await accessCreateSession(env,email);return {response:accessJson({ok:true},200,{'Set-Cookie':accessCookie(token)})};
      }
      if(path==='/auth/activate'){
        await accessLimit(request,env,'activate');if(!/^[a-f0-9]{64}$/.test(body.token||''))accessFail('Liên kết không hợp lệ hoặc đã hết hạn.',400);
        const tokenHash=await accessDigest(body.token),now=Date.now();
        const invite=await env.DB.prepare('SELECT i.email FROM radar_invites i JOIN radar_users u ON u.email=i.email WHERE i.token_hash=? AND i.used_at IS NULL AND i.expires_at>? AND u.status=\'invited\' AND u.invite_hash=i.token_hash').bind(tokenHash,now).first();
        if(!invite)accessFail('Liên kết không hợp lệ hoặc đã hết hạn.',400);
        const salt=accessRandom(),hash=await accessHash(body.password,salt,env.RADAR_ACCESS_PEPPER);
        const r=await env.DB.batch([
          env.DB.prepare('UPDATE radar_users SET password_hash=?,salt=?,status=\'active\',updated_at=? WHERE email=? AND status=\'invited\' AND invite_hash=? AND EXISTS(SELECT 1 FROM radar_invites WHERE token_hash=? AND used_at IS NULL AND expires_at>?)').bind(hash,salt,now,invite.email,tokenHash,tokenHash,now),
          env.DB.prepare('UPDATE radar_invites SET used_at=? WHERE token_hash=? AND used_at IS NULL AND expires_at>?').bind(now,tokenHash,now)
        ]);
        if(r[0].meta.changes!==1||r[1].meta.changes!==1)accessFail('Liên kết đã được dùng hoặc quyền đã thay đổi.',409);
        const token=await accessCreateSession(env,invite.email);return {response:accessJson({ok:true},200,{'Set-Cookie':accessCookie(token)})};
      }
      if(path==='/auth/logout'){
        await env.DB.prepare('DELETE FROM radar_sessions WHERE token_hash=?').bind(session.token_hash).run();return {response:accessJson({ok:true},200,{'Set-Cookie':accessCookie('',0)})};
      }
      if(path==='/auth/profile'){
        const name=accessRequestField(body.name,'Họ tên',80,true),phone=accessPhone(body.phone);
        await env.DB.prepare(`INSERT INTO radar_contact_profiles(email,full_name,phone) VALUES(?,?,?)
          ON CONFLICT(email) DO UPDATE SET full_name=excluded.full_name,phone=excluded.phone`).bind(session.email,name,phone).run();
        return {response:accessJson({profile:{name,phone}})};
      }
      if(path==='/auth/password'){
        await accessLimit(request,env,'password',8);
        const user=await env.DB.prepare('SELECT * FROM radar_users WHERE email=?').bind(session.email).first();
        const old=await accessHash(body.currentPassword,user.salt,env.RADAR_ACCESS_PEPPER);if(!accessEqual(old,user.password_hash))accessFail('Mật khẩu hiện tại chưa đúng.',400);
        const salt=accessRandom(),hash=await accessHash(body.password,salt,env.RADAR_ACCESS_PEPPER);
        await env.DB.batch([env.DB.prepare('UPDATE radar_users SET password_hash=?,salt=?,updated_at=? WHERE email=?').bind(hash,salt,Date.now(),session.email),env.DB.prepare('DELETE FROM radar_sessions WHERE email=?').bind(session.email)]);
        const token=await accessCreateSession(env,session.email);return {response:accessJson({ok:true},200,{'Set-Cookie':accessCookie(token)})};
      }
      if(path.startsWith('/auth/admin/')){
        if(session.role!=='admin'||session.email!==ACCESS_ADMIN)accessFail('Chỉ quản trị được cấp hoặc thu hồi quyền.',403);
        const email=accessEmail(body.email);if(email===ACCESS_ADMIN)accessFail('Không thể thay đổi quyền của quản trị chính.',400);
        if(path==='/auth/admin/dismiss-request'){
          await env.DB.prepare('DELETE FROM radar_access_requests WHERE email=?').bind(email).run();
          return {response:accessJson({ok:true})};
        }
        if(path==='/auth/admin/grant'){
          const existing=await env.DB.prepare('SELECT status FROM radar_users WHERE email=?').bind(email).first();
          if(existing?.status==='active'){
            return {response:accessJson({ok:true,email,mode:'existing',loginUrl:url.origin+'/login'})};
          }
          const salt=accessRandom(),passwordHash=await accessHash('123456',salt,env.RADAR_ACCESS_PEPPER),now=Date.now();
          const granted=await env.DB.batch([
            env.DB.prepare('INSERT INTO radar_users(email,role,status,password_hash,salt,created_at,updated_at) VALUES(?,\'viewer\',\'active\',?,?,?,?) ON CONFLICT(email) DO UPDATE SET status=\'active\',password_hash=excluded.password_hash,salt=excluded.salt,invite_hash=NULL,updated_at=excluded.updated_at WHERE radar_users.status!=\'active\'').bind(email,passwordHash,salt,now,now),
            env.DB.prepare('DELETE FROM radar_sessions WHERE email=? AND EXISTS(SELECT 1 FROM radar_users WHERE email=? AND salt=?)').bind(email,email,salt),env.DB.prepare('DELETE FROM radar_invites WHERE email=? AND EXISTS(SELECT 1 FROM radar_users WHERE email=? AND salt=?)').bind(email,email,salt),
            env.DB.prepare(`INSERT OR IGNORE INTO radar_contact_profiles(email,full_name,phone)
              SELECT email,name,phone FROM radar_access_requests WHERE email=? AND phone IS NOT NULL
              AND EXISTS(SELECT 1 FROM radar_users WHERE email=? AND salt=?)`).bind(email,email,salt),
            env.DB.prepare('DELETE FROM radar_access_requests WHERE email=? AND EXISTS(SELECT 1 FROM radar_users WHERE email=? AND status=\'active\')').bind(email,email)
          ]);
          if(granted[0].meta.changes!==1)return {response:accessJson({ok:true,email,mode:'existing',loginUrl:url.origin+'/login'})};
          return {response:accessJson({ok:true,email,mode:'default',defaultPassword:'123456',loginUrl:url.origin+'/login'})};
        }
        if(path==='/auth/admin/invite'){
          const token=accessRandom(),hash=await accessDigest(token),now=Date.now(),expiresAt=now+86400000;
          await env.DB.batch([
            env.DB.prepare('INSERT INTO radar_users(email,role,status,invite_hash,created_at,updated_at) VALUES(?,\'viewer\',\'invited\',?,?,?) ON CONFLICT(email) DO UPDATE SET status=\'invited\',password_hash=NULL,salt=NULL,invite_hash=excluded.invite_hash,updated_at=excluded.updated_at').bind(email,hash,now,now),
            env.DB.prepare('DELETE FROM radar_sessions WHERE email=?').bind(email),env.DB.prepare('DELETE FROM radar_invites WHERE email=?').bind(email),
            env.DB.prepare('INSERT INTO radar_invites(token_hash,email,expires_at) VALUES(?,?,?)').bind(hash,email,expiresAt),
            env.DB.prepare(`INSERT OR IGNORE INTO radar_contact_profiles(email,full_name,phone)
              SELECT email,name,phone FROM radar_access_requests WHERE email=? AND phone IS NOT NULL`).bind(email),
            env.DB.prepare('DELETE FROM radar_access_requests WHERE email=?').bind(email)
          ]);
          return {response:accessJson({ok:true,email,expiresAt,link:url.origin+'/activate#token='+token+'&email='+encodeURIComponent(email)})};
        }
        if(path==='/auth/admin/revoke'){
          await env.DB.batch([env.DB.prepare('UPDATE radar_users SET status=\'revoked\',password_hash=NULL,salt=NULL,invite_hash=NULL,updated_at=? WHERE email=?').bind(Date.now(),email),env.DB.prepare('DELETE FROM radar_sessions WHERE email=?').bind(email),env.DB.prepare('DELETE FROM radar_invites WHERE email=?').bind(email)]);
          return {response:accessJson({ok:true})};
        }
      }
      return {response:accessJson({error:'Không tìm thấy thao tác.'},404)};
    }
    if(request.method!=='GET')return {response:accessJson({error:'Method not allowed'},405)};
    if(path==='/auth/setup-check'){
      if(!await accessOwnerSetup(request,env))accessFail('Không có quyền kiểm tra khởi tạo.',403);
      await accessHash('runtime-probe-not-a-user-password',accessRandom(),env.RADAR_ACCESS_PEPPER);
      return {response:accessJson({ready:true})};
    }
    if(path==='/auth/me')return {response:accessJson({user:session?{email:session.email,role:session.role}:null,profile:session?await accessProfile(env.DB,session.email):null,csrf:session?.csrf||null,setupAvailable:await accessOwnerSetup(request,env)})};
    if(path==='/auth/admin/requests'){
      if(!session)accessFail('Vui lòng đăng nhập.',401);
      if(session.role!=='admin'||session.email!==ACCESS_ADMIN)accessFail('Không có quyền quản trị.',403);
      const requests=await env.DB.prepare(`
        SELECT email, name, unit, phone, requested_at AS requestedAt
        FROM radar_access_requests
        ORDER BY requested_at DESC, email
      `).all();
      return {response:accessJson({requests:requests.results})};
    }
    if(path==='/auth/admin/users'){
      if(!session)accessFail('Vui lòng đăng nhập.',401);if(session.role!=='admin'||session.email!==ACCESS_ADMIN)accessFail('Không có quyền quản trị.',403);
      const list=await env.DB.prepare('SELECT email,role,status,created_at,updated_at FROM radar_users ORDER BY role,email').all();return {response:accessJson({users:list.results})};
    }
    if(['/login','/activate','/setup','/account','/admin'].includes(path)){
      if((path==='/account'||path==='/admin')&&!session)return {response:new Response(null,{status:303,headers:accessHeaders({Location:'/login'})})};
      if(path==='/admin'&&(session.role!=='admin'||session.email!==ACCESS_ADMIN))accessFail('Không có quyền quản trị.',403);
      return {response:new Response(html,{headers:accessHeaders({'Content-Type':'text/html; charset=utf-8'})})};
    }
    if(!session){
      if(path==='/')return {response:new Response(null,{status:303,headers:accessHeaders({Location:'/login'})})};
      return {response:accessJson({error:'Vui lòng đăng nhập bằng email đã được cấp quyền.'},401)};
    }
    return {user:{email:session.email,role:session.role,...(path==='/'?{profile:await accessProfile(env.DB,session.email)}:{})}};
  }catch(e){return {response:accessJson({error:e.status?e.message:'Không xử lý được đăng nhập. Vui lòng thử lại sau.'},e.status||503)}}
}
export function accessAppHeader(user){
  const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const name=String(user.profile?.name||'').trim().split(/\s+/).slice(-2).join(' ');
  const links=user.role==='admin'?'<a href="/admin">Quản trị Radar</a><a href="/admin#history">Lịch sử quét giá</a>':'';
  return '<div id="radar-account" data-contact-name="'+escapeHtml(name)+'" data-contact-phone="'+escapeHtml(user.profile?.phone)+'" style="padding:12px 18px;background:#e9f0fb;display:flex;gap:14px;flex-wrap:wrap;font:14px system-ui"><span>Đã đăng nhập: '+escapeHtml(user.email)+'</span><a href="/account">Tài khoản / Đăng xuất</a>'+links+'</div>';
}
