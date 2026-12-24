// 影片页场次折叠（2026-12-04）：多于 4 场只显示前 3 场 +「展开其余 N 场」，网站与小程序同一规则
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.join(__dirname,'..'),base=require('./full-data.js'),U=require('../miniprogram/utils/util.js'),L=require('../shared/library.js'),P=require('../shared/premiere.js'),A=require('../shared/aspect-ratio.js');
const data=JSON.parse(JSON.stringify(base)),app={globalData:{data},onData:()=>()=>{}},picked=new Set();
function load(name){let definition;vm.runInNewContext(fs.readFileSync(path.join(root,'miniprogram/pages',name,name+'.js'),'utf8'),{
 Page:p=>definition=p,getApp:()=>app,require:n=>n.endsWith('/festival-scope.js')?require('../miniprogram/utils/festival-scope.js'):n.endsWith('/remind.js')?{ask(){},cancel(){},has(){return false},hasWant(){return false},refresh(){},syncTmpl(){},tmpl(){return ''}}:n.endsWith('/stats.js')?{stat(){},flush(){}}:n.endsWith('/want.js')?{all:()=>({}),isOn:()=>false,newCount:()=>0,markSeen(){},onChange:()=>()=>{}}:n.endsWith('/util.js')?U:n.endsWith('/moods.js')?require('../shared/moods.js'):n.endsWith('/library.js')?L:n.endsWith('/premiere.js')?P:n.endsWith('/aspect-ratio.js')?A:n.endsWith('/plan.js')?{get:()=>picked,onChange:()=>()=>{}}:n.endsWith('/watched.js')?{all:()=>({}),onChange:()=>()=>{}}:n.endsWith('/directors.js')?require('../miniprogram/utils/directors.js'):n.endsWith('/myposter.js')?{pick:()=>'',artOf:()=>[]}:{tr:x=>x,dict:()=>({}),isEn:()=>false},
 wx:{setNavigationBarTitle(){}}});return {...definition,data:JSON.parse(JSON.stringify(definition.data)),setData(o,done){Object.assign(this.data,o);if(done)done();}};}
const programme=load('programme');programme.id='cinema-2026';programme.buildEvents=()=>{};programme.build();
assert(!data.shows.some(s=>s.v==='cn-release-archive'||s.archive),'unverified screenings must not enter the timetable');
const detail=load('film');detail.buildMine=()=>{};detail.fitHero=()=>{};
// 造一部 7 场、一部 4 场的未来影片
const [big,small]=data.films.filter(f=>f.min&&!f.ev).slice(0,2),v=data.venues[0];
data.shows=data.shows.filter(s=>s.id!==big.id&&s.id!==small.id);
const futY=new Date().getUTCFullYear()+1;
for(let i=0;i<7;i++)data.shows.push({id:big.id,p:big.prog,year:futY,d:'12/'+(24+Math.floor(i/2)),t:(10+i)+':00',v:v.id,h:v.halls[0].id});
for(let i=0;i<4;i++)data.shows.push({id:small.id,p:small.prog,year:futY,d:'12/28',t:(10+i*3)+':00',v:v.id,h:v.halls[0].id});
detail.id=big.id;detail.build();let m=detail.data.shMore;
assert.equal(detail.data.shows.length,7);assert.equal(m.fold,true);assert.equal(m.open,false);assert.equal(m.show,3);assert.equal(m.txt,'展开其余 4 场');assert.equal(m.span,'12/25–12/27');
detail.shOpen=true;detail.build();assert.equal(detail.data.shMore.open,true);
detail.id=small.id;detail.shOpen=false;detail.build();assert.equal(detail.data.shMore.fold,false,'4 场不折叠');
const wxml=fs.readFileSync(path.join(root,'miniprogram/pages/film/film.wxml'),'utf8');
assert(wxml.includes('index < shMore.show')&&wxml.includes('aria-expanded="{{shMore.open}}"')&&wxml.includes('bindtap="shToggle"'));
// 网站：同样阈值，按钮带 aria-expanded / aria-controls，折叠部分用 hidden
const web=fs.readFileSync(path.join(root,'js/film-detail.js'),'utf8');
assert(/const SH_FOLD=4,SH_SHOW=3/.test(web)&&web.includes('aria-controls="fd-showmore"')&&web.includes('aria-expanded="${open}"')&&web.includes('" hidden"'));
assert(fs.readFileSync(path.join(root,'app.css'),'utf8').includes('.fd-shfold'));
console.log('PASS: screening list folds after 4 shows (first 3 + "展开其余 N 场") on web and mini-program; 4 shows stay unfolded.');
