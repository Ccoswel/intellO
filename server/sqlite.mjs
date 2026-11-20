import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync,readdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const defaultMigrations=fileURLToPath(new URL('../drizzle/',import.meta.url));
class Statement{
 constructor(database,sql,args=[]){this.database=database;this.sql=sql;this.args=args}
 bind(...args){return new Statement(this.database,this.sql,args)}
 execute(method){const s=this.database.raw.prepare(this.sql);if(method==='first'){const r=s.get(...this.args);return r?{...r}:null}if(method==='all')return {results:s.all(...this.args).map(r=>({...r})),success:true};const result=s.run(...this.args);return {success:true,meta:{changes:Number(result.changes),last_row_id:Number(result.lastInsertRowid)}}}
 async first(column){const row=this.execute('first');return column?row?.[column]??null:row}
 async all(){return this.execute('all')}
 async run(){return this.execute('run')}
}
export function openDatabase(filename,{migrate=true,migrationsDirectory=defaultMigrations}={}){
 const file=resolve(filename);mkdirSync(dirname(file),{recursive:true,mode:0o700});
 const raw=new DatabaseSync(file);raw.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
 const database={raw,filename:file,prepare(sql){return new Statement(database,sql)},async batch(statements){raw.exec('BEGIN IMMEDIATE');try{const results=statements.map(s=>{if(!(s instanceof Statement)||s.database!==database)throw new TypeError('Invalid database batch');return s.execute('run')});raw.exec('COMMIT');return results}catch(e){raw.exec('ROLLBACK');throw e}},close(){raw.close()}};
 try{if(migrate){raw.exec('CREATE TABLE IF NOT EXISTS _intello_migrations(name TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at INTEGER NOT NULL)');for(const name of readdirSync(migrationsDirectory).filter(n=>/^\d+_[\w-]+\.sql$/.test(n)).sort()){
  const sql=readFileSync(resolve(migrationsDirectory,name),'utf8'),checksum=createHash('sha256').update(sql).digest('hex');raw.exec('BEGIN IMMEDIATE');try{const previous=raw.prepare('SELECT checksum FROM _intello_migrations WHERE name=?').get(name);if(previous){if(previous.checksum!==checksum)throw Error('已应用的迁移被修改：'+name)}else{raw.exec(sql);raw.prepare('INSERT INTO _intello_migrations(name,checksum,applied_at) VALUES(?,?,?)').run(name,checksum,Date.now())}raw.exec('COMMIT')}catch(e){raw.exec('ROLLBACK');throw e}
 }}return database}catch(e){raw.close();throw e}
}
