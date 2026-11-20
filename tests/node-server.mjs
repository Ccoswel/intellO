import assert from 'node:assert/strict';
import {mkdtemp,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {request as httpRequest} from 'node:http';
import {spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {createNodeServer} from '../server/node-server.mjs';
import {digest} from '../server/auth.mjs';
const dir=await mkdtemp(join(tmpdir(),'intello-http-test-')),file=join(dir,'test.sqlite');
const env={NODE_ENV:'production',PUBLIC_ORIGIN:'https://ccoswel.test',TRUST_PROXY:'true',DATABASE_PATH:file,IDENTITY_MODE:'sms',SMS_PROVIDER:'aliyun-pnvs',IDENTITY_HASH_SECRET:'test-secret-'.repeat(5),ALIYUN_ACCESS_KEY_ID:'test-key',ALIYUN_ACCESS_KEY_SECRET:'test-secret',ALIYUN_PNVS_SIGN_NAME:'恒创联众',ALIYUN_PNVS_TEMPLATE_CODE:'100001'};
assert.throws(()=>createNodeServer({...env,IDENTITY_MODE:'local'}),/不能开启本地验证码/);
assert.throws(()=>createNodeServer({...env,PUBLIC_ORIGIN:'http://ccoswel.test'}),/HTTPS/);
let app=createNodeServer(env),base,jar='';const originalFetch=globalThis.fetch;
function httpFetch(url,options={}){return new Promise((accept,reject)=>{const req=httpRequest(url,{method:options.method||'GET',headers:options.headers},res=>{const chunks=[];res.on('data',v=>chunks.push(v));res.on('end',()=>{const headers=new Headers();for(const [k,v]of Object.entries(res.headers))if(v!==undefined)for(const item of Array.isArray(v)?v:[v])headers.append(k,item);const body=Buffer.concat(chunks);accept(new Response(body.length?body:null,{status:res.statusCode,headers}))})});req.on('error',reject);req.end(options.body)})}
const start=async()=>{await new Promise(r=>app.server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+app.server.address().port};
const stop=async()=>{await new Promise((r,j)=>app.server.close(e=>e?j(e):r()));app.database.close()};
try{
 await start();
 globalThis.fetch=async(url,options)=>{if(String(url).startsWith('https://dypnsapi.aliyuncs.com')){const u=new URL(url);return new Response(JSON.stringify({Code:'OK',Success:true,Model:{VerifyResult:u.searchParams.get('VerifyCode')==='123456'?'PASS':'UNKNOWN'}}))}return originalFetch(url,options)};
 async function call(path,data,extra={}){const r=await httpFetch(base+path,{method:data===undefined?'GET':'POST',headers:{host:'ccoswel.test',origin:env.PUBLIC_ORIGIN,'x-real-ip':'198.51.100.7','cf-connecting-ip':'203.0.113.88',...(jar?{cookie:jar}:{}),...(data===undefined?{}:{'content-type':'application/json'}),...extra},...(data===undefined?{}:{body:JSON.stringify(data)})});if(r.headers.get('set-cookie'))jar=r.headers.get('set-cookie').split(';')[0];return r}
 let r=await call('/healthz');assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true});
 r=await call('/admin');assert.equal(r.status,200);assert.equal(r.headers.get('x-frame-options'),'DENY');assert.match(await r.text(),/admin-login|admin-layout/);
 for(const path of ['/.dev.vars','/data/intello.sqlite','/server/api.mjs','/drizzle/0000_salty_kate_bishop.sql','/%2e%2e/.dev.vars'])assert.equal((await call(path)).status,404,path);
 r=await call('/admin.js');const tag=r.headers.get('etag');assert.match(r.headers.get('content-type'),/javascript/);assert.equal((await call('/admin.js',undefined,{'if-none-match':tag})).status,304);
 assert.equal((await call('/api/admin?tab=overview')).status,401);
 r=await call('/api/auth/register/send-code',{phone:'13800000001',consent:true});assert.equal(r.status,200);const proof=await r.json();assert.equal(proof.testCode,undefined);
 const password='Server-Account-Test-1234';r=await call('/api/auth/register',{phone:'13800000001',code:'123456',challengeId:proof.challengeId,consent:true,username:'server_user',name:'服务器用户',password,passwordConfirmation:password});assert.equal(r.status,201);assert.match(r.headers.get('set-cookie'),/Secure/);assert.match(r.headers.get('set-cookie'),/HttpOnly/);const state=await r.json(),id=state.me.id;assert.equal(state.me.identity.mode,'sms');
 const trustedKey=await digest('register:198.51.100.7:'),spoofedKey=await digest('register:203.0.113.88:');assert.ok(await app.database.prepare('SELECT id FROM auth_attempts WHERE id=?').bind(trustedKey).first());assert.equal(await app.database.prepare('SELECT id FROM auth_attempts WHERE id=?').bind(spoofedKey).first(),null);
 assert.equal((await call('/api/admin?tab=overview')).status,403);assert.equal((await call('/api/account',{name:'伪造来源'},{origin:'https://other.test'})).status,403);
 r=await call('/api/posts',{role:'builder',title:'普通服务器发帖',topic:'效率工具',description:'任务',chat:'输入',result:'结果',aiGenerated:true});assert.equal(r.status,201);const postId=(await r.json()).publishedPostId;
 await app.database.prepare('UPDATE accounts SET staff=1 WHERE id=?').bind(id).run();r=await call('/api/admin/review',{kind:'post',targetId:postId,status:'published',reason:'服务器运行验证'});assert.equal(r.status,200);assert.equal((await (await call('/api/bootstrap')).json()).balance,300);
 await call('/api/admin/review',{kind:'post',targetId:postId,status:'removed',reason:'下架验证'});await call('/api/admin/review',{kind:'post',targetId:postId,status:'published',reason:'恢复验证'});assert.equal((await (await call('/api/bootstrap')).json()).balance,300);
 await assert.rejects(app.database.batch([app.database.prepare('UPDATE accounts SET balance=balance+100 WHERE id=?').bind(id),app.database.prepare('INSERT INTO ledger(id,user_id,amount,title,created_at) VALUES(?,?,?,?,?)').bind('bad-ledger','missing-user',100,'回滚验证',Date.now())]));assert.equal((await app.database.prepare('SELECT balance FROM accounts WHERE id=?').bind(id).first()).balance,300);
 r=await httpFetch(base+'/api/auth/login',{method:'POST',headers:{host:'ccoswel.test',origin:env.PUBLIC_ORIGIN,'content-type':'application/json'},body:'x'.repeat(250001)});assert.equal(r.status,413);
 assert.equal((await call('/',undefined,{host:'other.test'})).status,421);
 const result=spawnSync(process.execPath,['scripts/backup-data.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,DATABASE_PATH:file,BACKUP_DIR:join(dir,'backups')},encoding:'utf8'});assert.equal(result.status,0,result.stderr);const backupName=(await readdir(join(dir,'backups')))[0],backup=new DatabaseSync(join(dir,'backups',backupName),{readOnly:true});assert.equal(backup.prepare('SELECT COUNT(*) n FROM accounts').get().n,1);assert.equal(backup.prepare('PRAGMA integrity_check').get().integrity_check,'ok');backup.close();
 await stop();app=createNodeServer(env);await start();r=await call('/api/bootstrap');assert.equal((await r.json()).me.id,id);assert.equal((await app.database.prepare('SELECT COUNT(*) n FROM _intello_migrations').first()).n,6);
 console.log('PASS: standalone HTTP server, real SQLite migrations/restart persistence, atomic rollback/rewards, PNVS registration (mocked), Secure cookies, admin auth/CSP, private file denial, spoofed IP rejection, Host/Origin/body limits, static caching and live database backup.');
}finally{globalThis.fetch=originalFetch;await stop();await rm(dir,{recursive:true,force:true})}
