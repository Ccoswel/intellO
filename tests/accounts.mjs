import {registrationFixture} from './registration-fixture.mjs';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createDatabaseRuntime} from './database-runtime.mjs';
import {handleAPI} from '../server/api.mjs';
const runtime=await createDatabaseRuntime();
try{
const db=await runtime.getD1Database('DB');
for(const file of (await readdir(new URL('../drizzle/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort()){const sql=await readFile(new URL('../drizzle/'+file,import.meta.url),'utf8');for(const statement of sql.split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await db.prepare(statement).run()}
const PASSWORD='Local-Test-1234',NEW_PASSWORD='New-Local-Test-5678';
const A={},B={};
async function call(path,jar,data,method=data===undefined?'GET':'POST',origin='https://localhost'){if(path==='auth/register')data=await registrationFixture(db,data);const response=await handleAPI(new Request('https://localhost/api/'+path,{method,headers:{origin,'content-type':'application/json',...(jar?.cookie?{cookie:jar.cookie}:{})},...(data===undefined?{}:{body:JSON.stringify(data)})}),db,{IDENTITY_MODE:'local'});const setCookie=response.headers.get('set-cookie');if(jar&&setCookie)jar.cookie=setCookie.split(';')[0];const result={status:response.status,data:await response.json(),setCookie};
// Existing account regression scenarios operate after a moderator approves submissions.
if(response.status===201&&(path==='posts'||path==='comments')){
 const kind=path==='posts'?'post':'comment',targetId=kind==='post'?result.data.publishedPostId:result.data.comments[data.postId].find(c=>c.text===data.text&&c.author===result.data.me.id).id;
 const review=await call('admin/review',A,{kind,targetId,status:'published',reason:'回归测试审核'});assert.equal(review.status,200);const state=await call('bootstrap',jar);result.data={...state.data,...(kind==='post'?{publishedPostId:targetId}:{})};
}
return result}
const credentials=(username,name)=>({username,name,password:PASSWORD,passwordConfirmation:PASSWORD});
let r=await call('bootstrap',null);assert.equal(r.status,200);assert.equal(r.data.me,null);assert.equal(r.data.balance,0);
r=await call('posts',null,{role:'seller'});assert.equal(r.status,401);
const spoof=await handleAPI(new Request('https://intello.test/api/bootstrap',{headers:{'oai-authenticated-user-id':'forged','oai-authenticated-user-email':'forged@example.test'}}),db);assert.equal((await spoof.json()).me,null);
r=await call('auth/register',A,{...credentials('Alice_Test','Alice'),bio:'你好',balance:999999,id:'admin'});assert.equal(r.status,201);const aid=r.data.me.id;assert.equal(r.data.me.username,'alice_test');assert.equal(r.data.balance,280);assert.notEqual(aid,'admin');assert.equal(r.data.ledger.length,1);
r=await call('auth/register',A,credentials('another','Again'));assert.equal(r.status,409);
r=await call('auth/register',B,credentials('ALICE_TEST','Bob'));assert.equal(r.status,409);
r=await call('auth/register',B,credentials('bob_test','Bob'));assert.equal(r.status,201);const bid=r.data.me.id;
r=await call('bootstrap',B);assert.equal(r.data.people.find(p=>p.id===aid).email,undefined);assert.equal(r.data.people.find(p=>p.id===aid).identity_id,undefined);
r=await call('account',A,{name:'不能改',balance:9999},'PATCH','https://other.test');assert.equal(r.status,403);
r=await call('account',B,{name:'Bob 更新',bio:'B 的简介',id:aid,balance:999999},'PATCH');assert.equal(r.status,200);assert.equal(r.data.me.id,bid);assert.equal(r.data.balance,280);assert.equal((await call('bootstrap',A)).data.me.name,'Alice');
r=await call('account',A,{avatar:'data:image/webp;base64,QUFBQQ=='},'PATCH');assert.equal(r.status,400);
await db.prepare('UPDATE accounts SET staff=1 WHERE id=?').bind(aid).run();

r=await call('posts',A,{aiGenerated:false,author:bid,role:'seller',title:'A 的 Loop',topic:'效率工具',task:'目标',construct:'自然语言组织方式',references:['b-writing','b-review','b-writing']});assert.equal(r.status,201);const postId=r.data.publishedPostId;assert.deepEqual(r.data.posts.find(p=>p.id===postId).references,['b-writing','b-review']);assert.equal(r.data.posts.find(p=>p.id===postId).author,aid);assert.equal(r.data.balance,300);
r=await call('bootstrap',B);assert.ok(r.data.posts.some(p=>p.id===postId));assert.equal(r.data.balance,280);
r=await call('saved',A,{postId,enabled:true});assert.deepEqual(r.data.saved,[postId]);assert.equal((await call('bootstrap',B)).data.saved.length,0);
await call('follows',B,{targetId:aid,enabled:true});assert.deepEqual((await call('bootstrap',B)).data.following,[aid]);assert.equal((await call('bootstrap',A)).data.following.length,0);
r=await call('comments',B,{postId,text:'<script>评论保留为文本</script>',author:aid});assert.equal(r.status,201);assert.equal(r.data.comments[postId][0].author,bid);
const rootCommentId=r.data.comments[postId][0].id;
r=await call('comments',A,{postId,text:'这是对评论的回复',parentId:rootCommentId});assert.equal(r.status,201);const replyId=r.data.comments[postId].find(c=>c.text==='这是对评论的回复').id;assert.equal(r.data.comments[postId].find(c=>c.id===replyId).parentId,rootCommentId);
await db.prepare('UPDATE comments SET created_at=0 WHERE author=?').bind(bid).run();
r=await call('comments',B,{postId,text:'继续回复',parentId:replyId});assert.equal(r.status,201);assert.equal(r.data.comments[postId][0].parentId,replyId);
r=await call('comments',B,{postId:'b-writing',text:'跨帖伪造回复',parentId:rootCommentId});assert.equal(r.status,404);
r=await call('comments',B,{postId,text:'无效回复',parentId:'does-not-exist'});assert.equal(r.status,404);
await db.prepare('UPDATE posts SET created_at=0 WHERE author=?').bind(aid).run();
r=await call('posts',A,{aiGenerated:false,role:'seller',title:'无效引用',topic:'效率工具',task:'目标',construct:'内容',references:['does-not-exist']});assert.equal(r.status,404);
r=await call('posts',A,{aiGenerated:false,role:'seller',title:'引用过多',topic:'效率工具',task:'目标',construct:'内容',references:Array(11).fill('b-writing')});assert.equal(r.status,400);

const attempts=await Promise.all([call('checkin',A,{}),call('checkin',A,{})]);assert.ok(attempts.some(r=>r.status===200));r=await call('bootstrap',A);assert.equal(r.data.balance,310);assert.equal(r.data.ledger.filter(l=>l.title==='每日签到').length,1);
r=await call('tips',B,{postId,amount:50});assert.equal(r.status,200);assert.equal(r.data.balance,230);assert.equal((await call('bootstrap',A)).data.balance,360);
const attacks=await Promise.all(Array.from({length:6},()=>call('tips',B,{postId,amount:50})));assert.equal(attacks.filter(r=>r.status===200).length,4);r=await call('bootstrap',B);assert.equal(r.data.balance,30);assert.equal((await call('bootstrap',A)).data.balance,560);assert.equal((await db.prepare('SELECT MIN(balance) AS value FROM accounts').first()).value,30);
r=await call('account/export',B);assert.equal(r.status,200);assert.equal(r.data.profile.id,bid);assert.equal(r.data.profile.password_hash,undefined);assert.equal(r.data.profile.identity_id,undefined);assert.ok(r.data.ledger.every(l=>!l.user_id||l.user_id===bid));
r=await call('account',B,{username:'alice_test',currentPassword:PASSWORD},'DELETE');assert.equal(r.status,400);assert.ok((await call('bootstrap',A)).data.me);
await db.prepare('INSERT INTO comments(id,post_id,author,text,created_at,parent_id) VALUES(?,?,?,?,?,?)').bind('qa-surviving-parent','b-writing',aid,'原评论',Date.now(),null).run();await db.prepare('INSERT INTO comments(id,post_id,author,text,created_at,parent_id) VALUES(?,?,?,?,?,?)').bind('qa-surviving-reply','b-writing',bid,'保留回复',Date.now(),'qa-surviving-parent').run();
r=await call('account',A,{username:'alice_test',currentPassword:PASSWORD},'DELETE');assert.equal(r.status,200);assert.equal(r.data.me,null);assert.ok(!r.data.posts.some(p=>p.id===postId));r=await call('bootstrap',B);assert.equal(r.data.following.length,0);assert.equal(r.data.comments[postId],undefined);assert.equal(r.data.comments['b-writing'].find(c=>c.id==='qa-surviving-reply').parentId,null);assert.equal(r.data.balance,30);
assert.equal((await call('saved',A,{postId:'b-writing',enabled:true})).status,401);assert.equal((await call('checkin',null,{})).status,401);
const C={},C2={},C3={},C4={};
r=await call('auth/register',C,{...credentials('qa_auth','Auth QA'),remember:true});assert.equal(r.status,201);const cid=r.data.me.id;assert.match(r.setCookie,/HttpOnly/);assert.match(r.setCookie,/SameSite=Lax/);assert.match(r.setCookie,/Secure/);assert.match(r.setCookie,/Max-Age=2592000/);const firstCookie=C.cookie;
const records=(await db.prepare('SELECT password_hash FROM accounts WHERE id IN (?,?)').bind(bid,cid).all()).results;assert.notEqual(records[0].password_hash,records[1].password_hash);assert.ok(records.every(x=>x.password_hash.startsWith('pbkdf2-sha256$600000$')&&!x.password_hash.includes(PASSWORD)));
r=await call('auth/login',{}, {username:'qa_auth',password:'wrong-password'});assert.equal(r.status,401);assert.equal(r.data.error,'用户名或密码不正确');
r=await call('auth/login',C2,{username:'QA_AUTH',password:PASSWORD});assert.equal(r.status,200);assert.notEqual(C.cookie,C2.cookie);const staleC2={cookie:C2.cookie};r=await call('auth/logout',C2,{});assert.equal(r.status,200);assert.match(r.setCookie,/Max-Age=0/);assert.equal((await call('bootstrap',staleC2)).data.me,null);
await call('auth/login',C3,{username:'qa_auth',password:PASSWORD});const staleC3={cookie:C3.cookie};r=await call('auth/password',C,{currentPassword:'not-correct',password:NEW_PASSWORD,passwordConfirmation:NEW_PASSWORD});assert.equal(r.status,400);
r=await call('auth/password',C,{currentPassword:PASSWORD,password:NEW_PASSWORD,passwordConfirmation:NEW_PASSWORD});assert.equal(r.status,200);assert.notEqual(C.cookie,firstCookie);assert.equal((await call('bootstrap',staleC3)).data.me,null);assert.equal((await call('auth/login',{}, {username:'qa_auth',password:PASSWORD})).status,401);
await call('auth/login',C4,{username:'qa_auth',password:NEW_PASSWORD});const staleC4={cookie:C4.cookie};r=await call('auth/sessions',C);assert.equal(r.data.sessions.length,2);assert.ok(r.data.sessions.every(s=>!s.token_hash));const other=r.data.sessions.find(s=>!s.current);assert.equal((await call('auth/sessions/'+other.id,B,{},'DELETE')).status,404);assert.equal((await call('auth/sessions/'+other.id,C,{},'DELETE')).status,200);assert.equal((await call('bootstrap',staleC4)).data.me,null);
const rawSession=await db.prepare('SELECT token_hash FROM auth_sessions WHERE user_id=?').bind(cid).first();assert.notEqual(rawSession.token_hash,C.cookie.split('=')[1]);
r=await call('auth/logout-all',C,{currentPassword:NEW_PASSWORD});assert.equal(r.status,200);assert.equal((await call('bootstrap',C)).data.me,null);await call('auth/login',C,{username:'qa_auth',password:NEW_PASSWORD});await db.prepare('UPDATE auth_sessions SET expires_at=0 WHERE user_id=?').bind(cid).run();assert.equal((await call('bootstrap',C)).data.me,null);assert.equal((await call('checkin',C,{})).status,401);
for(let i=0;i<5;i++)assert.equal((await call('auth/login',{}, {username:'qa_auth',password:'another-wrong'})).status,401);assert.equal((await call('auth/login',{}, {username:'qa_auth',password:NEW_PASSWORD})).status,429);
console.log('PASS: comment replies and reply-to-reply with same-post validation, Seller references, local password registration/login/logout, salted password hashes, opaque HttpOnly cookies, expiration, password rotation, session revocation, login throttling, forged-identity rejection, account isolation, shared posts, comments, transactional coins, export and deletion cleanup.');
}finally{await runtime.dispose()}
