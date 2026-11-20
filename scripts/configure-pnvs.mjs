// Receives one JSON line through hidden stdin. Never prints credentials.
import {readFile,writeFile,chmod} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {execFileSync} from 'node:child_process';
const target=new URL('../.dev.vars',import.meta.url);
try{execFileSync('git',['check-ignore','--quiet','.dev.vars'],{cwd:new URL('../',import.meta.url),stdio:'ignore'})}catch{throw new Error('密钥文件未被 Git 忽略，已停止写入。')}
console.log('Ready for PNVS configuration JSON on hidden stdin.');
const reader=createInterface({input:process.stdin,terminal:false});
let line;for await(const input of reader){line=input;break}reader.close();process.stdin.pause();
let data;try{data=JSON.parse(line)}catch{throw new Error('配置格式不正确，未写入。')}
const accessKeyId=String(data.accessKeyId||'').trim().replace(/\\+$/,''),accessKeySecret=String(data.accessKeySecret||'').trim();
if(!/^[A-Za-z0-9]{16,64}$/.test(accessKeyId)||! /^[A-Za-z0-9]{20,128}$/.test(accessKeySecret))throw new Error('AccessKey 格式不正确，未写入。');
let existing='';try{existing=await readFile(target,'utf8')}catch(e){if(e.code!=='ENOENT')throw e}
const previousSecret=existing.match(/^IDENTITY_HASH_SECRET=(.*)$/m)?.[1];
const vars={IDENTITY_MODE:'sms',SMS_PROVIDER:'aliyun-pnvs',ALIYUN_ACCESS_KEY_ID:accessKeyId,ALIYUN_ACCESS_KEY_SECRET:accessKeySecret,ALIYUN_PNVS_SIGN_NAME:data.signName||'恒创联众',ALIYUN_PNVS_TEMPLATE_CODE:data.templateCode||'100001'};
if(!previousSecret)vars.IDENTITY_HASH_SECRET=Array.from(crypto.getRandomValues(new Uint8Array(48)),x=>x.toString(16).padStart(2,'0')).join('');
for(const [name,value] of Object.entries(vars)){const expression=new RegExp('^'+name+'=.*$','m'),entry=name+'='+JSON.stringify(value);existing=expression.test(existing)?existing.replace(expression,()=>entry):existing.replace(/\s*$/,'')+'\n'+entry+'\n'}
await writeFile(target,existing.trimStart(),{mode:0o600});await chmod(target,0o600);
console.log('PNVS 已配置到仅限本机的 .dev.vars；没有发起短信请求。重启本地服务后生效。');
