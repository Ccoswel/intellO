import {openDatabase} from '../server/sqlite.mjs';
import {hashPassword} from '../server/auth.mjs';
const db=openDatabase(process.env.DATABASE_PATH||new URL('../data/intello.sqlite',import.meta.url).pathname);
try{const mode=process.argv[2],username=process.argv[3]||'intello_admin';if(!/^[a-z][a-z0-9_]{2,19}$/.test(username))throw Error('用户名格式不正确');
 if(mode==='--create'){if(await db.prepare('SELECT id FROM accounts WHERE username=?').bind(username).first())throw Error('该账号已存在，不会覆盖账号或重置密码');const id=crypto.randomUUID(),password='IntellO-'+crypto.randomUUID();await db.prepare('INSERT INTO accounts(id,identity_id,username,name,bio,avatar,balance,joined_at,password_hash,staff) VALUES(?,?,?,?,?,?,?,?,?,1)').bind(id,'local:'+id,username,'社区管理员','','avatars/alex.svg',0,Date.now(),await hashPassword(password)).run();console.log('管理员用户名：'+username+'\n首次密码：'+password+'\n请保存密码，登录后在社区账号设置中修改。')}
 else if(mode==='--grant'){const r=await db.prepare('UPDATE accounts SET staff=1 WHERE username=?').bind(username).run();if(!r.meta.changes)throw Error('账号不存在');console.log('管理员权限已授予：'+username)}else throw Error('用法：--create [用户名] 或 --grant 用户名');
}finally{db.close()}
