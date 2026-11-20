import {cp,mkdir,mkdtemp,readFile,writeFile,rm,readdir,chmod,lstat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url)),stage=await mkdtemp(join(tmpdir(),'intello-package-')),target=join(stage,'intello'),output=resolve(root,'outputs');
try{
 await mkdir(target);for(const dir of ['server','public','deploy'])await cp(resolve(root,dir),join(target,dir),{recursive:true});
 await mkdir(join(target,'drizzle'));for(const file of await readdir(resolve(root,'drizzle')))if(/^\d+_[\w-]+\.sql$/.test(file))await cp(resolve(root,'drizzle',file),join(target,'drizzle',file));
 await mkdir(join(target,'app/admin'),{recursive:true});await cp(resolve(root,'app/admin/template.html'),join(target,'app/admin/template.html'));
 await mkdir(join(target,'scripts'));for(const name of ['server-admin.mjs','backup-data.mjs'])await cp(resolve(root,'scripts',name),join(target,'scripts',name));
 await cp(resolve(root,'deploy/README.md'),join(target,'README.md'));
 await writeFile(join(target,'package.json'),JSON.stringify({name:'intello-server',private:true,type:'module',engines:{node:'>=24'},scripts:{start:'node server/node-server.mjs'}},null,2)+'\n');
 async function normalize(dir){await chmod(dir,0o755);for(const name of await readdir(dir)){const path=join(dir,name),info=await lstat(path);if(info.isSymbolicLink())throw Error('部署包不接受符号链接');if(info.isDirectory())await normalize(path);else await chmod(path,name.endsWith('.sh')?0o755:0o644)}}await normalize(target);
 await mkdir(output,{recursive:true});const archive=join(output,'intello-aliyun.tar.gz'),r=spawnSync('tar',['--owner=0','--group=0','--numeric-owner','-czf',archive,'-C',stage,'intello'],{stdio:'inherit'});if(r.status!==0)throw Error('打包失败');
 const checksum=createHash('sha256').update(await readFile(archive)).digest('hex');await writeFile(archive+'.sha256',checksum+'  intello-aliyun.tar.gz\n');
 console.log('部署包：'+archive);console.log('SHA256：'+checksum);
}finally{await rm(stage,{recursive:true,force:true})}
