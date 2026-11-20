import {AuthError,digest,attemptKey,checkAttempts,recordAttempt} from './auth.mjs';
import {smsConfigured,sendSMS,sendPNVS,checkPNVS} from './sms.mjs';
export const localRequest=request=>['localhost','127.0.0.1','[::1]'].includes(new URL(request.url).hostname);
export const phoneMode=(request,env)=>env.IDENTITY_MODE==='local'&&localRequest(request)?'local':env.IDENTITY_MODE==='sms'?'sms':'disabled';
export const phoneProvider=(request,env)=>phoneMode(request,env)==='local'?'local':env.SMS_PROVIDER;
const fail=(status,message,code='PHONE_VERIFICATION_ERROR')=>{throw new AuthError(status,message,code)};
export function validatePhone(phone){if(typeof phone!=='string'||!/^1[3-9]\d{9}$/.test(phone))fail(400,'请输入有效的中国大陆手机号');return phone}
export function requirePhoneService(request,env){const mode=phoneMode(request,env);if(mode==='disabled'||(mode==='sms'&&(!env.IDENTITY_HASH_SECRET||env.IDENTITY_HASH_SECRET.length<32||!smsConfigured(env))))fail(503,'手机号验证码服务尚未配置完整');return mode}
export async function phoneFingerprint(phone,mode,env){const secret=mode==='local'?'intello-local-test-only':env.IDENTITY_HASH_SECRET;if(!secret)fail(503,'手机号核验服务暂不可用');const hkey=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return mode+':'+Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',hkey,new TextEncoder().encode(phone))),x=>x.toString(16).padStart(2,'0')).join('')}
export const maskPhone=phone=>phone.slice(0,3)+'****'+phone.slice(-4);
const randomToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
export async function registrationSend(request,db,env,data){
 const mode=requirePhoneService(request,env),provider=phoneProvider(request,env),phone=validatePhone(data.phone);if(data.consent!==true)fail(400,'请先同意手机号核验说明');
 const hash=await phoneFingerprint(phone,mode,env);
 if(await db.prepare('SELECT user_id FROM phone_identities WHERE phone_hash=?').bind(hash).first())fail(409,'此手机号暂不可用于注册，请使用已有账号登录');
 const ipKey=await attemptKey(request,'registration-sms-ip'),phoneKey=await digest('sms-phone:'+hash);await checkAttempts(db,ipKey,30);await checkAttempts(db,phoneKey,10);
 const token=randomToken(),id=await digest(token),nonce=randomToken(),code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0'),time=Date.now();
 const codeHash=await digest(`${id}:${hash}:${code}`);
 const result=await db.batch([recordAttempt(db,ipKey,86400000),recordAttempt(db,phoneKey,86400000),db.prepare('INSERT INTO registration_challenges(id,phone_hash,masked,mode,provider,code_hash,nonce,expires_at,sent_at,attempts,consumed_by) VALUES(?,?,?,?,?,?,?,?,?,0,\'\') ON CONFLICT(phone_hash) DO UPDATE SET id=excluded.id,masked=excluded.masked,mode=excluded.mode,provider=excluded.provider,code_hash=excluded.code_hash,nonce=excluded.nonce,expires_at=excluded.expires_at,sent_at=excluded.sent_at,attempts=0,consumed_by=\'\' WHERE registration_challenges.sent_at<=?').bind(id,hash,maskPhone(phone),mode,provider,provider==='aliyun-pnvs'?'':codeHash,nonce,time+300000,time,time-60000)]);
 if(!result.at(-1).meta.changes)fail(429,'请在 60 秒后重新获取验证码');
 let accepted=true;if(mode==='sms')accepted=provider==='aliyun-pnvs'?await sendPNVS(env,phone,nonce,'register'):await sendSMS(env,phone,code,nonce);
 if(!accepted){await db.prepare('DELETE FROM registration_challenges WHERE id=?').bind(id).run();fail(502,'验证码发送失败，请检查短信服务配置或稍后重试','SMS_SEND_FAILED')}
 await db.prepare('DELETE FROM registration_challenges WHERE expires_at<?').bind(time-86400000).run();
 return {ok:true,mode,challengeId:token,expiresIn:300,retryAfter:60,...(mode==='local'?{testCode:code}:{})};
}
export async function verifyRegistration(request,db,env,data){
 const mode=requirePhoneService(request,env),phone=validatePhone(data.phone);if(data.consent!==true)fail(400,'请先同意手机号核验说明');
 if(typeof data.challengeId!=='string'||! /^[a-f0-9]{64}$/.test(data.challengeId)||typeof data.code!=='string'||!/^\d{6}$/.test(data.code))fail(400,'请先获取并填写 6 位手机验证码','REGISTRATION_VERIFICATION_REQUIRED');
 const id=await digest(data.challengeId),hash=await phoneFingerprint(phone,mode,env);
 const c=await db.prepare('UPDATE registration_challenges SET attempts=attempts+1 WHERE id=? AND phone_hash=? AND mode=? AND provider=? AND expires_at>? AND consumed_by=\'\' AND attempts<5 RETURNING *').bind(id,hash,mode,phoneProvider(request,env),Date.now()).first();
 if(!c)fail(400,'验证码已过期、尝试过多或已使用，请重新获取');
 const valid=c.provider==='aliyun-pnvs'?await checkPNVS(env,phone,data.code,c.nonce,'register'):await digest(`${id}:${hash}:${data.code}`)===c.code_hash;
 if(!valid)fail(400,'验证码不正确或已失效');
 if(await db.prepare('SELECT user_id FROM phone_identities WHERE phone_hash=?').bind(hash).first())fail(409,'此手机号暂不可用于注册，请使用已有账号登录');
 return c;
}
