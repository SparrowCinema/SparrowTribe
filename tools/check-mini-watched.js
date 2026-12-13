// 小程序观影护照存储：别名迁移真的会写入；批量记进护照只保存、只同步一次
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../miniprogram/utils/watched.js'),'utf8');
function load(){
  const storage=new Map(),calls=[];
  const wx={getStorageSync:k=>storage.get(k),setStorageSync:(k,v)=>storage.set(k,JSON.parse(JSON.stringify(v))),
    cloud:{callFunction:o=>{calls.push(o.data);return Promise.resolve({});}}};
  const deps={'./taste.js':{cleanFields:()=>({})},'./util.js':{}};
  const mod={};
  new vm.Script('(function(module,require,wx){'+src+'\n})').runInThisContext()(mod,p=>deps[p],wx);
  return {W:mod.exports,storage,calls};
}
{
  const {W,storage,calls}=load();
  storage.set('sk-watched-v1',{old:{d:'2026-12-06',r:8,k:'s1',t:5}});
  W.migrate({old:'new'});
  const saved=storage.get('sk-watched-v1');
  assert.equal(saved.new.d,'2026-12-06');assert.equal(saved.new.r,8);
  assert.equal(saved.old.del,1);assert(saved.old.t>5);
  assert.equal(W.get('old'),null);assert.equal(W.get('new').r,8);
  assert.equal(calls.length,1);
}
{
  const {W,storage,calls}=load();
  W.setMany({a:{d:'2026-12-07',r:0,k:''},b:{d:'2026-12-07'},c:{d:'2026-12-07',r:9,k:'x'}});
  assert.equal(calls.length,1,'one cloud sync for a batch');
  const saved=storage.get('sk-watched-v1');
  assert.deepEqual(Object.keys(saved).sort(),['a','b','c']);
  assert.equal(saved.b.r,0);assert.equal(saved.b.k,'');assert.equal(saved.c.r,9);assert(saved.a.t>0);
  W.setMany({});assert.equal(calls.length,1,'empty batch does nothing');
}
console.log('PASS mini watched: alias migration saves, batch passport write syncs once');
