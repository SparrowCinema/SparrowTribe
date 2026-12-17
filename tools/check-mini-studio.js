const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'../miniprogram/packages/festival');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const storage=new Map(),wx={getStorageSync:k=>storage.get(k),setStorageSync:(k,v)=>storage.set(k,v)};
const deps={'./util.js':{keyOf:s=>s.k,showIso:s=>s.d,progForShow:s=>({id:s.p}),thumb:f=>f.id,poster:f=>f.id},
  './library.js':{catalogueFilm:f=>!f.ev&&!f.screeningParts},'./growth.js':require('../miniprogram/utils/growth.js'),
  './ecosystem.js':require('../miniprogram/utils/ecosystem.js'),
  './watched.js':{all:()=>({})},'./dates.js':require('../miniprogram/packages/festival/dates.js'),'./i18n.js':{isEn:()=>false},'./share-make.js':{}};
function run(name,app={}){
  const mod={};
  new vm.Script('(function(module,require,wx,Page,getApp){'+read(name)+'\n})').runInThisContext()(mod,p=>deps['./'+path.basename(p)],wx,x=>mod.exports=x,()=>app);
  return mod.exports;
}
const scope=deps['./festival-scope.js']=run('../../utils/festival-scope.js');
deps['./festival-journal.js']=run('../../utils/festival-journal.js');
const P=deps['./print.js']=run('print.js');
const M=deps['./model.js']=run('model.js');
deps['./draw.js']=run('draw.js');
for(const page of ['studio','calendar']){
  const ctl=run(page+'.js');
  for(const m of read(page+'.wxml').matchAll(/bind\w+="(\w+)"/g))assert.equal(typeof ctl[m[1]],'function',m[1]);
}
const p={id:'test-2026',members:['b'],sections:{a:['主竞赛'],b:['展映']}},films=[{id:'a',cn:'片A',dir:'甲',c:'法国',year:2025,min:100,prog:p.id},{id:'b',cn:'片B',dir:'乙',c:'日本',year:2024,min:120},{id:'group',screeningParts:['c']},{id:'c',cn:'片C',dir:'丙',c:'中国',year:2026,min:95},{id:'evt',ev:true}];
const idx={F:Object.fromEntries(films.map(f=>[f.id,f])),VN:{v:{city:'三亚'}},progOf:f=>({id:f.prog})};
const d='2026-12-06',data={films,shows:['a','group','evt'].map(id=>({id,p:p.id,k:id,v:'v',d}))};
const watched={a:{d,r:9,k:'a'},b:{d,r:8,k:'a'},c:{d,r:7,k:'group'}};
assert.equal(scope.screenings(p,data,idx).length,2);
const r=M.edition(p,data,idx,watched);
assert.deepEqual(r.films.map(f=>f.id),['a','b','c']);
assert.deepEqual(r.state.here,['a','c']);assert.deepEqual(r.state.elsewhere,['b']);
const s=r.state;s.top=['c','a'];s.style='review';s.picks={surprise:'a',moment:'海边散场'};
M.change(s,['a'],'elsewhere');assert.deepEqual(s.top,['c']);
assert.deepEqual(s.here,['c']);assert.equal(watched.a.k,'a');
M.write(p.id,s);{const back=M.read(p.id);assert(/^\d{4}-\d{2}-\d{2}$/.test(back.savedAt));assert(back.t>0,'保存时记下修改时间（随档案同步）');delete back.savedAt;delete back.t;assert.deepEqual(back,s);}
assert.deepEqual(s.deckHidden,['ratings','stamps']);
assert(scope.isEdition(p)===/-20\d\d$/.test(p.id));
// 分享链接 v2：4 位片码，网页和小程序算法一致
assert.equal(M.shortCode('abc'),'igaz');
{const code=M.encodeRecap(p,s,'',r.films),o=JSON.parse(Buffer.from(code.replace(/-/g,'+').replace(/_/g,'/'),'base64').toString());assert.equal(o.v,2);assert.equal(o.h.length,4*s.here.length);}
s.scope='all';
const m=M.printModel(s,new Map(r.films.map(f=>[f.id,f])),{watched});
assert.deepEqual(m.films.map(f=>f.id),['c','b','a']);
const deck=P.pages({...m,p,photos:[{src:'s1',tag:'影院门头'}],caption:'难忘一届'});
assert(deck.some(x=>x.type==='stats')&&deck.some(x=>x.type==='analysis')&&deck.some(x=>x.type==='closing'));
assert.equal(M.series(p),'test');assert.equal(M.milestones({id:'iffr-2027'}).length,4);
// 影展日期在 data/festival-dates.json：小程序包里的 dates.js 是它的副本（兜底），联网后用 getData v3 带回的那份，改日期不用重新上传小程序
{
  const src=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/festival-dates.json'),'utf8')),iso=/^\d{4}-\d{2}-\d{2}$/;
  delete src.note;assert.deepEqual(require('../miniprogram/packages/festival/dates.js'),src,'run node tools/build-fallback.js after editing data/festival-dates.json');
  for(const e of src.editions){assert.equal(e.length,6,e[0]);assert(iso.test(e[4])&&iso.test(e[5])&&e[4]<=e[5],e[0]);}
  for(const [id,list] of Object.entries(src.milestones))for(const x of list){assert.equal(x.length,3,id);assert(iso.test(x[0])&&x[1]&&x[2],id);}
  for(const [id,x] of Object.entries(src.closing))assert(x.length===2&&x[0]&&x[1],id);
  const live={editions:[['x-2027','测试影展','Test','城','2027-01-01','2027-01-02']],milestones:{'iffr-2027':[['2027-01-10','改过','Changed']]},closing:{'iffr-2027':['尾场','Last day']}};
  const M2=run('model.js',{globalData:{data:{festivalDates:live}}});
  assert.deepEqual(M2.editions().map(e=>e[0]),['x-2027']);
  assert.deepEqual(M2.milestones({id:'iffr-2027',start:'2027-01-28',end:'2027-02-07'}).map(x=>x[1]),['改过','开幕','尾场']);
  assert.equal(M.milestones({id:'hainan-2026',start:'2026-12-06',end:'2027-01-03'}).slice(-1)[0][1],'延长展映结束');
}
const journal=require('../cloudfunctions/plan/journal.js'),docs=new Map();
const db={serverDate:()=>1,collection:()=>({doc:k=>({get:()=>({data:docs.get(k)}),set:o=>docs.set(k,o.data),remove:()=>docs.delete(k)})})};
(async()=>{
 const ctx=new Proxy({measureText:str=>({width:str.length*24}),createLinearGradient:()=>({addColorStop(){}})},{get:(t,k)=>t[k]||(()=>{})});
 const node={getContext:()=>ctx,createImage:()=>({width:300,height:450,set src(v){this.onload();}})};
 const sizes=[];
 wx.createSelectorQuery=()=>({in(){return this;},select(){return this;},fields(){return this;},exec(cb){cb([{node}]);}});
 wx.canvasToTempFilePath=o=>{sizes.push([o.destWidth,o.destHeight]);o.success({tempFilePath:'test.jpg'});};
 const page={code:Promise.resolve('code'),model:()=>({...m,p,photos:[{src:'photo',tag:'纸质票根'}],style:'review',caption:'好电影'}),data:{pos:0}};
 for(const mode of ['single','square','story','long','album']){
   const result=await deps['./draw.js'].files(page,mode);
   assert(result.urls.length>=1,mode);
   assert.equal(result.missing,0);
 }
 assert.deepEqual(sizes[0],[1080,1440]);
 assert.deepEqual(sizes[1],[1080,1080]);
 assert.deepEqual(sizes[2],[1080,1920]);
 assert(sizes[3][1]>1800,'bespoke long poster height');
 // 1:1 and 9:16 are photo sets too: one image per deck page, in that frame
 const deckN=deps['./print.js'].pages(page.model()).length;
 assert(deckN>1,'deck has several pages');
 for(const [fmt,size] of [['1:1',[1080,1080]],['9:16',[1080,1920]]]){
   sizes.length=0;
   const set=await deps['./draw.js'].files(page,'album',fmt);
   assert.equal(set.urls.length,deckN,fmt+' set');
   assert(sizes.every(x=>x[0]===size[0]&&x[1]===size[1]),fmt+' frame size');
   sizes.length=0;page.data.pos=1;
   assert.equal((await deps['./draw.js'].files(page,'single',fmt)).urls.length,1);
   assert.deepEqual(sizes[0],size);page.data.pos=0;
 }
 const call=(id,op)=>journal(db,id,{edition:p.id,op,value:{...s,photos:['private']}});
 await call('one','backup');assert.equal((await call('two','restore')).ok,false);
 const res=await call('one','restore');
 assert.equal(res.value.photos,undefined);assert.equal(res.value.style,'review');assert.equal(res.value.picks.surprise,'a');
 assert.equal(M.classifyScreening({k:'x',d:'2026-12-15'},{id:'a',screeningNotes:{x:'延长展映'}},p),'extended');
 assert(M.encodeRecap(p,s,'麻雀影迷').length>20,'encodeRecap produces payload');
 await call('one','delete');assert.equal(docs.size,0);
 console.log('PASS mini festival studio: routes, attendance, 5 themes, screening types, shareable recap, multi-aspect, bespoke long poster and cloud isolation');
})().catch(err=>{console.error(err);process.exitCode=1;});

{
  const prevQuery=wx.createSelectorQuery;
  const page=run('calendar.js',{globalData:{data:{...data,programmes:[]}}});
  page.setData=(o,cb)=>{Object.assign(page.data,o);if(cb)cb();};
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{})});
  let paints=0;
  let measured=0;
  wx.createSelectorQuery=()=>({in(){return this;},select(){return this;},fields(){return this;},
    boundingClientRect(cb){this.rect=cb;return this;},
    exec(cb){if(this.rect){measured++;return this.rect({width:345,height:237});}paints++;cb([{node:{getContext:()=>ctx}}]);}});
  // 地图一次到位：挂载前就算好中心和缩放，不再用 includePoints 动画挪动
  wx.createMapContext=()=>({includePoints(){throw new Error('地图不应再用 includePoints 二次挪动');}});
  page.idx=idx;
  page.archiveRecs=['杭州','嘉兴','柏林','杭州'].map((city,i)=>({city,here:['a','b'],stamped:['a'],
    p:{...p,id:String(i),city,name:'Festival',start:'2026-01-0'+(i+1)}}));
  page.year='2026';page.paintMap();
  assert.deepEqual(page.data.fpCities,['杭州','嘉兴','柏林']);
  assert.equal(page.data.fpMap.lines[0].points.length,3);
  assert.equal(page.data.fpMap.ready,true);assert.equal(measured,1);
  assert(page.data.fpMap.scale>=3&&page.data.fpMap.scale<=10,'缩放级别算出来');
  assert(page.data.fpMap.lng>0&&page.data.fpMap.lng<121&&page.data.fpMap.lat>30&&page.data.fpMap.lat<53,'中心落在杭州到柏林之间');
  const firstMap=page.data.fpMap;page.paintMap();
  assert.equal(page.data.fpMap,firstMap,'足迹没变时不重设地图（联网回调、数据刷新、返回本页都不会拉回去）');
  assert.equal(measured,1,'地图框只量一次');
  assert.equal(page.data.stopList.length,2);
  assert.equal(page.data.stopList[0].stamps,1);
  page.tapStop({detail:{markerId:2}});
  assert.equal(page.fpCity,'嘉兴');
  page.fpOffline=true;page.paintMap();assert.equal(paints,1);
  page.year='2027';page.paintMap();assert.equal(page.data.fpEmpty,true);
  wx.createSelectorQuery=prevQuery;
}
{const cal=fs.readFileSync(path.join(root,'calendar.js'),'utf8');assert(/Print\.routeCard\(/.test(cal)&&!/Print\.routeArt\(/.test(cal),'小程序档案页足迹用纸色印页');assert(!/#153f38|#bd985c|#fff4dc/.test(cal+fs.readFileSync(path.join(root,'calendar.wxss'),'utf8')),'小程序足迹不用墨绿金色');}
{
  // 影展日历：2026 及更早没有片单的届次（柏林、戛纳、釜山 2026 只有日期）不显示，2027 的照常显示「片单待公布」
  const page=run('calendar.js',{globalData:{data:{...data,programmes:[]}}});
  page.setData=(o,cb)=>{Object.assign(page.data,o);if(cb)cb();};
  deps['./util.js'].index=()=>({PG:{},F:{},VN:{},progOf:()=>null});page.timeline=()=>{};
  page.data.view='timeline';page.build();
  delete deps['./util.js'].index;
  const ids=page.recs.map(r=>r.p.id);
  assert(!ids.includes('berlin-2026')&&!ids.includes('cannes-2026')&&!ids.includes('busan-2026'),'2026 没片单的影展不进日历');
  assert(ids.includes('berlin-2027')&&ids.includes('cannes-2027'),'2027 只有日期的届次照常显示');
}
