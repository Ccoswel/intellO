import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {isIP} from 'node:net';
import {createHash} from 'node:crypto';
import {handleAPI} from './api.mjs';
import {openDatabase} from './sqlite.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const baseHeaders={'x-content-type-options':'nosniff','referrer-policy':'same-origin'};
const adminHeaders={...baseHeaders,'cache-control':'private, no-store','x-frame-options':'DENY','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"};
const types={'.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const loopback=ip=>['127.0.0.1','::1','::ffff:127.0.0.1'].includes(ip);
function readBody(request){return new Promise((accept,reject)=>{const chunks=[];let length=0;const onData=chunk=>{length+=chunk.length;if(length>250000){request.removeListener('data',onData);request.resume();const e=Error('提交的内容过大');e.status=413;reject(e)}else chunks.push(chunk)};request.on('data',onData);request.on('end',()=>accept(Buffer.concat(chunks)));request.on('error',reject)})}
export function createNodeServer(env=process.env){
 const origin=new URL(env.PUBLIC_ORIGIN||'http://127.0.0.1:3000');if(!['http:','https:'].includes(origin.protocol)||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)throw Error('PUBLIC_ORIGIN 必须是网站根地址');
 if(env.NODE_ENV==='production'&&(origin.protocol!=='https:'||env.IDENTITY_MODE==='local'))throw Error('生产环境必须使用 HTTPS，且不能开启本地验证码');
 const database=openDatabase(env.DATABASE_PATH||resolve(root,'data/intello.sqlite'));
 const assets=new Map();for(const [path,file]of [['/','public/index.html'],['/index.html','public/index.html'],['/admin','app/admin/template.html'],['/admin/','app/admin/template.html'],['/app.js','public/app.js'],['/styles.css','public/styles.css'],['/admin.js','public/admin.js'],['/admin.css','public/admin.css'],['/favicon.svg','public/favicon.svg'],...['alex','kiki','lin','momo','nora','yuna'].map(n=>['/avatars/'+n+'.svg','public/avatars/'+n+'.svg'])]){const body=readFileSync(resolve(root,file));assets.set(path,{body,etag:'"'+createHash('sha256').update(body).digest('hex')+'"',type:file.endsWith('.html')?'text/html; charset=utf-8':types[file.slice(file.lastIndexOf('.'))]})}
 const server=createServer({maxHeaderSize:16384},async(req,res)=>{try{
  const target=new URL(req.url||'/',origin);if(target.origin!==origin.origin){req.resume();res.writeHead(400,baseHeaders);res.end('请求地址不正确');return}const path=target.pathname;
  if(path==='/healthz'&&['GET','HEAD'].includes(req.method)){await database.prepare('SELECT 1').first();res.writeHead(200,{...baseHeaders,'content-type':'application/json','cache-control':'no-store'});res.end(req.method==='HEAD'?undefined:'{"ok":true}');return}
  if(String(req.headers.host||'').toLowerCase()!==origin.host.toLowerCase()){req.resume();res.writeHead(421,baseHeaders);res.end('网站地址不匹配');return}
  if(path.startsWith('/api/')){
   if(!['GET','POST','PATCH','DELETE'].includes(req.method)){req.resume();res.writeHead(405,{...baseHeaders,allow:'GET, POST, PATCH, DELETE'});res.end();return}
   const headers=new Headers();for(const [name,value]of Object.entries(req.headers))if(value!==undefined&&!['host','connection','content-length','transfer-encoding','cf-connecting-ip','x-forwarded-for','x-forwarded-proto','x-forwarded-host','x-real-ip'].includes(name))headers.set(name,Array.isArray(value)?value.join(', '):value);
   const peer=req.socket.remoteAddress||'',forwarded=req.headers['x-real-ip'];const client=env.TRUST_PROXY==='true'&&loopback(peer)&&typeof forwarded==='string'&&isIP(forwarded)?forwarded:peer;headers.set('cf-connecting-ip',client||'unknown');
   const body=['GET','HEAD'].includes(req.method)?undefined:await readBody(req),request=new Request(new URL(req.url,origin),{method:req.method,headers,...(body?.length?{body}:{})});
   const result=await handleAPI(request,database,env);res.writeHead(result.status,{...baseHeaders,...Object.fromEntries(result.headers)});res.end(Buffer.from(await result.arrayBuffer()));return;
  }
  if(!['GET','HEAD'].includes(req.method)){req.resume();res.writeHead(405,{...baseHeaders,allow:'GET, HEAD'});res.end();return}
  const asset=assets.get(path);if(!asset){res.writeHead(404,{...baseHeaders,'cache-control':'no-store'});res.end('页面不存在');return}
  const html=asset.type.startsWith('text/html'),headers={...(path.startsWith('/admin')&&html?adminHeaders:baseHeaders),'content-type':asset.type,'cache-control':html?'private, no-store':'no-cache',...(!html?{etag:asset.etag}:{})};
  if(!html&&req.headers['if-none-match']===asset.etag){res.writeHead(304,headers);res.end();return}res.writeHead(200,headers);res.end(req.method==='HEAD'?undefined:asset.body);
 }catch(error){if(!res.headersSent){res.writeHead(error.status||500,{...baseHeaders,'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify({error:error.status===413?'提交的内容过大':'服务暂时不可用'}))}else res.end();if(error.status!==413)console.error('intellO request failed:',error.name)}});
 server.requestTimeout=30000;server.headersTimeout=15000;server.keepAliveTimeout=5000;
 return {server,database};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const {server,database}=createNodeServer(),port=Number(process.env.PORT||3000);if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT 不正确');
 server.listen(port,process.env.HOST||'127.0.0.1',()=>console.log('intellO server ready on '+(process.env.HOST||'127.0.0.1')+':'+port));
 let stopping=false;for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{if(stopping)return;stopping=true;server.close(()=>{database.close();process.exit(0)});setTimeout(()=>process.exit(1),15000).unref()});
}
