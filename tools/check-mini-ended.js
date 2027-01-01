// Exercise real mini-program render models, including the flag passed into WXML.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.join(__dirname,'..'),base=require('./full-data.js'),U=require('../miniprogram/utils/util.js'),L=require('../shared/library.js'),P=require('../shared/premiere.js'),A=require('../shared/aspect-ratio.js');
const ids=JSON.parse(fs.readFileSync(path.join(root,'docs/world-premiere-2026-11-10-enrichment.json'))).reviewedFilms;
const data=JSON.parse(JSON.stringify(base)),app={globalData:{data},onData:()=>()=>{}},picked=new Set();
function load(name){let definition;vm.runInNewContext(fs.readFileSync(path.join(root,'miniprogram/pages',name,name+'.js'),'utf8'),{
 Page:p=>definition=p,getApp:()=>app,require:n=>n.endsWith('/festival-scope.js')?require('../miniprogram/utils/festival-scope.js'):n.endsWith('/tabbar.js')?require('../miniprogram/utils/tabbar.js'):n.endsWith('/remind.js')?{ask(){},cancel(){},has(){return false},hasWant(){return false},refresh(){},syncTmpl(){},tmpl(){return ''}}:n.endsWith('/stats.js')?{stat(){},flush(){}}:n.endsWith('/want.js')?{all:()=>({}),isOn:()=>false,newCount:()=>0,markSeen(){},onChange:()=>()=>{}}:n.endsWith('/util.js')?U:n.endsWith('/moods.js')?require('../shared/moods.js'):n.endsWith('/library.js')?L:n.endsWith('/catalog-scale.js')?require('../miniprogram/utils/catalog-scale.js'):n.endsWith('/premiere.js')?P:n.endsWith('/aspect-ratio.js')?A:n.endsWith('/plan.js')?{get:()=>picked,onChange:()=>()=>{}}:n.endsWith('/watched.js')?{all:()=>({}),onChange:()=>()=>{}}:n.endsWith('/directors.js')?require('../miniprogram/utils/directors.js'):n.endsWith('/myposter.js')?{pick:()=>'',artOf:()=>[]}:{tr:x=>x,dict:()=>({}),isEn:()=>false},
 wx:{setNavigationBarTitle(){}}});return {...definition,data:JSON.parse(JSON.stringify(definition.data)),setData(o,done){Object.assign(this.data,o);if(done)done();}};}
// Keep cinema-2026 active and simulated screenings in the future after the 2026 programme ends.
const originalNow=Date.now;
try {
  Date.now=()=>new Date(2026,11,30,12,0).getTime();
  const programme=load('programme');programme.id='cinema-2026';programme.buildEvents=()=>{};programme.build();
  assert(!data.shows.some(s=>s.v==='cn-release-archive'||s.archive),'unverified screenings must not enter the timetable');
  const films=load('films');films.onLoad();films.data.pf='cinema-2026';films.build();const cinema=films.data.secs.find(x=>x.id==='cinema-2026');assert(cinema);
  for(const id of ids){assert(programme.data.gone.some(f=>f.id===id),id+' must be archived on programme page');assert(!programme.data.films.some(f=>f.id===id),id+' must not be upcoming');assert((films._rows.gone['cinema-2026']||[]).some(f=>f.id===id)&&cinema.goneN===films._rows.gone['cinema-2026'].length,id+' must be archived in film catalogue');assert(!cinema.live.some(f=>f.id===id));}
  const detail=load('film');detail.buildMine=()=>{};detail.fitHero=()=>{};
  const idx=U.index(data);
  for(const id of ids){detail.id=id;detail.build();assert.equal(detail.data.f.ended,true,id+' archive flag must reach WXML');const otherLive=data.shows.filter(s=>s.id===id&&s.p!=='cinema-2026'&&!U.ended(s,idx));if(otherLive.length){assert.equal(detail.data.cnt,otherLive.length+' 场');assert.equal(detail.data.shows.length,otherLive.length);}else{assert.equal(detail.data.cnt,'已下映');assert.equal(detail.data.shows.length,0);}}
  // An unscheduled film without the flag remains pending; a genuine future show wins over an old flag.
  for(const id of ids)data.films.find(f=>f.id===id).ended=true;
  const sample=data.films.find(f=>ids.includes(f.id));data.shows=data.shows.filter(s=>s.id!==sample.id);sample.ended=false;programme.build();assert(programme.data.films.some(f=>f.id===sample.id));detail.id=sample.id;detail.build();assert.equal(detail.data.f.ended,false);assert.equal(detail.data.cnt,'0 场');
  sample.ended=true;const v=data.venues[0];data.shows.push({id:sample.id,p:'cinema-2026',d:'12/30',t:'23:59',v:v.id,h:v.halls[0].id});
  programme.build();assert(programme.data.films.some(f=>f.id===sample.id),'real upcoming screenings must remain visible');
} finally {
  Date.now=originalNow;
}
// The cloud response's slim form must preserve this lightweight classification field.
const cloud=fs.readFileSync(path.join(root,'cloudfunctions/getData/index.js'),'utf8'),start=cloud.indexOf('const HEAVY ='),end=cloud.indexOf('// 诊断模式',start),ctx=vm.createContext({});
vm.runInContext(cloud.slice(start,end)+'\nthis.result=slim({films:[{id:"archived",ended:true,syn:"plot"}],shows:[]});',ctx);assert.equal(ctx.result.films[0].ended,true);
assert(fs.readFileSync(path.join(root,'miniprogram/pages/film/film.wxml'),'utf8').includes('f.ended'));
console.log('PASS: 21 ended films (no archive shows) in real mini-program programme, catalogue and detail models; pending/upcoming precedence and cloud response flag retention.');
