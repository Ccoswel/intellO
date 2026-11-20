import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Miniflare,createFetchMock} from 'miniflare';
// Execute the adapter inside workerd, not just Node: fetch option support differs.
const mock=createFetchMock();mock.disableNetConnect();
const pnvs=mock.get('https://dypnsapi.aliyuncs.com');
pnvs.intercept({path:/\//,method:'POST'}).reply(200,JSON.stringify({Code:'OK',Success:true,Model:{VerifyResult:'PASS'}})).times(2);
mock.get('https://dysmsapi.aliyuncs.com').intercept({path:/\//,method:'POST'}).reply(200,JSON.stringify({Code:'OK'}));
mock.get('https://sms-gateway.test').intercept({path:'/send',method:'POST'}).reply(200,JSON.stringify({accepted:true}));
pnvs.intercept({path:/\//,method:'POST'}).reply(302,'',{headers:{location:'https://must-not-follow.test'}});
const script=`import {sendPNVS,checkPNVS,sendSMS} from './sms.mjs';
export default {async fetch(request,env){const path=new URL(request.url).pathname;let result;
 if(path==='/send'||path==='/redirect')result=await sendPNVS(env,'13800000000','fixture-request','register');
 if(path==='/check')result=await checkPNVS(env,'13800000000','123456','fixture-request','register');
 if(path==='/sms')result=await sendSMS({...env,SMS_PROVIDER:'aliyun'},'13800000000','123456','fixture-request');
 if(path==='/gateway')result=await sendSMS({...env,SMS_PROVIDER:'gateway',SMS_GATEWAY_URL:'https://sms-gateway.test/send',SMS_GATEWAY_TOKEN:'test-gateway-token'},'13800000000','123456','fixture-request');
 return Response.json({result});}}`;
const runtime=new Miniflare({modules:[{type:'ESModule',path:'index.mjs',contents:script},{type:'ESModule',path:'sms.mjs',contents:await readFile(new URL('../server/sms.mjs',import.meta.url),'utf8')},{type:'ESModule',path:'auth.mjs',contents:await readFile(new URL('../server/auth.mjs',import.meta.url),'utf8')}],bindings:{ALIYUN_ACCESS_KEY_ID:'test-key',ALIYUN_ACCESS_KEY_SECRET:'test-secret',ALIYUN_PNVS_SIGN_NAME:'test-sign',ALIYUN_PNVS_TEMPLATE_CODE:'100001',ALIYUN_SMS_SIGN_NAME:'test-sign',ALIYUN_SMS_TEMPLATE_CODE:'SMS_TEST'},fetchMock:mock,compatibilityDate:'2026-05-15'});
try{
 for(const path of ['/send','/check','/sms','/gateway']){const r=await runtime.dispatchFetch('http://localhost'+path);assert.deepEqual(await r.json(),{result:true},path+' must work in Workers')}
 const r=await runtime.dispatchFetch('http://localhost/redirect');assert.deepEqual(await r.json(),{result:false});
 mock.assertNoPendingInterceptors();
 console.log('PASS: PNVS send/check, SMS and gateway requests run inside workerd; redirects fail closed without following. All external requests mocked.');
}finally{await runtime.dispose();await mock.close()}
