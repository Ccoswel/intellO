// Local database only. Never grants privileges through a web endpoint.
import {DatabaseSync} from 'node:sqlite';
import {readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {hashPassword} from '../server/auth.mjs';
const root=resolve('.wrangler/state/v3/d1/miniflare-D1DatabaseObject');
const candidates=(await readdir(root)).filter(f=>f.endsWith('.sqlite')&&f!=='metadata.sqlite');
if(candidates.length!==1)throw new Error('需要唯一的本地社区数据库，请先完成初始化。');
const db=new DatabaseSync(resolve(root,candidates[0]));db.exec('PRAGMA foreign_keys=ON');
try{
 if(process.argv[2]==='--grant'&&/^[a-z][a-z0-9_]{2,19}$/.test(process.argv[3]||'')){
  const r=db.prepare('UPDATE accounts SET staff=1 WHERE username=?').run(process.argv[3]);if(!r.changes)throw new Error('本地账号不存在');console.log('已授予该本地账号管理员权限。');
 }else if(process.argv[2]==='--create'){
  const username='intello_admin';if(db.prepare('SELECT id FROM accounts WHERE username=?').get(username))throw new Error('本地管理员账号已存在，不会重置密码。');
  const password='IntellO-'+crypto.randomUUID(),id=crypto.randomUUID(),hash=await hashPassword(password);
  db.prepare('INSERT INTO accounts(id,identity_id,username,name,bio,avatar,balance,joined_at,password_hash,staff) VALUES(?,?,?,?,?,?,?,?,?,1)').run(id,'local:'+id,username,'社区管理员','','avatars/alex.svg',0,Date.now(),hash);
  console.log('仅限本地的管理员账号：'+username+'\n首次密码：'+password+'\n登录后请在账号设置修改密码。');
 }else throw new Error('用法：node scripts/local-admin.mjs --create 或 --grant 已注册用户名');
}finally{db.close()}
