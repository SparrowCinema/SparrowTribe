const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'../miniprogram/packages/festival');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const storage=new Map(),wx={getStorageSync:k=>storage.get(k),setStorageSync:(k,v)=>storage.set(k,v)};
const deps={'./util.js':{keyOf:s=>s.k,showIso:s=>s.d,progForShow:s=>({id:s.p}),thumb:f=>f.id,poster:f=>f.id},
  './library.js':{catalogueFilm:f=>!f.ev&&!f.screeningParts},'./growth.js':require('../miniprogram/utils/growth.js'),
  './watched.js':{all:()=>({})},'./i18n.js':{isEn:()=>false},'./share-make.js':{}};
function run(name){
  const mod={};
  new vm.Script('(function(module,require,wx,Page,getApp){'+read(name)+'\n})').runInThisContext()(mod,p=>deps['./'+path.basename(p)],wx,x=>mod.exports=x,()=>({}));
  return mod.exports;
}
const scope=deps['./festival-scope.js']=run('../../utils/festival-scope.js');
const M=deps['./model.js']=run('model.js'),P=deps['./print.js']=run('print.js');
deps['./draw.js']=run('draw.js');
for(const page of ['studio','calendar']){
  const ctl=run(page+'.js');
  for(const m of read(page+'.wxml').matchAll(/bind\w+="(\w+)"/g))assert.equal(typeof ctl[m[1]],'function',m[1]);
}
const p={id:'test-2026',members:['b']},films=[{id:'a',prog:p.id},{id:'b'},{id:'group',screeningParts:['c']},{id:'c'},{id:'evt',ev:true}];
const idx={F:Object.fromEntries(films.map(f=>[f.id,f])),VN:{v:{city:'三亚'}},progOf:f=>({id:f.prog})};
const d='2026-12-06',data={films,shows:['a','group','evt'].map(id=>({id,p:p.id,k:id,v:'v',d}))};
const watched={a:{d,k:'a'},b:{d,k:'a'},c:{d,k:'group'}};
assert.equal(scope.screenings(p,data,idx).length,2);
const r=M.edition(p,data,idx,watched);
assert.deepEqual(r.films.map(f=>f.id),['a','b','c']);
assert.deepEqual(r.state.here,['a','c']);assert.deepEqual(r.state.elsewhere,['b']);
const s=r.state;s.top=['c','a'];
M.change(s,['a'],'elsewhere');assert.deepEqual(s.top,['c']);
assert.deepEqual(s.here,['c']);assert.equal(watched.a.k,'a');
M.write(p.id,s);assert.deepEqual(M.read(p.id),s);
s.scope='all';
const m=M.printModel(s,new Map(r.films.map(f=>[f.id,f])));
assert.deepEqual(m.films.map(f=>f.id),['c','b','a']);
assert.equal(P.pages({...m,photos:Array(9).fill('src')}).length,6);
assert.equal(M.series(p),'test');assert.equal(M.milestones({id:'iffr-2027'}).length,4);
const journal=require('../cloudfunctions/plan/journal.js'),docs=new Map();
const db={serverDate:()=>1,collection:()=>({doc:k=>({get:()=>({data:docs.get(k)}),set:o=>docs.set(k,o.data),remove:()=>docs.delete(k)})})};
(async()=>{
 const ctx=new Proxy({measureText:str=>({width:str.length*24}),createLinearGradient:()=>({addColorStop(){}})},{get:(t,k)=>t[k]||(()=>{})});
 const node={getContext:()=>ctx,createImage:()=>({width:300,height:450,set src(v){this.onload();}})};
 const sizes=[];
 wx.createSelectorQuery=()=>({in(){return this;},select(){return this;},fields(){return this;},exec(cb){cb([{node}]);}});
 wx.canvasToTempFilePath=o=>{sizes.push([o.destWidth,o.destHeight]);o.success({tempFilePath:'test.jpg'});};
 const page={code:Promise.resolve('code'),model:()=>({...m,p,photos:['photo'],style:'poster'}),data:{pos:1}};
 for(const mode of ['single','album','long']){
   const result=await deps['./draw.js'].files(page,mode);
   assert.equal(result.urls.length,mode==='album'?4:1);
   assert.equal(result.missing,0);
 }
 assert.deepEqual(sizes[0],[1080,1440]);assert.deepEqual(sizes.at(-1),[1080,5760]);
 const call=(id,op)=>journal(db,id,{edition:p.id,op,value:{...s,photos:['private']}});
 await call('one','backup');assert.equal((await call('two','restore')).ok,false);
 assert.equal((await call('one','restore')).value.photos,undefined);
 await call('one','delete');assert.equal(docs.size,0);
 console.log('PASS mini festival studio: routes, attendance, ranks, export and cloud isolation');
})().catch(err=>{console.error(err);process.exitCode=1;});
