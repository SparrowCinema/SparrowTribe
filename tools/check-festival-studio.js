// Run with node tools/check-festival-studio.js
const assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('./web-source').appJS();
const extract=name=>source.slice(source.indexOf('const '+name),source.indexOf('\n})();',source.indexOf('const '+name))+6);
const p={id:'test-2026',name:'影展',members:['other'],start:'2026-01-01',end:'2026-01-04'};
const films=['a','b','other','activity','x'].map((id,i)=>({id,cn:'影片'+i,ev:i===3,prog:i<2?p.id:'another'}));
const fake={document:{addEventListener(){}},Blob,LANG:'zh',editionOf:()=>'',catalogueFilms:()=>films,
  F:Object.fromEntries(films.map(f=>[f.id,f])),keyOf:s=>s.key,showIso:s=>s.d,resolveKey:k=>k,
  watched:{a:{d:'2026-01-01',k:'1'},b:{d:'2026-01-01',k:'2'},other:{d:'2025-12-31',k:''}},
  SparrowGrowth:{views:r=>[r]},filmOrder:()=>0,progShows:()=>[{id:'a',key:'1',d:'2026-01-01'},{id:'activity',key:'2',d:'2026-01-01'}]};
const [studio,print]=vm.runInNewContext(extract('FestivalPrint')+'\n'+extract('FestivalStudio')+'\n;[FestivalStudio,FestivalPrint]',fake);
const pool=studio.filmsFor(p);
assert.deepEqual(pool.map(f=>f.id),['a','b','other']);
const prior=studio.prior(p,pool);
assert.equal(prior.seen.size,3);assert.deepEqual([...prior.here],['a']);
const clean=studio.clean({here:['b','b','a','activity'],elsewhere:['a','other'],top:['a','other','b','a']},pool);
assert.equal(clean.top.join(','),'a,b');assert.equal(clean.elsewhere.join(','),'other');
assert.equal(studio.milestones(p).length,2);
const c=new Proxy({measureText:t=>({width:String(t).length*28}),createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})});
for(const style of ['paper','poster','ticket']){
  const m={style,p,films:Array(30).fill(films[0]),photos:Array(9).fill({width:640,height:960}),top:pool,cache:new Map(),caption:'影'.repeat(48)};
  const parts=print.pages(m);
  assert.equal(parts.length,9);
  assert.equal(parts.filter(x=>x.type==='list').flatMap(x=>x.films).length,30);
  for(const page of parts)print.paint({getContext:()=>c},m,page);
  assert.equal(print.pages({...m,films:[]}).length,0);
}
assert.equal(print.zip([new Uint8Array([1,2,3])]).type,'application/zip');
console.log('PASS festival studio: attribution, ranks, programme scope and 3:4 pages');
