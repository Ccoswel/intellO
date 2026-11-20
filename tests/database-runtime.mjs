import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
export async function createDatabaseRuntime(){
 if(process.env.INTELLO_TEST_SQLITE==='1'){const {openDatabase}=await import('../server/sqlite.mjs'),dir=await mkdtemp(join(tmpdir(),'intello-api-test-')),db=openDatabase(join(dir,'test.sqlite'),{migrate:false});return {async getD1Database(){return db},async dispose(){db.close();await rm(dir,{recursive:true,force:true})}}}
 const {Miniflare}=await import('miniflare');return new Miniflare({modules:true,script:'export default {fetch(){return new Response("test")}}',compatibilityDate:'2026-05-15',d1Databases:['DB']});
}
