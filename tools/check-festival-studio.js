// Run with node tools/check-festival-studio.js
const assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('./web-source').appJS();
const extract=name=>source.slice(source.indexOf('const '+name),source.indexOf('\n})();',source.indexOf('const '+name))+6);
const p={id:'test-2026',name:'影展',members:['other'],start:'2026-01-01',end:'2026-01-04',sections:{a:['主竞赛'],b:['主竞赛'],other:['展映']}};
const films=['a','b','other','activity','x'].map((id,i)=>({id,cn:'影片'+i,dir:'导演'+i,c:'法国',year:2024+i,min:90+i*15,moods:['浪漫','慢节奏'],ev:i===3,prog:i<2?p.id:'another'}));
const fake={document:{addEventListener(){}},Blob,TextEncoder,TextDecoder,btoa,atob,LANG:'zh',editionOf:()=>'',catalogueFilms:()=>films,
  F:Object.fromEntries(films.map(f=>[f.id,f])),keyOf:s=>s.key,showIso:s=>s.d,resolveKey:k=>k,
  watched:{a:{d:'2026-01-01',r:9,k:'1'},b:{d:'2026-01-01',r:7,k:'2'},other:{d:'2025-12-31',r:8,k:''}},
  saveWatched(){fake._saved=(fake._saved||0)+1;},todayISO:()=>'2026-01-05',
  fetch:async url=>({ok:url==='data/festival-dates.json',json:async()=>JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname,'..',url),'utf8'))}),
  SparrowGrowth:{views:r=>[r]},SparrowFestivalPrint:require('../shared/festival-print.js'),SparrowEcosystem:require('../shared/ecosystem.js'),filmOrder:()=>0,progShows:()=>[{id:'a',key:'1',d:'2026-01-01'},{id:'activity',key:'2',d:'2026-01-01'}]};
const [studio,print]=vm.runInNewContext(extract('FestivalPrint')+'\n'+extract('FestivalStudio')+'\n;[FestivalStudio,FestivalPrint]',fake);
const pool=studio.filmsFor(p);
assert.deepEqual(pool.map(f=>f.id),['a','b','other']);
const prior=studio.prior(p,pool);
assert.equal(prior.seen.size,3);assert.deepEqual([...prior.here],['a']);
const clean=studio.clean({here:['b','b','a','activity'],elsewhere:['a','other'],top:['a','other','b','a'],style:'passport',posterTone:'light',coverSource:'collage',coverFocus:'top',picks:{surprise:'a',moment:'散场后看海'},deckHidden:['stamps']},pool);
assert.equal(clean.top.join(','),'a,b');assert.equal(clean.elsewhere.join(','),'other');
assert.equal(clean.style,'passport');assert.equal(clean.posterTone,'light');assert.equal(clean.coverSource,'collage');assert.equal(clean.coverFocus,'top');
assert.equal(clean.picks.surprise,'a');assert.equal(clean.deckHidden.join(','),'stamps');
assert.equal(studio.milestones(p).length,2);
// Letterboxd CSV 导入：会期内归入本届观看，会期外归入别处看过
const lbRes=studio.importLetterboxd('Date,Name,Year,Letterboxd URI,Rating\n2026-01-02,影片0,2024,,4.5\n2025-11-01,影片1,2025,,4\n',p,pool);
assert.equal(lbRes.here.join(','),'a');assert.equal(lbRes.elsewhere.join(','),'b');
// 同步到观影护照：只补未盖章影片，不改已有评分和日期
fake.watched.x={del:1,t:1};
const added=studio.syncToPassport(p,['a','x']);
assert.equal(added,1);assert.equal(fake.watched.a.r,9);assert.equal(fake.watched.x.d,'2026-01-04');
// 影展日期读 data/festival-dates.json：读到后海南闭幕那天叫「延长展映结束」，IFFR 多出 4 个节点
(async()=>{
  await studio.loadDates();
  const hn=studio.milestones({id:'hainan-2026',start:'2026-12-06',end:'2027-01-03'});
  assert.equal(hn.length,5);assert.equal(hn[hn.length-1][1],'延长展映结束');
  assert.equal(studio.milestones({id:'iffr-2027',start:'2027-01-28',end:'2027-02-07'}).length,6);
  assert.equal(studio.milestones(p).length,2);
})().catch(e=>{console.error(e);process.exit(1);});
const c=new Proxy({measureText:t=>({width:String(t).length*28}),createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})});
for(const style of ['passport','paper','poster','ticket','review']){
  const m={style,p,films:Array(12).fill(films[0]),allFilms:pool,photos:[{img:{width:640,height:960},tag:'影院门头'}],top:pool,
    holderName:'麻雀影迷',posterTone:style==='poster'?'light':'dark',coverSource:'collage',coverFocus:'top',accentColor:'#c45c3e',
    cache:new Map(),caption:'影'.repeat(24),watched:fake.watched,picks:{surprise:'a',favDir:'导演0',moment:'海边夜场'}};
  const parts=print.pages(m);
  assert(parts.some(x=>x.type==='cover')&&parts.some(x=>x.type==='stats')&&parts.some(x=>x.type==='analysis')&&parts.some(x=>x.type==='closing'));
  for(const page of parts)print.paint({getContext:()=>c},m,page);
  print.paintSquare({getContext:()=>c},m);
  print.paintStory({getContext:()=>c},m);
  assert(print.longHeight(m)>1800);
  print.paintLong({getContext:()=>c},m);
  assert.equal(print.pages({...m,films:[]}).length,0);
}
assert.equal(print.zip([new Uint8Array([1,2,3])]).type,'application/zip');
// 第三阶段：放映类型识别与纯前端可访问分享页编码往返
assert.equal(studio.classifyScreening({d:'2026-01-02',k:'1'},{id:'a',screeningNotes:{'1':'媒体场'}},p),'press');
assert.equal(studio.classifyScreening({d:'2026-01-02',k:'2'},{id:'ev1',ev:true,cn:'导演大师班'},p),'masterclass');
const encoded=studio.encodeRecap(p,{here:['a','b'],elsewhere:['other'],top:['a'],caption:'难忘的一届',picks:{surprise:'a'}},'麻雀影迷');
const decoded=studio.decodeRecap(encoded,p);
assert.equal(encoded.length<200,true);
// 旧版 v1 链接仍能打开
const v1=Buffer.from(JSON.stringify({v:1,e:'test-2026',h:['a'],x:[],t:[],p:{}})).toString('base64');
assert.equal(studio.decodeRecap(v1).h.join(','),'a');
assert.equal(decoded.e,'test-2026');assert.equal(decoded.n,'麻雀影迷');assert.equal(decoded.q,'难忘的一届');assert.equal(decoded.h.join(','),'a,b');assert.equal(decoded.x.join(','),'other');assert.equal(decoded.t.join(','),'a');assert.equal(decoded.p.surprise,'a');
console.log('PASS festival studio: attribution, ranks, 5 themes, Letterboxd, screening types, shareable recap URL, 9-page deck & bespoke long poster');

// Two or more cities generate cards in chronological batches of 12.
const points=Array.from({length:13},(_,i)=>({city:'City '+i,date:'2026-01-02'}));
const journal={p,films:pool,photos:[],top:[],watched:{},footprint:{year:'2026',points,cities:13,festivals:13,films:20}};
const cards=print.pages(journal).filter(x=>x.type==='footprint');
assert.equal(cards.map(x=>x.offset).join(','),'0,12');
const drawn=[];c.fillText=s=>drawn.push(s);
for(const card of cards)print.paint({getContext:()=>c},journal,card);
assert.deepEqual(drawn.filter(x=>/^City /.test(x)),points.map(p=>p.city));
const mini=require('../miniprogram/packages/festival/print.js');
assert.equal(print.paintPage.toString(),mini.paintPage.toString(),'1:1 / 9:16 组图两端同一套');
// 两端同一份画布引擎（2026-12-13）：小程序那份由 build-fallback 从 shared/festival-print.js 复制
{const fs=require('node:fs'),pa=require('node:path'),sh=fs.readFileSync(pa.join(__dirname,'../shared/festival-print.js'),'utf8'),mp=fs.readFileSync(pa.join(__dirname,'../miniprogram/packages/festival/print.js'),'utf8');
 assert(mp.endsWith(sh),'miniprogram/packages/festival/print.js 不是 shared/festival-print.js 的副本，运行 node tools/build-fallback.js');
 assert(fs.readFileSync(pa.join(__dirname,'../js/festival-print.js'),'utf8').split('\n').length<120,'js/festival-print.js 只放网站专用的导出，绘图写进 shared/festival-print.js');
 for(const k of Object.keys(mini))assert.equal(typeof print[k],typeof mini[k],'网站 FestivalPrint 缺 '+k);}
for(const [fmt,size] of [['1:1',[1080,1080]],['9:16',[1080,1920]],['3:4',[1080,1440]]])assert.equal(print.frameSize(fmt).join('x'),size.join('x'));
{
  const sj={...journal,films:pool.slice(0,3),top:[],caption:'好电影'},deck=print.pages(sj),seen=[];
  assert(deck.length>1);
  for(const fmt of ['1:1','9:16'])deck.forEach((part,i)=>{seen.length=0;c.fillText=s=>seen.push(s);print.paintPage({getContext:()=>c},sj,part,fmt,i,deck.length);
    if(part.type!=='cover')assert(seen.includes(String(i+1).padStart(2,'0')+' / '+String(deck.length).padStart(2,'0')),fmt+' page number');});
}
assert.equal(print.routeArt.toString(),mini.routeArt.toString());
assert.equal(print.routeCard.toString(),mini.routeCard.toString());
const rd=f=>require('node:fs').readFileSync(require('node:path').join(__dirname,'..',f),'utf8'),studioSrc=rd('js/festival-studio.js');
assert(/fmt-1:1',lang\('1:1 组图'/.test(studioSrc)&&/fmt-9:16',lang\('9:16 组图'/.test(studioSrc),'1:1、9:16 标成组图');
assert(/FestivalPrint\.routeCard\(/.test(studioSrc)&&!/FestivalPrint\.routeArt\(/.test(studioSrc),'档案页足迹用纸色印页 routeCard');
assert(/HIDE_NO_LIST_UNTIL='2026'/.test(studioSrc)&&/yearOf\(p\)>HIDE_NO_LIST_UNTIL\|\|listed\(p\)/.test(studioSrc),'网页影展日历隐藏 2026 没片单的届次');
assert(!/#153f38|#bd985c/.test(rd('styles/festival-studio.css')),'档案页不再用墨绿金色');
assert(!extract('FestivalStudio').includes('fs-fp-grid'));
const links=vm.runInNewContext(extract('FestivalStudio').replace('return {entry,stickyBar','return {mapLinks,entry,stickyBar')+'\nFestivalStudio.mapLinks',
  {...fake,esc:s=>s})(points.map((p,i)=>({...p,lat:30,lon:112+i})));
assert.equal((links.match(/uri\.amap\.com/g)||[]).length,2);
assert(links.includes('City%2012'));

