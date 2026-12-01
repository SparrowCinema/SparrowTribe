// 排片时刻表「标准 / 总览」两档密度与吸顶影厅表头（2026-12-01，网站与小程序）
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.join(__dirname,'..');
// 固定在海南岛国际电影节期间（12/12 单日 17 个影厅），片库再变也能复现
const realNow=Date.now,hadWx='wx' in global,realWx=global.wx;Date.now=()=>Date.parse('2026-12-06T01:00:00Z');
try{
  const store={};
  global.wx=Object.assign({},realWx||{},{getStorageSync:k=>store[k],setStorageSync:(k,v)=>{store[k]=v;},setNavigationBarTitle(){},showToast(){},getSystemInfoSync:()=>({windowWidth:375})});
  const base=require('./full-data.js'),U=require('../miniprogram/utils/util.js');
  const data=JSON.parse(JSON.stringify(base)),app={globalData:{data},onData:()=>()=>{},chrome(){}};
  const plan={get:()=>new Set(),onChange:()=>()=>{}};
  const dir=path.join(root,'miniprogram/pages/schedule');
  let def;
  const req=n=>n.endsWith('/util.js')?U:n.endsWith('/plan.js')?plan:n.endsWith('/totop.js')?{scroll(){},go(){}}:n.endsWith('/stats.js')?{stat(){}}:n.endsWith('/remind.js')?{ask(){},cancel(){}}:n.endsWith('/locate.js')?{locate(){}}:require(path.join(dir,n));
  vm.runInNewContext(fs.readFileSync(path.join(dir,'schedule.js'),'utf8'),{Page:p=>def=p,getApp:()=>app,console,require:req,wx:global.wx,setInterval:()=>1,clearInterval(){},setTimeout:()=>1,clearTimeout(){},Date,Math,JSON,Object,Array,Set,Map,String,Number,RegExp,Infinity,parseInt});
  const page={...def,data:JSON.parse(JSON.stringify(def.data)),setData(o){Object.assign(this.data,o);}};
  page.onLoad({});
  page.setData({pf:'hainan-2026',city:'all',vf:'all',day:'12/12'});page.cityManual&&page.cityManual('all');page.build();
  const std=JSON.parse(JSON.stringify(page.data));
  assert.equal(std.day,'12/12');assert.equal(std.cols.length,17,'17 auditoriums on 12/12');
  assert.equal(std.dense,false,'standard by default');assert.equal(std.ttHH,204);
  const blocks=d=>d.cols.flatMap(c=>c.blocks);
  assert(blocks(std).every(b=>b.h>=150),'standard keeps the 150rpx minimum block');
  page.setDense();
  const dn=JSON.parse(JSON.stringify(page.data));
  assert.equal(dn.dense,true);assert.equal(store['sk-tt-density'],'overview','choice is remembered');
  assert.equal(dn.ttHH,120,'overview: 2rpx per minute');assert.notEqual(dn.ttKey,std.ttKey,'timetable is rebuilt (scroll back to the left)');
  assert(dn.H<std.H*0.65,'overview is much shorter: '+dn.H+' vs '+std.H);
  assert(blocks(dn).every(b=>b.h>=80)&&blocks(dn).some(b=>b.h<150),'overview blocks shrink to an 80rpx minimum');
  assert.deepEqual(dn.cols.map(c=>c.key),std.cols.map(c=>c.key),'same auditoriums in both modes');
  page.setDense();assert.equal(page.data.dense,false);assert.equal(store['sk-tt-density'],'standard');
  const wxml=fs.readFileSync(path.join(dir,'schedule.wxml'),'utf8'),wxss=fs.readFileSync(path.join(dir,'schedule.wxss'),'utf8');
  assert(/class="tt-hbar[^"]*"/.test(wxml)&&wxml.indexOf('tt-hbar')<wxml.indexOf('class="tt card'),'auditorium header row sits above the timetable, outside the horizontal scroll-view');
  assert(!/<scroll-view[\s\S]*class="th"><text class="tv">[\s\S]*<\/scroll-view>/.test(wxml),'no header cells left inside the scroll-view');
  assert(/bindscroll="\{\{TS\.scroll\}\}"/.test(wxml)&&/change:k="\{\{TS\.reset\}\}"/.test(wxml),'header follows horizontal scroll via ttsync.wxs');
  assert(/\.tt-hbar\s*\{[^}]*position:\s*sticky/.test(wxss),'header row is sticky');
  assert(/bindtap="setDense"/.test(wxml),'overview toggle in the toolbar');
  // ttsync.wxs：滚动时表头跟着平移，重建时归位
  const W={};vm.runInNewContext(fs.readFileSync(path.join(dir,'ttsync.wxs'),'utf8'),{module:{set exports(v){Object.assign(W,v);}}});
  let st=null;W.scroll({detail:{scrollLeft:123}},{selectComponent:s=>s==='.hb-row'?{setStyle:o=>{st=o;}}:null});
  assert.equal(st.transform,'translateX(-123px)');
  let st2=null;W.reset('a','b',{},{setStyle:o=>{st2=o;}});assert.equal(st2.transform,'translateX(0px)');
  // 网站：同样两档，表头单独一条
  const web=fs.readFileSync(path.join(root,'js/schedule.js'),'utf8'),css=fs.readFileSync(path.join(root,'app.css'),'utf8');
  assert(/TT_DENSE=\{K:1,minH:40\},TT_STD=\{K:1\.8,minH:78\}/.test(web),'web densities');
  assert(web.includes("'sparrow-tt-density'"),'web remembers the choice');
  assert(/<div class="tt-hbar">/.test(web)&&/function ttSync\(/.test(web),'web sticky header + scroll sync');
  assert(/\.tt-hbar\{position:sticky/.test(css)&&/\.tt-wrap\.dense \.tt-add/.test(css),'web styles');
  console.log('PASS: timetable density — standard / overview on 17 auditoriums (H '+std.H+' → '+dn.H+' rpx), remembered locally, sticky auditorium header synced by ttsync.wxs; web uses the same two levels.');
}finally{Date.now=realNow;if(hadWx)global.wx=realWx;else delete global.wx;}
