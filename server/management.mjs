import {localRequest,phoneMode,phoneProvider,phoneFingerprint,validatePhone} from './phone.mjs';
import {smsConfigured,sendSMS,sendPNVS,checkPNVS} from './sms.mjs';
import {AuthError,digest,verifyPassword,attemptKey,checkAttempts,recordAttempt,deviceName} from './auth.mjs';
const q=(db,sql,...a)=>db.prepare(sql).bind(...a),all=async(db,sql,...a)=>(await q(db,sql,...a).all()).results;
const fail=(status,message,code='MANAGEMENT_ERROR')=>{throw new AuthError(status,message,code)};
const value=(s,min,max,label)=>{if(typeof s!=='string'||s.trim().length<min||s.trim().length>max)fail(400,`${label}需要 ${min}–${max} 个字符`);return s.trim()};
const key=(kind,id)=>`${kind}:${id}`;
export const isLocal=localRequest;
export const identityMode=phoneMode;
export async function identityStatus(db,id){const r=await q(db,'SELECT masked,mode,verified_at FROM phone_identities WHERE user_id=?',id).first();return r?{masked:r.masked,mode:r.mode,verifiedAt:r.verified_at}:null}
export async function requireVerified(request,db,me,env){if(me.banned_reason)fail(403,'账号已被限制发布：'+me.banned_reason,'ACCOUNT_RESTRICTED');const r=await identityStatus(db,me.id);if(!r||(r.mode!=='sms'&&!(r.mode==='local'&&identityMode(request,env)==='local')))fail(403,'请先完成手机核验再发布内容','VERIFICATION_REQUIRED')}
export function pendingStatement(db,kind,id,author,aiLabel){return q(db,'INSERT INTO moderation(key,kind,target_id,author,status,reason,ai_label,updated_at) VALUES(?,?,?,?,?,?,?,?)',key(kind,id),kind,id,author,'pending','',aiLabel,Date.now())}
export async function moderationState(db,kind,id){return q(db,'SELECT * FROM moderation WHERE key=?',key(kind,id)).first()}
const audit=(db,actor,action,target,reason)=>q(db,'INSERT INTO moderation_audit(id,actor,action,target,reason,created_at) VALUES(?,?,?,?,?,?)',crypto.randomUUID(),actor,action,target,reason,Date.now());
export async function managementAPI({request,db,me,path,method,env,readJSON,getPost,SEED}){
 const mode=identityMode(request,env);
 if(path==='/api/identity'&&method==='GET')return {mode,identity:await identityStatus(db,me.id)};
 if(path==='/api/identity/send'&&method==='POST'){
  const d=await readJSON(request);if(mode==='disabled')fail(503,'尚未配置短信核验服务，本地测试仅在本机开启');if(me.banned_reason)fail(403,'账号已受限，不能更换核验手机号');
  const rate=await attemptKey(request,'phone-password',me.id);await checkAttempts(db,rate,5);
  if(typeof d.currentPassword!=='string'||d.currentPassword.length>128||!await verifyPassword(d.currentPassword,me.password_hash)){await recordAttempt(db,rate).run();fail(400,'当前密码不正确')}
  const phone=value(d.phone,11,11,'手机号');if(!/^1[3-9]\d{9}$/.test(phone))fail(400,'请输入有效的中国大陆手机号');if(d.consent!==true)fail(400,'请先同意手机号核验说明');
  if(mode==='sms'&&(!env.IDENTITY_HASH_SECRET||env.IDENTITY_HASH_SECRET.length<32||!smsConfigured(env)))fail(503,'短信服务尚未配置完整');
  const phoneHash=await phoneFingerprint(phone,mode,env),provider=phoneProvider(request,env);
  const used=await q(db,'SELECT user_id FROM phone_identities WHERE phone_hash=?',phoneHash).first();if(used&&used.user_id!==me.id)fail(409,'此手机号暂不可用于该账号');
  const sent=await q(db,'SELECT sent_at FROM phone_challenges WHERE user_id=?',me.id).first();if(sent&&Date.now()-sent.sent_at<60000)fail(429,'请在 60 秒后重新获取验证码');
  const userKey=await attemptKey(request,'sms-user',me.id),ipKey=await attemptKey(request,'sms-ip'),phoneKey=await digest('sms-phone:'+phoneHash);await checkAttempts(db,userKey,10);await checkAttempts(db,ipKey,30);await checkAttempts(db,phoneKey,10);
  const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0'),codeHash=await digest(`${me.id}:${phoneHash}:${code}`),time=Date.now();
  const sentBatch=await db.batch([recordAttempt(db,userKey,86400000),recordAttempt(db,ipKey,86400000),recordAttempt(db,phoneKey,86400000),q(db,'INSERT INTO phone_challenges(user_id,phone_hash,masked,code_hash,mode,expires_at,sent_at,attempts,provider) VALUES(?,?,?,?,?,?,?,0,?) ON CONFLICT(user_id) DO UPDATE SET phone_hash=excluded.phone_hash,masked=excluded.masked,code_hash=excluded.code_hash,mode=excluded.mode,expires_at=excluded.expires_at,sent_at=excluded.sent_at,attempts=0,provider=excluded.provider WHERE phone_challenges.sent_at<=?',me.id,phoneHash,phone.slice(0,3)+'****'+phone.slice(-4),codeHash,mode,time+300000,time,provider,time-60000)]);if(!sentBatch.at(-1).meta.changes)fail(429,'请在 60 秒后重新获取验证码');
  if(mode==='sms'){if(!(provider==='aliyun-pnvs'?await sendPNVS(env,phone,codeHash,'bind'):await sendSMS(env,phone,code,codeHash))){await q(db,'DELETE FROM phone_challenges WHERE user_id=? AND code_hash=?',me.id,codeHash).run();fail(502,'验证码发送失败，请稍后重试')}}
  return {ok:true,mode,expiresIn:300,retryAfter:60,...(mode==='local'?{testCode:code}:{})};
 }
 if(path==='/api/identity/verify'&&method==='POST'){
  const d=await readJSON(request);if(me.banned_reason)fail(403,'账号已受限，不能更换核验手机号');if(!/^\d{6}$/.test(d.code||''))fail(400,'请输入 6 位验证码');
  const c=await q(db,'UPDATE phone_challenges SET attempts=attempts+1 WHERE user_id=? AND expires_at>? AND attempts<5 AND mode=? AND provider=? RETURNING *',me.id,Date.now(),mode,phoneProvider(request,env)).first();
  if(!c)fail(400,'验证码已过期、尝试过多或尚未获取，请重新获取');
  let valid;if(c.provider==='aliyun-pnvs'){const phone=validatePhone(d.phone);if(await phoneFingerprint(phone,mode,env)!==c.phone_hash)fail(400,'手机号与获取验证码时不一致');valid=await checkPNVS(env,phone,d.code,c.code_hash,'bind')}else valid=await digest(`${me.id}:${c.phone_hash}:${d.code}`)===c.code_hash;if(!valid)fail(400,'验证码不正确或已失效');
  try{await db.batch([q(db,'INSERT INTO phone_identities(user_id,phone_hash,masked,mode,verified_at) SELECT user_id,phone_hash,masked,mode,? FROM phone_challenges WHERE user_id=? AND code_hash=? AND expires_at>? ON CONFLICT(user_id) DO UPDATE SET phone_hash=excluded.phone_hash,masked=excluded.masked,mode=excluded.mode,verified_at=excluded.verified_at',Date.now(),me.id,c.code_hash,Date.now()),q(db,'DELETE FROM phone_challenges WHERE user_id=? AND code_hash=?',me.id,c.code_hash)])}catch(e){if(String(e).includes('UNIQUE'))fail(409,'此手机号暂不可用于该账号');throw e}
  return {ok:true,identity:await identityStatus(db,me.id)};
 }
 if(path==='/api/my-management'&&method==='GET')return {content:await all(db,'SELECT * FROM moderation WHERE author=? ORDER BY updated_at DESC LIMIT 200',me.id),reports:await all(db,'SELECT id,kind,target_id,reason,status,response,created_at FROM reports WHERE user_id=? ORDER BY created_at DESC LIMIT 100',me.id),appeals:await all(db,'SELECT * FROM appeals WHERE user_id=? ORDER BY created_at DESC LIMIT 100',me.id),restriction:me.banned_reason};
 async function target(kind,id){value(id,1,100,'内容编号');if(kind==='post')return getPost(db,id,true);if(kind==='comment'){const c=await q(db,'SELECT * FROM comments WHERE id=?',id).first();if(!c)fail(404,'评论不存在');return c}if(kind==='account'){const a=await q(db,'SELECT id,username,name,bio,staff,banned_reason FROM accounts WHERE id=?',id).first();if(!a)fail(404,'账号不存在');return a}fail(400,'内容类型不正确')}
 if(path==='/api/reports'&&method==='POST'){
  const d=await readJSON(request);if(me.banned_reason)fail(403,'账号受限期间请通过申诉入口联系管理员');
  const content=await target(d.kind,d.targetId);const m=await moderationState(db,d.kind,d.targetId);if(d.kind!=='account'&&m&&m.status!=='published'&&m.author!==me.id)fail(404,'内容不可用');
  const reason=value(d.reason,1,50,'举报原因'),detail=value(d.detail||'',0,1000,'举报说明'),rate=await attemptKey(request,'report',me.id);await checkAttempts(db,rate,20);
  if(await q(db,"SELECT id FROM reports WHERE user_id=? AND kind=? AND target_id=? AND status='open'",me.id,d.kind,d.targetId).first())fail(409,'已收到你的举报，请等待处理');
  await db.batch([recordAttempt(db,rate,3600000),q(db,'INSERT INTO reports(id,user_id,kind,target_id,reason,detail,evidence,created_at) VALUES(?,?,?,?,?,?,?,?)',crypto.randomUUID(),me.id,d.kind,d.targetId,reason,detail,JSON.stringify(content),Date.now())]);return {ok:true};
 }
 if(path==='/api/appeals'&&method==='POST'){
  const d=await readJSON(request);let allowed=d.kind==='account'&&d.targetId===me.id&&!!me.banned_reason;
  if(['post','comment'].includes(d.kind)){const m=await moderationState(db,d.kind,d.targetId);allowed=m?.author===me.id&&m.status==='removed'}if(!allowed)fail(403,'只能申诉自己被下架的内容或受限账号');
  if(await q(db,"SELECT id FROM appeals WHERE user_id=? AND kind=? AND target_id=? AND status='open'",me.id,d.kind,d.targetId).first())fail(409,'此申诉正在处理中');
  const rate=await attemptKey(request,'appeal',me.id);await checkAttempts(db,rate,10);await db.batch([recordAttempt(db,rate,3600000),q(db,'INSERT INTO appeals(id,user_id,kind,target_id,text,created_at) VALUES(?,?,?,?,?,?)',crypto.randomUUID(),me.id,d.kind,d.targetId,value(d.text,5,2000,'申诉说明'),Date.now())]);return {ok:true};
 }
 if(!path.startsWith('/api/admin'))return null;
 if(me.staff!==1||me.banned_reason)fail(403,'仅管理员可执行此操作');
 if(path==='/api/admin/user'&&method==='GET'){
  const id=new URL(request.url).searchParams.get('id');value(id,1,100,'用户编号');
  const profile=await q(db,'SELECT a.id,a.username,a.name,a.bio,a.avatar,a.balance,a.joined_at,a.staff,a.banned_reason,i.masked,i.mode,i.verified_at FROM accounts a LEFT JOIN phone_identities i ON i.user_id=a.id WHERE a.id=?',id).first();if(!profile)fail(404,'用户不存在');
  const [content,ledger,sessions]=await Promise.all([all(db,'SELECT * FROM moderation WHERE author=? ORDER BY updated_at DESC LIMIT 50',id),all(db,'SELECT amount,title,created_at FROM ledger WHERE user_id=? ORDER BY created_at DESC LIMIT 20',id),all(db,'SELECT user_agent,created_at,expires_at FROM auth_sessions WHERE user_id=? AND expires_at>? ORDER BY created_at DESC LIMIT 20',id,Date.now())]);
  return {profile,content,ledger,sessions:sessions.map(v=>({device:deviceName(v.user_agent),created_at:v.created_at,expires_at:v.expires_at}))};
 }
 if(path==='/api/admin'&&method==='GET'){
  const url=new URL(request.url),tab=url.searchParams.get('tab')||'pending',offset=Math.floor(Math.max(0,Math.min(100000,Number(url.searchParams.get('offset'))||0)));
  const search=String(url.searchParams.get('q')||'').trim().slice(0,80),pattern='%'+search.replace(/[\\%_]/g,'\\$&')+'%';
  if(tab==='overview'){const stats=await q(db,`SELECT (SELECT COUNT(*) FROM accounts) AS users,(SELECT COUNT(*) FROM posts) AS posts,(SELECT COUNT(*) FROM comments) AS comments,(SELECT COUNT(*) FROM moderation WHERE status='pending') AS pending,(SELECT COUNT(*) FROM reports WHERE status='open') AS reports,(SELECT COUNT(*) FROM appeals WHERE status='open') AS appeals,(SELECT COUNT(*) FROM accounts WHERE banned_reason<>'') AS restricted`).first();return {me:{id:me.id,name:me.name,username:me.username},stats}}
  if(['pending','published','removed'].includes(tab)){
   const kind=url.searchParams.get('kind')||'';if(kind&&!['post','comment'].includes(kind))fail(400,'无效内容类型');
   const results=await all(db,`SELECT m.*,a.name AS author_name,a.username AS author_username FROM moderation m LEFT JOIN accounts a ON a.id=m.author LEFT JOIN posts p ON m.kind='post' AND p.id=m.target_id LEFT JOIN comments c ON m.kind='comment' AND c.id=m.target_id WHERE m.status=? AND (?='' OR m.kind=?) AND (?='' OR COALESCE(p.body,c.text,'') LIKE ? ESCAPE '\\' OR a.name LIKE ? ESCAPE '\\' OR a.username LIKE ? ESCAPE '\\' OR m.target_id LIKE ? ESCAPE '\\') ORDER BY m.updated_at DESC LIMIT 51 OFFSET ?`,tab,kind,kind,search,pattern,pattern,pattern,pattern,offset),list=results.slice(0,50);
   const content=[];for(const m of list){try{content.push({...m,content:await target(m.kind,m.target_id)})}catch{}}
   return {items:content,nextOffset:results.length>50?offset+50:null};
  }
  if(tab==='lookup'){const kind=url.searchParams.get('kind'),id=url.searchParams.get('targetId');if(!['post','comment'].includes(kind))fail(400,'无效内容类型');const content=await target(kind,id),m=await moderationState(db,kind,id);return {items:[{key:key(kind,id),kind,target_id:id,author:content.author,status:'published',ai_label:'none',updated_at:Date.now(),...m,content}],nextOffset:null}}
  if(tab==='reports'||tab==='appeals'){const status=url.searchParams.get('status')||'';if(status&&!['open','closed'].includes(status))fail(400,'处理状态不正确');const items=await all(db,`SELECT * FROM ${tab} WHERE ?='' OR status=? ORDER BY created_at DESC LIMIT 51 OFFSET ?`,status,status,offset);return {items:items.slice(0,50),nextOffset:items.length>50?offset+50:null}}
  if(tab==='accounts'){const items=await all(db,`SELECT a.id,a.username,a.name,a.avatar,a.staff,a.banned_reason,a.balance,a.joined_at,i.masked,i.mode,(SELECT COUNT(*) FROM posts p WHERE p.author=a.id) AS post_count,(SELECT COUNT(*) FROM comments c WHERE c.author=a.id) AS comment_count FROM accounts a LEFT JOIN phone_identities i ON i.user_id=a.id WHERE ?='' OR a.username LIKE ? ESCAPE '\\' OR a.name LIKE ? ESCAPE '\\' OR a.id LIKE ? ESCAPE '\\' OR i.masked LIKE ? ESCAPE '\\' ORDER BY a.joined_at DESC LIMIT 51 OFFSET ?`,search,pattern,pattern,pattern,pattern,offset);return {items:items.slice(0,50),nextOffset:items.length>50?offset+50:null}}
  if(tab==='audit')return {items:await all(db,'SELECT * FROM moderation_audit ORDER BY created_at DESC LIMIT 50 OFFSET ?',offset),nextOffset:offset+50};fail(400,'无效的管理列表');
 }
 if(path==='/api/admin/review'&&method==='POST'){
  const d=await readJSON(request);if(!['post','comment'].includes(d.kind)||!['published','removed'].includes(d.status))fail(400,'审核操作不正确');
  const content=await target(d.kind,d.targetId),reason=value(d.reason,2,500,'处理说明'),author=content.author,m=await moderationState(db,d.kind,d.targetId);

  const label=d.aiLabel??m?.ai_label??'none';if(!['none','declared','suspected','confirmed'].includes(label))fail(400,'AI 标识不正确');
  const statements=[q(db,'INSERT INTO moderation(key,kind,target_id,author,status,reason,ai_label,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET status=excluded.status,reason=excluded.reason,ai_label=excluded.ai_label,updated_at=excluded.updated_at',key(d.kind,d.targetId),d.kind,d.targetId,author,d.status,reason,label,Date.now()),audit(db,me.id,'content:'+d.status,key(d.kind,d.targetId),reason)];
  // A fixed ledger ID makes approval/restoration rewards idempotent, including concurrent reviews.
  if(d.kind==='post'&&d.status==='published'&&content.rewardOnApproval===true&&!SEED.some(p=>p.id===d.targetId)){
   statements.push(q(db,'INSERT OR IGNORE INTO ledger(id,user_id,amount,title,created_at) SELECT ?,id,20,?,? FROM accounts WHERE id=?','approval:'+d.targetId,'创作通过审核：'+content.title,Date.now(),author));
   statements.push(q(db,'UPDATE accounts SET balance=balance+20 WHERE id=? AND changes()=1',author));
  }
  await db.batch(statements);return {ok:true};
 }
 if(path==='/api/admin/restriction'&&method==='POST'){
  const d=await readJSON(request),a=await target('account',d.targetId),reason=value(d.reason,2,500,'处理说明');if(a.staff===1||d.targetId===me.id)fail(400,'不能限制管理员账号');
  if(typeof d.restricted!=='boolean')fail(400,'账号状态不正确');await db.batch([q(db,'UPDATE accounts SET banned_reason=? WHERE id=?',d.restricted?reason:'',d.targetId),audit(db,me.id,d.restricted?'account:restrict':'account:restore',d.targetId,reason)]);return {ok:true};
 }
 if(path==='/api/admin/resolve'&&method==='POST'){
  const d=await readJSON(request),table=d.type==='report'?'reports':d.type==='appeal'?'appeals':null;if(!table)fail(400,'处理类型不正确');
  const record=await q(db,`SELECT id FROM ${table} WHERE id=? AND status='open'`,d.id).first();if(!record)fail(409,'记录不存在或已经处理');const response=value(d.response,2,1000,'处理结果');
  await db.batch([q(db,`UPDATE ${table} SET status='closed',response=? WHERE id=? AND status='open'`,response,d.id),audit(db,me.id,d.type+':resolve',d.id,response)]);return {ok:true};
 }
 fail(404,'没有找到此操作');
}
