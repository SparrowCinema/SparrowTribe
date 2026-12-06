// Conservative Pages capacity check, before uploading generated site. Excludes Git metadata and dependencies only.
const fs=require('fs'), path=require('path');
let total=0, poster=0;
function walk(dir,rel=''){
  for(const e of fs.readdirSync(dir,{withFileTypes:true})){
    if(e.name==='.git'||e.name==='node_modules')continue;
    const p=path.join(dir,e.name),r=rel?rel+'/'+e.name:e.name;
    if(e.isDirectory())walk(p,r);
    else if(e.isFile()){const n=fs.statSync(p).size;total+=n;if(r.startsWith('posters/'))poster+=n;}
  }
}
walk(path.join(__dirname,'..'));
console.log('Pages conservative size:',Math.ceil(total/1e6)+' MB; posters:',Math.ceil(poster/1e6)+' MB');
if(total>750e6)console.warn('Pages nearing 1 GB; move poster assets to object storage before increasing catalogue size');
if(total>1e9){console.error('Pages content exceeds conservative 1 GB capacity budget');process.exitCode=1;}
