import {registrationFixture} from './registration-fixture.mjs';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createDatabaseRuntime} from './database-runtime.mjs';
import {handleAPI} from '../server/api.mjs';
const runtime=await createDatabaseRuntime();
try{
 const db=await runtime.getD1Database('DB');for(const f of (await readdir(new URL('../drizzle/',import.meta.url))).filter(x=>x.endsWith('.sql')).sort())for(const sql of (await readFile(new URL('../drizzle/'+f,import.meta.url),'utf8')).split('--> statement-breakpoint').filter(x=>x.trim()))await db.prepare(sql).run();
 const password='Management-QA-1234',A={},B={},M={};
 async function call(path,jar,data,method=data===undefined?'GET':'POST',env={IDENTITY_MODE:'local'},origin='http://localhost:4173'){
  if(path==='auth/register')data=await registrationFixture(db,data);
  const r=await handleAPI(new Request(origin+'/api/'+path,{method,headers:{origin,'content-type':'application/json',...(jar?.cookie?{cookie:jar.cookie}:{})},...(data===undefined?{}:{body:JSON.stringify(data)})}),db,env);if(jar&&r.headers.get('set-cookie'))jar.cookie=r.headers.get('set-cookie').split(';')[0];return {status:r.status,data:await r.json()};
 }
 for(const [jar,username] of [[A,'manage_a'],[B,'manage_b'],[M,'manage_mod']]){const r=await call('auth/register',jar,{username,name:username,password,passwordConfirmation:password,staff:1});assert.equal(r.status,201);jar.id=r.data.me.id;assert.equal(r.data.me.staff,false)}
 await db.prepare('DELETE FROM phone_identities').run();
 await db.prepare('UPDATE accounts SET staff=1 WHERE id=?').bind(M.id).run();
 assert.equal((await call('admin',A)).status,403);
 assert.equal((await call('admin?tab=overview',null)).status,401);
 assert.equal((await call('admin/user?id='+A.id,A)).status,403);
 const overview=(await call('admin?tab=overview',M)).data;assert.equal(overview.stats.users,3);assert.equal(overview.stats.posts,0);assert.equal(overview.me.id,M.id);
 let detail=(await call('admin/user?id='+A.id,M)).data;assert.equal(detail.profile.username,'manage_a');assert.equal(detail.profile.password_hash,undefined);assert.equal(detail.profile.identity_id,undefined);assert.ok(detail.sessions.every(s=>!s.token_hash&&!s.id));
 assert.equal((await call('admin?tab=accounts&q=manage_a',M)).data.items.length,1);
 assert.equal((await call('admin?tab=accounts&q=%25',M)).data.items.length,0);
 assert.equal((await call('admin?tab=accounts&q='+encodeURIComponent("' OR 1=1 --"),M)).data.items.length,0);

 assert.equal((await call('comments',A,{postId:'b-writing',text:'尚未核验'})).data.code,'VERIFICATION_REQUIRED');
 const send=(jar,phone)=>call('identity/send',jar,{phone,currentPassword:password,consent:true});
 let r=await send(A,'13800000001');assert.equal(r.status,200);const code=r.data.testCode;assert.match(code,/^\d{6}$/);
 assert.equal((await send(A,'13800000001')).status,429);
 assert.equal((await call('identity/verify',A,{code:'xxxxxx'})).status,400);
 assert.equal((await call('identity/verify',A,{code:code==='000000'?'000001':'000000'})).status,400);
 assert.equal((await call('identity/verify',A,{code})).status,200);
 assert.equal((await call('identity/verify',A,{code})).status,400);
 assert.equal((await send(B,'13800000001')).status,409);
 r=await send(B,'13800000002');assert.equal((await call('identity/verify',B,{code:r.data.testCode})).status,200);
 assert.equal((await call('identity',A,undefined,'GET',{},'https://intello.test')).data.mode,'disabled');
 assert.equal((await call('identity/send',A,{phone:'13800000003',currentPassword:password,consent:true},'POST',{IDENTITY_MODE:'local'},'https://intello.test')).status,503);
 assert.equal((await call('comments',A,{postId:'b-writing',text:'不能在正式环境使用测试认证'},'POST',{},'https://intello.test')).status,403);
 let state=(await call('bootstrap',A)).data;assert.equal(state.me.identity.mode,'local');assert.ok(!JSON.stringify(state.people).includes('13800000001'));assert.ok(state.people.every(p=>!('identity' in p)&&!('staff' in p)));
 assert.ok(!(await db.prepare('SELECT * FROM phone_identities WHERE user_id=?').bind(A.id).first()).phone);
 r=await call('posts',A,{role:'builder',title:'等待审核的创作',topic:'文本创作',description:'描述',chat:'真实提示词',result:'结果',aiGenerated:true});assert.equal(r.status,201);const postId=r.data.publishedPostId;assert.equal(r.data.balance,280);assert.equal((await call('admin?tab=pending&q='+encodeURIComponent('等待审核')+'&kind=post',M)).data.items[0].target_id,postId);assert.equal((await call('admin?tab=pending&kind=comment',M)).data.items.length,0);assert.equal(r.data.posts.find(p=>p.id===postId).moderationStatus,'pending');assert.ok(!(await call('bootstrap',B)).data.posts.some(p=>p.id===postId));assert.ok(!(await call('bootstrap',null)).data.posts.some(p=>p.id===postId));
 const review=(kind,targetId,status='published')=>call('admin/review',M,{kind,targetId,status,reason:'已人工核实内容'});
 assert.equal((await call('admin/review',A,{kind:'post',targetId:postId,status:'published',reason:'伪造审核'})).status,403);
 await Promise.all([review('post',postId),review('post',postId)]);state=(await call('bootstrap',A)).data;assert.equal(state.balance,300);assert.equal(state.posts.find(p=>p.id===postId).aiLabel,'declared');assert.ok((await call('bootstrap',B)).data.posts.some(p=>p.id===postId));
 r=await call('comments',B,{postId,text:'待审核评论',aiGenerated:true});assert.equal(r.status,201);const cid=r.data.comments[postId][0].id;assert.ok(!(await call('bootstrap',A)).data.comments[postId]);assert.equal((await call('comments',A,{postId,text:'不能回复待审核评论',parentId:cid})).status,404);await review('comment',cid);
 r=await call('comments',A,{postId,text:'回复已通过评论',parentId:cid});assert.equal(r.status,201);const rid=r.data.comments[postId].find(c=>c.parentId===cid).id;await review('comment',rid);
 r=await call('reports',B,{kind:'post',targetId:postId,reason:'侵犯版权',detail:'测试来源凭证'});assert.equal(r.status,200);assert.equal((await call('reports',B,{kind:'post',targetId:postId,reason:'重复举报'})).status,409);
 const reports=(await call('admin?tab=reports',M)).data.items;assert.equal(reports.length,1);assert.ok(reports[0].evidence.includes('真实提示词'));assert.equal((await call('my-management',A)).data.reports.length,0);
 await review('post',postId,'removed');assert.ok(!(await call('bootstrap',B)).data.posts.some(p=>p.id===postId));assert.equal((await call('saved',B,{postId,enabled:true})).status,404);
 assert.equal((await call('appeals',B,{kind:'post',targetId:postId,text:'不能申诉他人作品'})).status,403);assert.equal((await call('appeals',A,{kind:'post',targetId:postId,text:'请求重新核查版权来源'})).status,200);
 const appeal=(await call('admin?tab=appeals',M)).data.items[0];await review('post',postId);assert.equal((await call('bootstrap',A)).data.balance,300);
 assert.equal((await call('admin/resolve',M,{type:'appeal',id:appeal.id,response:'已复核并恢复内容'})).status,200);assert.equal((await call('my-management',A)).data.appeals[0].response,'已复核并恢复内容');
 await call('admin/resolve',M,{type:'report',id:reports[0].id,response:'已核查来源，处理完成'});assert.equal((await call('my-management',B)).data.reports[0].status,'closed');assert.equal((await call('admin?tab=reports&status=open',M)).data.items.length,0);assert.equal((await call('admin?tab=reports&status=closed',M)).data.items.length,1);
 assert.equal((await call('admin/restriction',M,{targetId:M.id,restricted:true,reason:'不能限制自己'})).status,400);
 assert.equal((await call('admin/restriction',M,{targetId:A.id,restricted:true,reason:'测试违规限制'})).status,200);assert.equal((await call('comments',A,{postId,text:'已被限制'})).status,403);assert.equal((await call('identity/verify',A,{code})).status,403);
 assert.equal((await call('appeals',A,{kind:'account',targetId:A.id,text:'请求复核账号限制'})).status,200);assert.equal((await call('account/export',A)).status,200);
 await call('admin/restriction',M,{targetId:A.id,restricted:false,reason:'已复核，恢复发布'});assert.equal((await call('bootstrap',A)).data.me.bannedReason,'');assert.ok((await call('admin?tab=audit',M)).data.items.length>=8);
 await db.prepare('UPDATE phone_challenges SET sent_at=0 WHERE user_id=?').bind(A.id).run();r=await send(A,'13800000003');await db.prepare('UPDATE phone_challenges SET expires_at=0 WHERE user_id=?').bind(A.id).run();assert.equal((await call('identity/verify',A,{code:r.data.testCode})).status,400);

 // Exercise the real SMS branch without sending a paid message.
 const P={},config={IDENTITY_MODE:'sms',SMS_PROVIDER:'aliyun',IDENTITY_HASH_SECRET:'a'.repeat(48),ALIYUN_ACCESS_KEY_ID:'test-key-id',ALIYUN_ACCESS_KEY_SECRET:'test-key-secret',ALIYUN_SMS_SIGN_NAME:'intellO',ALIYUN_SMS_TEMPLATE_CODE:'SMS_TEST'};
 await call('auth/register',P,{username:'prod_phone',name:'生产分支测试',password,passwordConfirmation:password});
 const originalFetch=globalThis.fetch;let captured;
 try{
  globalThis.fetch=async(url,options)=>{captured={url,options};return new Response(JSON.stringify({Code:'OK'}),{status:200})};
  r=await call('identity/send',P,{phone:'13800000008',currentPassword:password,consent:true},'POST',config,'https://intello.test');assert.equal(r.status,200);assert.equal(r.data.testCode,undefined);
  const sms=new URL(captured.url);assert.equal(sms.hostname,'dysmsapi.aliyuncs.com');assert.equal(sms.searchParams.get('PhoneNumbers'),'13800000008');assert.match(captured.options.headers.authorization,/^ACS3-HMAC-SHA256/);assert.ok(!JSON.stringify(r.data).includes('13800000008'));
  const realCode=JSON.parse(sms.searchParams.get('TemplateParam')).code;
  r=await call('identity/verify',P,{code:realCode},'POST',config,'https://intello.test');assert.equal(r.status,200);assert.equal(r.data.identity.mode,'sms');assert.equal((await call('comments',P,{postId:'b-writing',text:'正式短信分支已核验'},'POST',config,'https://intello.test')).status,201);
  await db.prepare('UPDATE phone_challenges SET sent_at=0 WHERE user_id=?').bind(P.id||r.data.me?.id||'').run();
  globalThis.fetch=async()=>new Response(JSON.stringify({Code:'SignatureDoesNotMatch'}),{status:200});
  const pId=(await call('bootstrap',P)).data.me.id;await db.prepare('DELETE FROM phone_challenges WHERE user_id=?').bind(pId).run();
  r=await call('identity/send',P,{phone:'13800000009',currentPassword:password,consent:true},'POST',config,'https://intello.test');assert.equal(r.status,502);assert.equal(await db.prepare('SELECT user_id FROM phone_challenges WHERE user_id=?').bind(pId).first(),null);
 }finally{globalThis.fetch=originalFetch}
 console.log('PASS: local verification, production isolation, code expiry/replay/cooldown, unique phone and privacy, identity gates, pending visibility, moderator access, concurrent idempotent rewards, threaded comment moderation, reports, takedown/restore, appeals, restrictions and audit trail.');
}finally{await runtime.dispose()}
