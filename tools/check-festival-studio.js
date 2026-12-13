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
  SparrowGrowth:{views:r=>[r]},SparrowEcosystem:require('../shared/ecosystem.js'),filmOrder:()=>0,progShows:()=>[{id:'a',key:'1',d:'2026-01-01'},{id:'activity',key:'2',d:'2026-01-01'}]};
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
// 影展足迹：国内城市画在真实地图上（高德瓦片），国外城市列在「远行」里
{const sp=print.footprintSplit({points:[{city:'平遥',lat:37.2,lon:112.18},{city:'三亚',lat:18.25,lon:109.51},{city:'柏林',lat:52.52,lon:13.4}]});
assert.deepEqual(sp.near.map(x=>x.city),['平遥','三亚']);assert.deepEqual(sp.far.map(x=>x.city),['柏林']);assert.equal(sp.china,true);
const one=print.footprintSplit({points:[{city:'柏林',lat:52.52,lon:13.4}]});assert.equal(one.near.length,1);assert.equal(one.china,false);
assert(/function footprintMap\(/.test(source)&&/is\.autonavi\.com\/appmaptile/.test(source.slice(source.indexOf('function footprintMap')-800)),'footprint card uses the AMap tile map');
assert(!/footprintSVG/.test(source),'old grid-only footprint SVG removed');}
console.log('PASS festival studio: attribution, ranks, 5 themes, Letterboxd, screening types, shareable recap URL, 9-page deck & bespoke long poster, footprint on a real map');
