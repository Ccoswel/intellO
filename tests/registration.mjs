import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createDatabaseRuntime} from './database-runtime.mjs';
import {handleAPI} from '../server/api.mjs';
import {digest} from '../server/auth.mjs';
const runtime=await createDatabaseRuntime();
const originalFetch=globalThis.fetch;
try{
 const db=await runtime.getD1Database('DB');for(const f of (await readdir(new URL('../drizzle/',import.meta.url))).filter(x=>x.endsWith('.sql')).sort())for(const sql of (await readFile(new URL('../drizzle/'+f,import.meta.url),'utf8')).split('--> statement-breakpoint').filter(x=>x.trim()))await db.prepare(sql).run();
 const config={IDENTITY_MODE:'sms',SMS_PROVIDER:'aliyun-pnvs',IDENTITY_HASH_SECRET:'test-phone-hmac-secret-'.repeat(3),ALIYUN_ACCESS_KEY_ID:'test-pnvs-key',ALIYUN_ACCESS_KEY_SECRET:'test-pnvs-secret',ALIYUN_PNVS_SIGN_NAME:'恒创联众',ALIYUN_PNVS_TEMPLATE_CODE:'100001'};
 const password='Registration-Test-1234',requests=[];let verifyResult='UNKNOWN',success=true;
 globalThis.fetch=async(url,options)=>{const u=new URL(url),action=options.headers['x-acs-action'];requests.push({u,options,action});assert.equal(u.hostname,'dypnsapi.aliyuncs.com');assert.match(options.headers.authorization,/ACS3-HMAC-SHA256/);return new Response(JSON.stringify(action==='SendSmsVerifyCode'?{Code:'OK',Success:true,Model:{BizId:'test-biz',VerifyCode:'NEVER-RETURN-TO-BROWSER'}}:{Code:'OK',Success:success,Model:{VerifyResult:verifyResult}}),{status:200})};
 async function call(path,jar,data,env=config,origin='https://intello.test'){
  const r=await handleAPI(new Request(origin+'/api/'+path,{method:data===undefined?'GET':'POST',headers:{origin,'content-type':'application/json',...(jar?.cookie?{cookie:jar.cookie}:{})},...(data===undefined?{}:{body:JSON.stringify(data)})}),db,env);const cookie=r.headers.get('set-cookie');if(jar&&cookie)jar.cookie=cookie.split(';')[0];return {status:r.status,data:await r.json(),cookie};
 }
 const credentials=(username,phone,challengeId)=>({username,name:username,password,passwordConfirmation:password,phone,code:'123456',challengeId,consent:true});
 const send=(phone)=>call('auth/register/send-code',null,{phone,consent:true});
 const A={},phone='13800000011';
 let r=await call('auth/register',A,{username:'no_phone',name:'未核验',password,passwordConfirmation:password});assert.equal(r.status,400);assert.equal((await db.prepare('SELECT COUNT(*) n FROM accounts').first()).n,0);
 assert.equal((await call('auth/register/send-code',null,{phone,consent:false})).status,400);
 assert.equal((await call('auth/register/send-code',null,{phone:'abc',consent:true})).status,400);
 r=await send(phone);assert.equal(r.status,200);assert.equal(r.data.testCode,undefined);assert.ok(!JSON.stringify(r.data).includes('NEVER-RETURN'));const token=r.data.challengeId;assert.match(token,/^[a-f0-9]{64}$/);
 const sent=requests[0];assert.equal(sent.action,'SendSmsVerifyCode');assert.equal(sent.u.searchParams.get('SignName'),'恒创联众');assert.equal(sent.u.searchParams.get('TemplateCode'),'100001');assert.deepEqual(JSON.parse(sent.u.searchParams.get('TemplateParam')),{code:'##code##',min:'5'});assert.equal(sent.u.searchParams.get('ReturnVerifyCode'),'false');assert.equal(sent.u.searchParams.get('CodeLength'),'6');assert.equal(sent.u.searchParams.get('AutoRetry'),'0');
 assert.equal((await send(phone)).status,429);
 const payload=credentials('pnvs_first',phone,token);
 r=await call('auth/register',A,payload);assert.equal(r.status,400);assert.equal(r.cookie,null);assert.equal((await db.prepare('SELECT COUNT(*) n FROM accounts').first()).n,0);
 const checked=requests.at(-1);assert.equal(checked.action,'CheckSmsVerifyCode');assert.equal(checked.u.searchParams.get('SchemeName'),sent.u.searchParams.get('SchemeName'));assert.equal(checked.u.searchParams.get('OutId'),sent.u.searchParams.get('OutId'));
 verifyResult='PASS';success=false;assert.equal((await call('auth/register',A,payload)).status,400);success=true;
 assert.equal((await call('auth/register',A,{...payload,phone:'13800000012'})).status,400);
 r=await call('auth/register',A,{...payload,staff:1,balance:99999,verified:true});assert.equal(r.status,201);const aid=r.data.me.id;assert.equal(r.data.me.staff,false);assert.equal(r.data.balance,280);assert.equal(r.data.me.identity.mode,'sms');assert.equal(r.data.me.identity.masked,'138****0011');assert.ok(!JSON.stringify(r.data).includes(phone));
 const proof=await db.prepare('SELECT * FROM registration_challenges WHERE consumed_by=?').bind(aid).first();assert.notEqual(proof.id,token);assert.equal(proof.code_hash,'');assert.ok(!JSON.stringify(proof).includes(phone));
 await call('auth/logout',A,{});const count=requests.length;r=await call('auth/login',A,{username:'PNVS_FIRST',password});assert.equal(r.status,200);assert.equal(requests.length,count);assert.equal((await send(phone)).status,409);await call('auth/logout',A,{});
 assert.equal((await call('auth/register',{}, {...payload,username:'replay_account'})).status,400);
 assert.equal((await call('auth/register',{}, {...payload,username:'no_challenge',challengeId:undefined})).status,400);
 // Five failed checks lock a challenge; a provider PASS must not bypass the local cap.
 const phone2='13800000022';r=await send(phone2);const second=r.data.challengeId;verifyResult='UNKNOWN';for(let i=0;i<5;i++)assert.equal((await call('auth/register',{},credentials('bad_code',phone2,second))).status,400);verifyResult='PASS';const before=requests.length;assert.equal((await call('auth/register',{},credentials('bad_code',phone2,second))).status,400);assert.equal(requests.length,before);
 // Expiry and re-sending invalidate old proof.
 const phone3='13800000033';r=await send(phone3);const expired=r.data.challengeId;await db.prepare('UPDATE registration_challenges SET expires_at=0,sent_at=0 WHERE id=?').bind(await digest(expired)).run();assert.equal((await call('auth/register',{},credentials('expired_user',phone3,expired))).status,400);
 r=await send(phone3);const current=r.data.challengeId;assert.notEqual(current,expired);assert.equal((await call('auth/register',{},credentials('old_code_user',phone3,expired))).status,400);
 // Concurrent claims must create exactly one account and welcome credit.
 const claims=await Promise.all([call('auth/register',{},credentials('concurrent_a',phone3,current)),call('auth/register',{},credentials('concurrent_b',phone3,current))]);assert.equal(claims.filter(r=>r.status===201).length,1);assert.equal((await db.prepare('SELECT COUNT(*) n FROM accounts').first()).n,2);assert.equal((await db.prepare('SELECT COUNT(*) n FROM ledger WHERE amount=280').first()).n,2);
 // Local test OTPs can never create accounts in SMS mode.
 const local={IDENTITY_MODE:'local'},localOrigin='http://localhost:4173',phone4='13800000044';r=await call('auth/register/send-code',null,{phone:phone4,consent:true},local,localOrigin);assert.match(r.data.testCode,/^\d{6}$/);const localPayload={...credentials('local_only',phone4,r.data.challengeId),code:r.data.testCode};assert.equal((await call('auth/register',{},localPayload,config,localOrigin)).status,400);assert.equal((await call('auth/register',{},localPayload,local,localOrigin)).status,201);
 const parallel=await Promise.all([send('13800000055'),send('13800000055')]);assert.equal(parallel.filter(r=>r.status===200).length,1);assert.equal(parallel.filter(r=>r.status===429).length,1);
 console.log('PASS: PNVS automatic OTP generation and strict PASS verification, registration requires phone/consent/challenge, no code/phone leaks, expiry/attempt caps/replay/resend isolation, atomic concurrent registration, single welcome credit, local/production isolation, password-only login. No live SMS sent.');
}finally{globalThis.fetch=originalFetch;await runtime.dispose()}
