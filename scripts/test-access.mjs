import assert from 'node:assert/strict';
import {accessGate,accessDigest,ACCESS_ADMIN} from '../worker/access.mjs';
import {localAccessDB} from './local-access-db.mjs';
const DB=localAccessDB(),env={DB,ACCESS_SETUP_ALLOWED:'1',RADAR_ACCESS_PEPPER:'unit-test-pepper-not-a-real-production-secret'},base='https://radar.test';
const password='Example-only-pass-1234';
async function call(path,{method='GET',body,cookie,csrf,owner=false,origin=base,ip='unit-test-ip'}={}){
 const r=await accessGate(new Request(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(method==='POST'?{Origin:origin}:{}),...(cookie?{Cookie:cookie}:{}),...(csrf?{'X-Radar-CSRF':csrf}:{}),...(owner?{'oai-authenticated-user-email':ACCESS_ADMIN}:{}),'CF-Connecting-IP':ip},...(body?{body:JSON.stringify(body)}:{})}),env,'<html>auth portal</html>');
 if(!r.response)return {status:200,user:r.user};const response=r.response;let json;try{json=await response.clone().json()}catch{}return {status:response.status,json,cookie:response.headers.get('set-cookie')?.split(';')[0],rawCookie:response.headers.get('set-cookie'),location:response.headers.get('location')};
}
try{
 for(const route of ['/api/config','/api/catalog?sector=dtdd','/product-image?url=https://cdn.tgdd.vn/test.jpg','/download/radar-windows.zip'])assert.equal((await call(route)).status,401);
 assert.equal((await call('/')).location,'/login');
 assert.equal((await call('/auth/setup',{method:'POST',body:{password}})).status,403);
 assert.equal((await call('/auth/setup',{method:'POST',body:{password},owner:true,origin:'https://attacker.test'})).status,403);
 const setup=await call('/auth/setup',{method:'POST',body:{password},owner:true});assert.equal(setup.status,200);assert(setup.rawCookie.includes('HttpOnly; Secure; SameSite=Strict'));let admin=setup.cookie;
 assert.equal((await call('/auth/setup',{method:'POST',body:{password:'different-secret-123'},owner:true})).status,403);
 const adminMe=(await call('/auth/me',{cookie:admin})).json;assert.equal(adminMe.user.role,'admin');const csrf=adminMe.csrf;
 assert.equal((await call('/auth/admin/invite',{method:'POST',cookie:admin,body:{email:'alice@example.com'}})).status,403);
 const invitation=await call('/auth/admin/invite',{method:'POST',cookie:admin,csrf,body:{email:'ALICE@example.com',role:'admin'}});assert.equal(invitation.status,200);
 const fragment=new URL(invitation.json.link).hash,token=new URLSearchParams(fragment.slice(1)).get('token');assert(!new URL(invitation.json.link).search);assert.equal(invitation.json.email,'alice@example.com');
 assert.equal((await call('/auth/login',{method:'POST',body:{email:'alice@example.com',password}})).status,401);
 const activated=await call('/auth/activate',{method:'POST',body:{token,password}});assert.equal(activated.status,200);const viewer=activated.cookie;
 assert.equal((await call('/auth/activate',{method:'POST',body:{token,password}})).status,400);
 const viewerMe=(await call('/auth/me',{cookie:viewer})).json;assert.equal(viewerMe.user.role,'viewer');assert.equal((await call('/api/config',{cookie:viewer})).user.email,'alice@example.com');
 assert.equal((await call('/auth/admin/users',{cookie:viewer})).status,403);
 assert.equal((await call('/auth/admin/invite',{method:'POST',cookie:viewer,csrf:viewerMe.csrf,body:{email:'other@example.com'}})).status,403);
 // New grants log in immediately using the configured default password.
 const granted=await call('/auth/admin/grant',{method:'POST',cookie:admin,csrf,body:{email:'NEW@example.com'}});assert.equal(granted.status,200);assert.equal(granted.json.mode,'default');assert.equal(granted.json.defaultPassword,'123456');
 const freshLogin=await call('/auth/login',{method:'POST',body:{email:'new@example.com',password:'123456'},ip:'new-user'});assert.equal(freshLogin.status,200);const freshMe=(await call('/auth/me',{cookie:freshLogin.cookie})).json;
 assert.equal((await call('/auth/admin/grant',{method:'POST',cookie:freshLogin.cookie,csrf:freshMe.csrf,body:{email:'nobody@example.com'}})).status,403);
 assert.equal((await call('/auth/password',{method:'POST',cookie:freshLogin.cookie,csrf:freshMe.csrf,body:{currentPassword:'123456',password:''}})).status,400);
 const custom=await call('/auth/password',{method:'POST',cookie:freshLogin.cookie,csrf:freshMe.csrf,body:{currentPassword:'123456',password:'a'}});assert.equal(custom.status,200);assert.equal((await call('/api/config',{cookie:freshLogin.cookie})).status,401);
 assert.equal((await call('/auth/login',{method:'POST',body:{email:'new@example.com',password:'123456'},ip:'new-user'})).status,401);
 assert.equal((await call('/auth/login',{method:'POST',body:{email:'new@example.com',password:'a'},ip:'new-user'})).status,200);
 assert.equal((await call('/auth/admin/grant',{method:'POST',cookie:admin,csrf,body:{email:'new@example.com'}})).json.mode,'existing');
 assert.equal((await call('/auth/login',{method:'POST',body:{email:'new@example.com',password:'a'},ip:'new-user'})).status,200);
 assert.equal(DB.sqlite.prepare('SELECT status FROM radar_users WHERE email=?').get('new@example.com').status,'active');
 const users=(await call('/auth/admin/users',{cookie:admin})).json.users;assert.equal(users.length,3);assert(users.every(u=>!('password_hash' in u)&&!('salt' in u)));
 assert.equal((await call('/auth/admin/revoke',{method:'POST',cookie:admin,csrf,body:{email:ACCESS_ADMIN}})).status,400);
 assert.equal((await call('/auth/admin/revoke',{method:'POST',cookie:admin,csrf,body:{email:'alice@example.com'}})).status,200);
 assert.equal((await call('/api/config',{cookie:viewer})).status,401);assert.equal((await call('/auth/login',{method:'POST',body:{email:'alice@example.com',password}})).status,401);
 // A previously pending email can be granted the default password by the admin.
 const pending=await call('/auth/admin/invite',{method:'POST',cookie:admin,csrf,body:{email:'pending@example.com'}});const oldToken=new URLSearchParams(new URL(pending.json.link).hash.slice(1)).get('token');
 assert.equal((await call('/auth/admin/grant',{method:'POST',cookie:admin,csrf,body:{email:'pending@example.com'}})).json.mode,'default');
 assert.equal((await call('/auth/login',{method:'POST',body:{email:'pending@example.com',password:'123456'},ip:'pending-user'})).status,200);
 assert.equal((await call('/auth/activate',{method:'POST',body:{token:oldToken,password}})).status,400);
 const one=await call('/auth/admin/invite',{method:'POST',cookie:admin,csrf,body:{email:'bob@example.com'}}),two=await call('/auth/admin/invite',{method:'POST',cookie:admin,csrf,body:{email:'bob@example.com'}});
 const tokenOf=r=>new URLSearchParams(new URL(r.json.link).hash.slice(1)).get('token');
 assert.equal((await call('/auth/activate',{method:'POST',body:{token:tokenOf(one),password}})).status,400);
 DB.sqlite.prepare('UPDATE radar_invites SET expires_at=0 WHERE token_hash=?').run(await accessDigest(tokenOf(two)));
 assert.equal((await call('/auth/activate',{method:'POST',body:{token:tokenOf(two),password}})).status,400);
 const changed=await call('/auth/password',{method:'POST',cookie:admin,csrf,body:{currentPassword:password,password:'New-example-password-5678'}});assert.equal(changed.status,200);assert.equal((await call('/api/config',{cookie:admin})).status,401);admin=changed.cookie;
 assert.equal((await call('/auth/login',{method:'POST',body:{email:ACCESS_ADMIN,password}})).status,401);
 const login=await call('/auth/login',{method:'POST',body:{email:ACCESS_ADMIN,password:'New-example-password-5678'}});assert.equal(login.status,200);
 const me=(await call('/auth/me',{cookie:login.cookie})).json;assert.equal((await call('/auth/logout',{method:'POST',cookie:login.cookie,csrf:me.csrf,body:{}})).status,200);assert.equal((await call('/api/config',{cookie:login.cookie})).status,401);
 for(let i=0;i<12;i++)await call('/auth/login',{method:'POST',ip:'rate-ip',body:{email:'nobody@example.com',password}});
 assert.equal((await call('/auth/login',{method:'POST',ip:'rate-ip',body:{email:'nobody@example.com',password}})).status,429);
 console.log('Email allowlist, trusted bootstrap, invite activation/reuse/expiry, CSRF, admin boundaries, revoke, password/session rotation, logout and rate limits passed');
}finally{DB.close()}
