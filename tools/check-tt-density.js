// 排片时刻表「标准 / 总览」两档密度与吸顶影厅表头（2026-12-01，网站与小程序）
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.join(__dirname,'..');
// 固定在海南岛国际电影节期间（12/12 单日 17 个影厅），片库再变也能复现
const realNow=Date.now,hadWx='wx' in global,realWx=global.wx;Date.now=()=>Date.parse('2026-12-06T01:00:00Z');
try{
  const store={};
  let fake=null,scrolled=null;
  const mkQuery=()=>{const want=[];const q={in(){return q;},select(sel){want.push(sel);return {scrollOffset(){return q;},boundingClientRect(){return q;}};},selectViewport(){want.push('viewport');return {scrollOffset(){return q;}};},exec(cb){cb(want.map(k=>fake&&fake(k)));}};return q;};
  global.wx=Object.assign({},realWx||{},{createSelectorQuery:mkQuery,pageScrollTo:o=>{scrolled=o.scrollTop;},getStorageSync:k=>store[k],setStorageSync:(k,v)=>{store[k]=v;},setNavigationBarTitle(){},showToast(){},getSystemInfoSync:()=>({windowWidth:375})});
  const base=require('./full-data.js'),U=require('../miniprogram/utils/util.js');
  const data=JSON.parse(JSON.stringify(base)),app={globalData:{data},onData:()=>()=>{},chrome(){}};
  const plan={get:()=>new Set(),onChange:()=>()=>{}};
  const dir=path.join(root,'miniprogram/pages/schedule');
  let def;
  const req=n=>n.endsWith('/util.js')?U:n.endsWith('/plan.js')?plan:n.endsWith('/totop.js')?{scroll(){},go(){}}:n.endsWith('/stats.js')?{stat(){}}:n.endsWith('/remind.js')?{ask(){},cancel(){}}:n.endsWith('/locate.js')?{locate(){}}:require(path.join(dir,n));
  vm.runInNewContext(fs.readFileSync(path.join(dir,'schedule.js'),'utf8'),{Page:p=>def=p,getApp:()=>app,console,require:req,wx:global.wx,setInterval:()=>1,clearInterval(){},setTimeout:()=>1,clearTimeout(){},Date,Math,JSON,Object,Array,Set,Map,String,Number,RegExp,Infinity,parseInt});
  const page={...def,data:JSON.parse(JSON.stringify(def.data)),setData(o,cb){Object.assign(this.data,o);if(cb)cb();}};
  page.onLoad({});
  // 排片页城市（2026-12-01）：没手动选过城市时默认显示全部城市，不再自动只看所在城市；没有那行「默认只看所在城市」提示
  assert.equal(page.data.city,'all','schedule shows every city by default');
  assert(!('cityAuto' in page.data),'no default-city hint');
  // 定位后所在城市的影院排在最左（海南影展期间三亚、海口都有场次）
  for(const c of ['三亚','海口']){
    store['sk-geo-city']={c,t:Date.now()};page.setData({pf:'hainan-2026',day:'12/12'});page.build();
    assert.equal(page.data.city,'all','locating does not narrow to one city');
    const first=page.data.cols[0].vn;assert(first.startsWith(c),'located city '+c+' comes first, got '+first);
  }
  delete store['sk-geo-city'];
  page.setData({pf:'hainan-2026',city:'all',vf:'all',day:'12/12'});page.cityManual&&page.cityManual('all');page.build();
  const std=JSON.parse(JSON.stringify(page.data));
  // build() 一次 setData 要把筛选、今日我的排片等全部字段都交给页面（2026-12-01：一行中间的 // 注释曾吃掉后半行，首页筛选空白、我的排片消失）
  for(const k of ['programmeName','cityName','venueName','progs','venues','cities','cityIndex','myToday','myTodayTitle','todayHead','dayTitle','hallCount','span','count','mineN','geoText','legend','dayList','scrollInto'])
    assert(std[k]!==undefined,'schedule build() must set '+k);
  assert(std.programmeName&&std.cityName&&std.venueName,'filter labels are not blank');
  const src=fs.readFileSync(path.join(dir,'schedule.js'),'utf8').split('\n');
  src.forEach((l,i)=>{const m=l.match(/\/\/(.*)$/);if(m&&!/https?:$/.test(l.slice(0,m.index))&&/[A-Za-z_]\w*\s*[:,]\s*[A-Za-z_(]/.test(m[1].replace(/[\u3000-\u9fff\uff00-\uffef]+/g,' ')))throw new Error('schedule.js:'+(i+1)+' a // comment swallows code: '+l.trim().slice(0,90));});
  assert.equal(std.day,'12/12');assert(std.cols.length>=17,'at least 17 auditoriums on 12/12, got '+std.cols.length);
  assert.equal(std.dense,false,'standard by default');assert.equal(std.ttHH,204);
  const blocks=d=>d.cols.flatMap(c=>c.blocks);
  assert(blocks(std).every(b=>b.h>=150),'standard keeps the 150rpx minimum block');
  // 第 10 个影厅（下标 9）露出 30%、吸顶表头下沿对着 19:00 时切到总览：同一个影厅贴左、同一时刻仍在表头下沿
  const u=0.5,ref=100,S=page.ttCtx.S,ttTop=ref-(20+(19*60-S)*3.4)*u,scrollTop=2000;
  fake=k=>k==='.cols-scroll'?{scrollLeft:(9+0.3)*300*u}:k==='.col'?{width:300*u}:k==='.tt-hbar'?{bottom:ref}:k==='.tt'?{top:ttTop}:k==='viewport'?{scrollTop}:null;
  let lastTt=ttTop;
  page.setDense({currentTarget:{dataset:{mode:'overview'}}});
  assert.equal(page.data.ttLeft,Math.round(9.3*200*u),'overview: same auditorium at the left edge (by hall, not by scroll ratio)');
  // 第二次查询（渲染后）：.tt 的位置不变，页面应滚到让 19:00 对着表头下沿
  const want=ref-(20+(19*60-S)*2)*u;assert(Math.abs(scrolled-(scrollTop+(ttTop-want)))<1,'overview: same time under the sticky header');
  page.setDense({currentTarget:{dataset:{mode:'overview'}}});assert.equal(page.data.dense,true,'tapping the active segment is a no-op');
  const dn=JSON.parse(JSON.stringify(page.data));
  assert.equal(dn.dense,true);assert.equal(store['sk-tt-density'],'overview','choice is remembered');
  assert.equal(dn.ttHH,120,'overview: 2rpx per minute');assert.equal(dn.ttKey,std.ttKey,'switching density keeps the timetable (positioned by hall, not reset to the left)');
  assert(dn.H<std.H*0.65,'overview is much shorter: '+dn.H+' vs '+std.H);
  assert(blocks(dn).every(b=>b.h>=80)&&blocks(dn).some(b=>b.h<150),'overview blocks shrink to an 80rpx minimum');
  assert.deepEqual(dn.cols.map(c=>c.key),std.cols.map(c=>c.key),'same auditoriums in both modes');
  // 没再滚动就切回标准：沿用第一次的定位（不会因为滚到最右被夹住而偏到前一个厅）
  fake=k=>k==='.cols-scroll'?{scrollLeft:page.data.ttLeft}:k==='.col'?{width:200*u}:k==='.tt-hbar'?{bottom:ref}:k==='.tt'?{top:ttTop}:k==='viewport'?{scrollTop:scrolled}:null;
  page.setDense({currentTarget:{dataset:{mode:'std'}}});assert.equal(page.data.dense,false);assert.equal(store['sk-tt-density'],'standard');
  assert.equal(page.data.ttLeft,Math.round(9.3*300*u),'back to standard: same auditorium');
  const ttKey=page.data.ttKey;page.build();assert.equal(page.data.ttKey,ttKey,'rebuilding the same day keeps the timetable (no jump to the left)');
  // 点 + 加入 / 移出排片会触发 build()：同一天刷新时 setData 不能带 ttLeft，否则小程序按旧值把时刻表拉回去（2026-12-01 修复，#752 引入的回归）
  { const sent=[],orig=page.setData;page.setData=function(o,cb){sent.push(Object.keys(o));return orig.call(this,o,cb);};
    assert(page.data.ttLeft>0,'precondition: a horizontal position is stored');
    page.build();assert(!sent.some(k=>k.includes('ttLeft')),'same-day rebuild (e.g. tapping +) must not resend ttLeft');
    sent.length=0;page.data.day='12/11';page.build();
    assert(sent.some(k=>k.includes('ttLeft'))&&page.data.ttLeft===0,'changing the day resets the timetable to the left');
    page.setData=orig;page.data.day='12/12';page.build(); }
  const wxml=fs.readFileSync(path.join(dir,'schedule.wxml'),'utf8'),wxss=fs.readFileSync(path.join(dir,'schedule.wxss'),'utf8');
  assert(/class="tt-hbar[^"]*"/.test(wxml)&&wxml.indexOf('tt-hbar')<wxml.indexOf('class="tt card'),'auditorium header row sits above the timetable, outside the horizontal scroll-view');
  assert(!/<scroll-view[\s\S]*class="th"><text class="tv">[\s\S]*<\/scroll-view>/.test(wxml),'no header cells left inside the scroll-view');
  assert(/bindscroll="\{\{TS\.scroll\}\}"/.test(wxml)&&/change:k="\{\{TS\.reset\}\}"/.test(wxml),'header follows horizontal scroll via ttsync.wxs');
  assert(/\.tt-hbar\s*\{[^}]*position:\s*sticky/.test(wxss),'header row is sticky');
  // 总览时左上角「时间」格与时间轴等宽（2026-12-01 修复：.tt-hbar.dense .th 给角格也加了内边距，表头整体右移）
  assert(!/\.tt-hbar\.dense \.th\b/.test(wxss)&&/\.tt-hbar\.dense \.hcol \{ padding/.test(wxss),'overview padding only on auditorium cells, not the corner');
  assert(/\.corner \{ padding: 0;/.test(wxss)&&/\.tt-hbar \.corner \{ box-sizing: content-box; \}/.test(wxss),'corner = 96rpx + 2rpx border, same as the time axis');
  // 开场线：色块顶边用本片深色加粗
  assert(/border-top:calc\(6 \* var\(--r\)\) solid \{\{item\.tone\.ink\}\}/.test(wxml),'mini-program start-time line');
  assert(/\.tt-b\.fc\{border-top:3px solid var\(--i\)\}/.test(fs.readFileSync(path.join(root,'app.css'),'utf8')),'web start-time line');
  assert(/class="cap"[^\n]*class="dens[ "][^\n]*data-mode="std"[^\n]*data-mode="overview"/.test(wxml)&&!/tt-zoom/.test(wxml),'「标准 / 总览」 text toggle next to the date, no icon button');
  assert(/scroll-left="\{\{ttLeft\}\}"/.test(wxml)&&/change:left="\{\{TS\.left\}\}"/.test(wxml),'scroll-view and header follow ttLeft');
  // ttsync.wxs：滚动时表头跟着平移，重建时归位
  const W={};vm.runInNewContext(fs.readFileSync(path.join(dir,'ttsync.wxs'),'utf8'),{module:{set exports(v){Object.assign(W,v);}}});
  let st=null;W.scroll({detail:{scrollLeft:123}},{selectComponent:s=>s==='.hb-row'?{setStyle:o=>{st=o;}}:null});
  assert.equal(st.transform,'translateX(-123px)');
  let st2=null;W.reset('a','b',{},{setStyle:o=>{st2=o;}});assert.equal(st2.transform,'translateX(0px)');
  let st3=null;W.left(120,0,{},{setStyle:o=>{st3=o;}});assert.equal(st3.transform,'translateX(-120px)');
  // 网站：同样两档，表头单独一条
  const web=fs.readFileSync(path.join(root,'js/schedule.js'),'utf8'),css=fs.readFileSync(path.join(root,'app.css'),'utf8');
  assert(/TT_DENSE=\{K:1,minH:40\},TT_STD=\{K:1\.8,minH:78\}/.test(web),'web densities');
  assert(/function ttAnchor\(\)/.test(web)&&/function ttRestore\(a\)/.test(web)&&/function denseSegHTML\(\)/.test(web)&&!/VIEW_DENSE/.test(web),'web: hall/time anchoring and text toggle');
  assert(web.includes("'sparrow-tt-density'"),'web remembers the choice');
  assert(/<div class="tt-hbar">/.test(web)&&/function ttSync\(/.test(web),'web sticky header + scroll sync');
  assert(/\.tt-hbar\{position:sticky/.test(css)&&/\.tt-wrap\.dense \.tt-add/.test(css),'web styles');
  console.log('PASS: timetable density — standard / overview on 17 auditoriums (H '+std.H+' → '+dn.H+' rpx), remembered locally, 「标准 / 总览」 toggle next to the date keeps the same auditorium and time when switching, sticky auditorium header synced by ttsync.wxs; web uses the same two levels and anchoring.');
}finally{Date.now=realNow;if(hadWx)global.wx=realWx;else delete global.wx;}
