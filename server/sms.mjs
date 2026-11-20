import {digest} from './auth.mjs';
const encode=v=>encodeURIComponent(v).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
export function smsConfigured(env){if(env.SMS_PROVIDER==='aliyun-pnvs')return !!(env.ALIYUN_ACCESS_KEY_ID&&env.ALIYUN_ACCESS_KEY_SECRET&&env.ALIYUN_PNVS_SIGN_NAME&&env.ALIYUN_PNVS_TEMPLATE_CODE);return env.SMS_PROVIDER==='aliyun'?!!(env.ALIYUN_ACCESS_KEY_ID&&env.ALIYUN_ACCESS_KEY_SECRET&&env.ALIYUN_SMS_SIGN_NAME&&env.ALIYUN_SMS_TEMPLATE_CODE):!!(env.SMS_GATEWAY_URL?.startsWith('https://')&&env.SMS_GATEWAY_TOKEN)}
// Alibaba Cloud ACS3 signing, using Web Crypto for compatibility with Workers.
// https://help.aliyun.com/zh/sdk/product-overview/v3-request-structure-and-signature
export async function signedAliyunRequest(env,host,action,params,date=new Date(),nonce=crypto.randomUUID()){
 const query=Object.keys(params).sort().map(k=>encode(k)+'='+encode(params[k])).join('&'),hash=await digest('');
 const headers={host,'x-acs-action':action,'x-acs-content-sha256':hash,'x-acs-date':date.toISOString().replace(/\.\d{3}Z$/,'Z'),'x-acs-signature-nonce':nonce,'x-acs-version':'2017-05-25'};
 const names=Object.keys(headers).sort(),signedHeaders=names.join(';'),canonical='POST\n/\n'+query+'\n'+names.map(k=>k+':'+headers[k].trim()+'\n').join('')+'\n'+signedHeaders+'\n'+hash;
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.ALIYUN_ACCESS_KEY_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const signature=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode('ACS3-HMAC-SHA256\n'+await digest(canonical)))),x=>x.toString(16).padStart(2,'0')).join('');
 headers.authorization=`ACS3-HMAC-SHA256 Credential=${env.ALIYUN_ACCESS_KEY_ID},SignedHeaders=${signedHeaders},Signature=${signature}`;
 // Workers accepts manual/follow; check status rather than following a signed request to another host.
 return {url:'https://'+host+'/?'+query,options:{method:'POST',headers,redirect:'manual',signal:AbortSignal.timeout(10000)}};
}
export async function aliyunRequest(env,phone,code,requestId,date,nonce){return signedAliyunRequest(env,'dysmsapi.aliyuncs.com','SendSms',{PhoneNumbers:phone,SignName:env.ALIYUN_SMS_SIGN_NAME,TemplateCode:env.ALIYUN_SMS_TEMPLATE_CODE,TemplateParam:JSON.stringify({code}),OutId:requestId},date,nonce)}
export async function sendSMS(env,phone,code,requestId){
 try{
  if(env.SMS_PROVIDER==='aliyun'){const req=await aliyunRequest(env,phone,code,requestId),r=await fetch(req.url,req.options);return r.ok&&(await r.json()).Code==='OK'}
  const r=await fetch(env.SMS_GATEWAY_URL,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(10000),headers:{authorization:'Bearer '+env.SMS_GATEWAY_TOKEN,'content-type':'application/json'},body:JSON.stringify({phone,code,requestId})});return r.ok&&(await r.json()).accepted===true;
 }catch{return false}
}

async function callPNVS(env,action,params){try{const req=await signedAliyunRequest(env,'dypnsapi.aliyuncs.com',action,params),r=await fetch(req.url,req.options);if(!r.ok)return null;const data=await r.json();return data.Code==='OK'&&data.Success===true?data:null}catch{return null}}
const scheme=(env,purpose)=>env.ALIYUN_PNVS_SCHEME_NAME||('intello-'+purpose);
export async function sendPNVS(env,phone,requestId,purpose){return !!await callPNVS(env,'SendSmsVerifyCode',{SchemeName:scheme(env,purpose),CountryCode:'86',PhoneNumber:phone,SignName:env.ALIYUN_PNVS_SIGN_NAME,TemplateCode:env.ALIYUN_PNVS_TEMPLATE_CODE,TemplateParam:JSON.stringify({code:'##code##',min:'5'}),CodeLength:'6',CodeType:'1',ValidTime:'300',DuplicatePolicy:'1',Interval:'60',ReturnVerifyCode:'false',AutoRetry:'0',OutId:requestId})}
export async function checkPNVS(env,phone,code,requestId,purpose){const result=await callPNVS(env,'CheckSmsVerifyCode',{SchemeName:scheme(env,purpose),CountryCode:'86',PhoneNumber:phone,VerifyCode:code,OutId:requestId});return result?.Model?.VerifyResult==='PASS'}
