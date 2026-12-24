#!/usr/bin/env node
// Run one private-art pipeline at a time; each stage owns its validation and provenance.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const args=process.argv.slice(2);
for(let i=0;i<args.length;i++) {
 if(['--check','--dry-run'].includes(args[i]))continue;
 if(args[i]==='--cli'&&args[i+1]&&!args[i+1].startsWith('--')){i++;continue;}
 throw new Error('Use --check, --dry-run, or --cli PATH. Set ARTCRAFT_PYTHON for the combat derivative runtime.');
}
for(const name of ['ability','environment','ui','combat']) {
 console.log('ArtCraft '+name);
 const result=spawnSync(process.execPath,[fileURLToPath(new URL('./build-'+name+'-art.mjs',import.meta.url)),...args],{stdio:'inherit',windowsHide:true});
 if(result.error)throw result.error;
 if(result.status!==0)process.exit(result.status||1);
}
