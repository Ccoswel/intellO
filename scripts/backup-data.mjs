import {DatabaseSync,backup} from 'node:sqlite';
import {mkdir,chmod,readdir,stat,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
const source=process.env.DATABASE_PATH;if(!source)throw Error('请设置 DATABASE_PATH');const dir=resolve(process.env.BACKUP_DIR||'/var/backups/intello');await mkdir(dir,{recursive:true,mode:0o700});
const db=new DatabaseSync(source,{readOnly:true}),name='intello-'+new Date().toISOString().replace(/[:.]/g,'-')+'.sqlite',destination=resolve(dir,name);
try{await backup(db,destination);await chmod(destination,0o600)}finally{db.close()}
for(const file of await readdir(dir))if(/^intello-\d{4}-[\dTZ-]+\.sqlite$/.test(file)){const path=resolve(dir,file);if((await stat(path)).mtimeMs<Date.now()-14*86400000)await unlink(path)}
console.log('备份已完成：'+destination);
