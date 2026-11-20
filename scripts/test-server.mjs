import {spawnSync} from 'node:child_process';
for(const name of ['accounts','management','registration','node-server']){const result=spawnSync(process.execPath,['tests/'+name+'.mjs'],{stdio:'inherit',env:{...process.env,INTELLO_TEST_SQLITE:'1'}});if(result.status!==0)process.exit(result.status||1)}
