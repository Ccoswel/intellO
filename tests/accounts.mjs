import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {Miniflare} from 'miniflare';
import {handleAPI} from '../server/api.mjs';
const runtime=new Miniflare({modules:true,script:'export default {fetch(){return new Response("test")}}',compatibilityDate:'2026-05-15',d1Databases:['DB']});
try{
const db=await runtime.getD1Database('DB');
for(const file of (await readdir(new URL('../drizzle/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort()){const sql=await readFile(new URL('../drizzle/'+file,import.meta.url),'utf8');for(const statement of sql.split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await db.prepare(statement).run()}
const A={userId:'test-user-a',email:'alice@example.test',displayName:'Alice'},B={userId:'test-user-b',email:'bob@example.test',displayName:'Bob'};
async function call(path,identity,data,method=data===undefined?'GET':'POST',origin='https://intello.test'){const response=await handleAPI(new Request('https://intello.test/api/'+path,{method,headers:{origin,'content-type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})}),db,identity);return {status:response.status,data:await response.json()}}
let r=await call('bootstrap',null);assert.equal(r.status,200);assert.equal(r.data.me,null);assert.equal(r.data.balance,0);
r=await call('account',null,{username:'anonymous',name:'No'});assert.equal(r.status,401);
r=await call('account',A,{username:'Alice_Test',name:'Alice',bio:'你好',balance:999999,id:'admin'});assert.equal(r.status,201);const aid=r.data.me.id;assert.equal(r.data.me.username,'alice_test');assert.equal(r.data.balance,280);assert.notEqual(aid,'admin');assert.equal(r.data.ledger.length,1);
r=await call('account',A,{username:'another',name:'Again'});assert.equal(r.status,409);
r=await call('account',B,{username:'ALICE_TEST',name:'Bob'});assert.equal(r.status,409);
r=await call('account',B,{username:'bob_test',name:'Bob'});assert.equal(r.status,201);const bid=r.data.me.id;
r=await call('bootstrap',B);assert.equal(r.data.people.find(p=>p.id===aid).email,undefined);assert.equal(r.data.people.find(p=>p.id===aid).identity_id,undefined);
r=await call('account',A,{name:'不能改',balance:9999},'PATCH','https://other.test');assert.equal(r.status,403);
r=await call('account',B,{name:'Bob 更新',bio:'B 的简介',id:aid,balance:999999},'PATCH');assert.equal(r.status,200);assert.equal(r.data.me.id,bid);assert.equal(r.data.balance,280);assert.equal((await call('bootstrap',A)).data.me.name,'Alice');
r=await call('account',A,{avatar:'data:image/webp;base64,QUFBQQ=='},'PATCH');assert.equal(r.status,400);
r=await call('posts',A,{author:bid,role:'seller',title:'A 的 Loop',topic:'效率工具',task:'目标',construct:'自然语言组织方式'});assert.equal(r.status,201);const postId=r.data.publishedPostId;assert.equal(r.data.posts.find(p=>p.id===postId).author,aid);assert.equal(r.data.balance,300);
r=await call('bootstrap',B);assert.ok(r.data.posts.some(p=>p.id===postId));assert.equal(r.data.balance,280);
r=await call('saved',A,{postId,enabled:true});assert.deepEqual(r.data.saved,[postId]);assert.equal((await call('bootstrap',B)).data.saved.length,0);
await call('follows',B,{targetId:aid,enabled:true});assert.deepEqual((await call('bootstrap',B)).data.following,[aid]);assert.equal((await call('bootstrap',A)).data.following.length,0);
r=await call('comments',B,{postId,text:'<script>评论保留为文本</script>',author:aid});assert.equal(r.status,201);assert.equal(r.data.comments[postId][0].author,bid);
const attempts=await Promise.all([call('checkin',A,{}),call('checkin',A,{})]);assert.ok(attempts.some(r=>r.status===200));r=await call('bootstrap',A);assert.equal(r.data.balance,310);assert.equal(r.data.ledger.filter(l=>l.title==='每日签到').length,1);
r=await call('tips',B,{postId,amount:50});assert.equal(r.status,200);assert.equal(r.data.balance,230);assert.equal((await call('bootstrap',A)).data.balance,360);
const attacks=await Promise.all(Array.from({length:6},()=>call('tips',B,{postId,amount:50})));assert.equal(attacks.filter(r=>r.status===200).length,4);r=await call('bootstrap',B);assert.equal(r.data.balance,30);assert.equal((await call('bootstrap',A)).data.balance,560);assert.equal((await db.prepare('SELECT MIN(balance) AS value FROM accounts').first()).value,30);
r=await call('account/export',B);assert.equal(r.status,200);assert.equal(r.data.profile.id,bid);assert.equal(r.data.profile.email,'bob@example.test');assert.ok(r.data.ledger.every(l=>!l.user_id||l.user_id===bid));
r=await call('account',B,{username:'alice_test'},'DELETE');assert.equal(r.status,400);assert.ok((await call('bootstrap',A)).data.me);
r=await call('account',A,{username:'alice_test'},'DELETE');assert.equal(r.status,200);assert.equal(r.data.me,null);assert.ok(!r.data.posts.some(p=>p.id===postId));r=await call('bootstrap',B);assert.equal(r.data.following.length,0);assert.equal(r.data.comments[postId],undefined);assert.equal(r.data.balance,30);
assert.equal((await call('saved',A,{postId:'b-writing',enabled:true})).status,409);assert.equal((await call('checkin',null,{})).status,401);
console.log('PASS: registration uniqueness, anonymous/CSRF guards, ownership, account isolation, shared posts, comments, single daily reward, concurrent tips and nonnegative balances, private export and account deletion cleanup.');
}finally{await runtime.dispose()}
