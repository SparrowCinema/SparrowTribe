// Run locally with Node 20+. No network calls.
import assert from 'node:assert/strict';
import worker from './worker.mjs';
import {readFileSync} from 'node:fs';
const key=readFileSync(new URL('./worker.mjs',import.meta.url),'utf8').match(/const webKey='(\w+)'/)[1];
const origin='https://sparrowcinema.org',env={AMAP_SECURITY_CODE:'fixture'};
const req=(path,ref=origin+'/')=>new Request(origin+'/_AMapService/'+path,{headers:{Referer:ref}});
const result=async path=>worker.fetch(req(path),env);
assert.equal((await worker.fetch(req('ready'),{})).status,503);
assert.equal((await result('ready')).status,204);
assert.equal((await result('v3/place/text?key='+key)).status,404);
assert.equal((await result('v3/log/init?key=wrong')).status,403);
assert.equal((await worker.fetch(req('v3/log/init?key='+key,'https://example.org/'),env)).status,403);
const nativeFetch=globalThis.fetch;
try{
  globalThis.fetch=async url=>{
    assert.equal(url.host,'webapi.amap.com');
    assert.equal(url.searchParams.get('jscode'),env.AMAP_SECURITY_CODE);
    return new Response('ok');
  };
  const res=await result('v4/map/styles?key='+key);
  assert.equal(await res.text(),'ok');
}finally{globalThis.fetch=nativeFetch;}
console.log('PASS route proxy readiness, origin, service allowlist and signing');
