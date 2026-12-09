// 小程序液态玻璃底栏（2026-12-06）：app.json 用自定义 tabBar，组件按路由点亮标签、再点回顶、跟随暗色，弹层打开时收起。
// 在单独的进程里跑：测试改了 global.wx / getCurrentPages / Component 和外观设置
if(!process.env.TBMP_CHILD){const r=require('node:child_process').spawnSync(process.execPath,[__filename],{env:{...process.env,TBMP_CHILD:'1'},stdio:'inherit'});if(r.status)process.exitCode=r.status;return;}
const fs=require('node:fs'),root=require('node:path').join(__dirname,'../miniprogram');
const appJson=JSON.parse(fs.readFileSync(root+'/app.json','utf8'));
require('node:assert').ok(appJson.tabBar.custom===true&&appJson.tabBar.list.length===4,'app.json uses the custom tab bar and keeps the list');
const wxml=fs.readFileSync(root+'/custom-tab-bar/index.wxml','utf8');require('node:assert').ok(/tb-lens/.test(wxml)&&/bindtap="go"/.test(wxml),'tab bar has the glass lens and taps');
const path=require('node:path');
let swMode='ok',held=null,route='pages/films/films',switched=null,scrolled=0,store={};
global.wx={getStorageSync:k=>store[k],setStorageSync:(k,v)=>store[k]=v,removeStorageSync(){},getWindowInfo:()=>({windowWidth:390}),getAppBaseInfo:()=>({theme:'light'}),onThemeChange(){},switchTab:o=>{switched=o.url;if(swMode==='hold'){held=o;return;}if(swMode==='fail')o.fail&&o.fail({});else o.success&&o.success();o.complete&&o.complete();},pageScrollTo:()=>scrolled++,setNavigationBarColor(){},setBackgroundColor(){},setBackgroundTextStyle(){}};
global.getCurrentPages=()=>[{route}];
const G={globalData:{}};global.getApp=()=>G;
let def;global.Component=d=>def=d;
require(path.join(root,'custom-tab-bar/index.js'));
const a=require('assert');
a.ok(!def.pageLifetimes||!def.pageLifetimes.show,'tab bar must not guess the route on show');
const src=fs.readFileSync(root+'/custom-tab-bar/index.js','utf8').replace(/\/\/.*$/gm,'');a.ok(!/getCurrentPages|tabSel/.test(src),'tab bar does not guess from getCurrentPages / tabSel');
const TB=require(path.join(root,'utils/tabbar.js'));
// 仿微信：渲染层只收到定义里的初始 data 和之后的 setData；在 created 里直接改 this.data 不会被画出来（#846 真机底栏变成空胶囊）。
// 所以断言都看 c.view（渲染层看到的），不看 c.data。
let sets=0;const mk=()=>{const clone=o=>JSON.parse(JSON.stringify(o));const c={data:clone(def.data),view:clone(def.data),setData(d){sets++;Object.assign(this.data,d);Object.assign(this.view,clone(d))},...def.methods};if(def.lifetimes.created)def.lifetimes.created.call(c);def.lifetimes.attached.call(c);return c;};
const page=tb=>({data:{},setData(d){Object.assign(this.data,d)},getTabBar:()=>tb});
// 复现：切到「专题」时 getCurrentPages() 还是「片目」——底栏不再按它点亮，以页面 onShow 告诉的为准
route='pages/films/films';
const c=mk();a.equal(c.view.selected,-1);a.equal(c.view.items.length,4,'render layer receives all 4 tabs');a.deepEqual(c.view.items.map(x=>x.t),['排片','专题','片目','我的']);a.ok(c.view.items.every(x=>x.n&&x.url),'every tab has icon name and url');a.ok(!def.lifetimes.created,'no data mutation in created (not rendered on device)');a.equal(c.data.items.length,4);a.equal(c.data.items[0].t,'排片');a.ok(/--r:/.test(c.data.ps));a.equal(c.data.dk,false);
TB.select(page(c),1);a.equal(c.view.selected,1,'lens rendered on own tab');a.equal(c.view.own,1);a.equal(c.view.snap,true,'page show snaps without animation');
// 回弹反馈：每次页面显示，渲染层收到轮换的 pop（1/2），透镜在原地淡入回弹；点击不被吞（go 照常切页）
{const b=mk();a.equal(b.view.pop,0);TB.select(page(b),2);a.equal(b.view.pop,1,'lens pops on show (rendered)');TB.select(page(b),2);a.equal(b.view.pop,2,'pop alternates so the animation replays');TB.select(page(b),2);a.equal(b.view.pop,1);a.equal(b.view.selected,2);a.equal(b.view.snap,true);
 const wm=fs.readFileSync(root+'/custom-tab-bar/index.wxml','utf8'),ws=fs.readFileSync(root+'/custom-tab-bar/index.wxss','utf8');
 a.ok(/class="tb-in" style="--k:\{\{selected < 0 \? 0 : selected\}\}"/.test(wm),'lens position comes from --k (selected)');
 a.ok(/class="tb-lens[^"]*" aria-hidden="true">\s*<view class="tb-lg \{\{pop \? 'pop' \+ pop : ''\}\}">/.test(wm),'lens glass is an inner view so it can scale without fighting translateX');
 // 放大镜：透镜里是同一排标签的副本（放大层 + 边缘折射层），副本不接收点击
 a.equal((wm.match(/<view class="tb-track">/g)||[]).length,2,'magnified copy + edge copy');a.equal((wm.match(/bindtap=/g)||[]).length,1,'only the real tabs take taps');
 a.ok(/\.tb-lens \{[^}]*pointer-events: none/.test(ws)&&/\.tb-lens \{[^}]*translateX\(calc\(var\(--k\) \* 100%\)\)/.test(ws)&&/\.tb-track \{[^}]*translateX\(calc\(var\(--k\) \* -25%\)\)/.test(ws),'lens and copy move in opposite directions');
 const tr=x=>(ws.match(new RegExp('\\'+x+' \\{[^}]*transition: transform ([^;,]+)'))||[])[1];a.ok(tr('.tb-lens')&&tr('.tb-lens')===tr('.tb-track'),'lens and copy share the same transition so the magnified content stays aligned');
 a.ok(/\.tb-lens\.snap, \.tb-lens\.snap \.tb-track \{ transition: none; \}/.test(ws),'snap stops both');
 // 动时膨胀、静时收平：停着时副本与真标签一比一（0.9×0.72 的玻璃泡 × 反向 1.1111×1.3889），不做背景模糊、彩虹很淡；.mov 时才放大 1.22、亮起彩虹与边缘色差
 a.ok(/\.tb-bub \{[^}]*transform: scale\(\.9, \.72\)/.test(ws)&&/\.tb-mag \{[^}]*transform: scale\(1\.1111, 1\.3889\)/.test(ws),'rest bubble maps the copy 1:1 onto the real tab');
 a.ok(Math.abs(.9*1.1111-1)<1e-3&&Math.abs(.72*1.3889-1)<1e-3,'rest scales cancel');
 a.ok(!/backdrop-filter/.test(ws.slice(ws.indexOf('.tb-bub {'),ws.indexOf('}',ws.indexOf('.tb-bub {')))),'no backdrop blur at rest (no halo under the copy)');
 a.ok(/\.mov \.tb-mag \{ transform: scale\(1\.22\); \}/.test(ws)&&/\.mov \.tb-rim \{ opacity: var\(--g-rainbow\); \}/.test(ws)&&/\.mov \.tb-fr \{/.test(ws),'magnify + rainbow only while moving');
 a.ok(!/\.tb-mag \.tb-ic, \.tb-mag \.tb-t \{ filter/.test(ws),'centre labels have no colour-fringe shadow');
 a.ok(/bindtouchstart="press" bindtouchend="release" bindtouchcancel="release"/.test(wm)&&/\{\{mov \? 'mov' : ''\}\}/.test(wm),'press swells the lens');
 {const m=mk();TB.select(page(m),1);a.equal(m.view.mov,false,'calm on show');m.press();a.equal(m.view.mov,true,'press swells');m.release();m.go({currentTarget:{dataset:{i:'2'}}});a.equal(m.view.mov,true,'swells while sliding');switched=null;def.lifetimes.detached.call(m);}
 a.ok(/\.tb-fr, \.tb-rim \{ display: none; \}/.test(ws)&&/@supports \(\(-webkit-mask-image/.test(ws),'edge refraction only where masks work');
 a.ok(/@keyframes tbPop1 \{ from \{ opacity: 0; transform: scale\(\.9\)/.test(ws)&&/@keyframes tbPop2/.test(ws),'pop keyframes 0.9 -> 1');
 a.ok(/\.tb-hv \.tb-ic \{ transform: scale\(\.88\)/.test(ws),'press shrinks icon to 0.88');
 const rm=ws.slice(ws.indexOf('prefers-reduced-motion'));a.ok(/\.tb-lg\.pop1, \.tb-lg\.pop2 \{ animation: none; \}/.test(rm)&&/\.tb-hv \.tb-ic \{ transform: none; \}/.test(rm),'reduced motion drops the bounce');
 a.ok(!/catchtap|catchtouch/.test(wm),'taps are never swallowed');def.lifetimes.detached.call(b);}
// 每个标签页源码在 onShow 里点亮自己的序号
[['schedule',0],['programmes',1],['films',2],['my',3]].forEach(([n,i])=>{const js=fs.readFileSync(root+`/pages/${n}/${n}.js`,'utf8');a.ok(new RegExp(`onShow\\(\\)\\s*\\{\\s*TB\\.select\\(this, ${i}\\)`).test(js),n+' onShow selects '+i);a.ok(/^const TB = require\('..\/..\/utils\/tabbar.js'\)/m.test(js),n+' requires tabbar at top level');});
// 再点当前标签：回到顶部，不切页
c.go({currentTarget:{dataset:{i:'1'}}});a.equal(scrolled,1);a.equal(switched,null);
// 点别的标签：本实例透镜滑过去（有动画），并切页
c.go({currentTarget:{dataset:{i:'0'}}});a.equal(switched,'/pages/schedule/schedule');a.equal(c.data.selected,0);a.equal(c.data.snap,false);
a.ok(!/tabNext/.test(fs.readFileSync(root+'/custom-tab-bar/index.js','utf8')+fs.readFileSync(root+'/utils/tabbar.js','utf8')),'no tabNext pre-selection');
// 回到这一页：onShow 无动画地停回自己的标签（不会从上次点的位置滑回来）
TB.select(page(c),1);a.equal(c.data.selected,1);a.equal(c.data.snap,true);
// 四个实例来回切，各自始终亮在自己的标签
const bars=[mk(),mk(),mk(),mk()];[0,3,1,2,0,1,3].forEach(i=>{bars[i].go({currentTarget:{dataset:{i:String((i+1)%4)}}});TB.select(page(bars[i]),i);});bars.forEach((b,i)=>{TB.select(page(b),i);a.equal(b.data.selected,i);a.equal(b.data.snap,true);});
// 切页途中（switchTab 还没回调）再点同一个标签：不当成「回到顶部」，也不重复切页
{const b=mk();TB.select(page(b),1);swMode='hold';switched=null;const sc=scrolled;
 b.go({currentTarget:{dataset:{i:'2'}}});a.equal(switched,'/pages/films/films');switched=null;
 b.go({currentTarget:{dataset:{i:'2'}}});a.equal(scrolled,sc,'tap during switch is not scroll-to-top');a.equal(switched,null);
 held.complete();swMode='ok';
 // 切页失败：透镜回到本页自己的标签
 swMode='fail';b.go({currentTarget:{dataset:{i:'3'}}});a.equal(b.data.selected,1,'switchTab fail restores own tab');a.equal(b.data.own,1);swMode='ok';
 // 失败后再点本页标签仍是回到顶部
 b.go({currentTarget:{dataset:{i:'1'}}});a.equal(scrolled,sc+1);def.lifetimes.detached.call(b);}
require(path.join(root,'utils/cfg.js')).setTheme('dark');a.equal(c.data.dk,true);a.ok(/--glass:/.test(c.data.ps));
def.lifetimes.detached.call(c);bars.forEach(b=>def.lifetimes.detached.call(b));
// 英文版：底栏第一帧就是英文（以前先空白再出文字）
{const I=require(path.join(root,'utils/i18n.js'));I.set('en');const e=mk();a.equal(e.view.items.length,4);a.notEqual(e.view.items[0].t,'排片','English labels');a.ok(!/[\u4e00-\u9fff]/.test(e.view.items.map(x=>x.t).join('')),'no Chinese in English tab bar');TB.select(page(e),2);a.equal(e.view.selected,2,'lens rendered at own tab');def.lifetimes.detached.call(e);I.set('zh');const z=mk();a.equal(z.view.items[3].t,'我的');def.lifetimes.detached.call(z);}
// 切回标签页不再整页重建：stale / mark / touch
{const p={};a.equal(TB.stale(p),true);TB.mark(p);a.equal(TB.stale(p),false,'fresh right after build');a.equal(TB.stale(p,'pp'),true,'keys are separate');
 TB.touch();a.equal(TB.stale(p),true,'cloud sync marks pages stale');TB.mark(p);p._tb-=TB.FRESH+1;a.equal(TB.stale(p),true,'stale after FRESH');
 const sy=fs.readFileSync(root+'/utils/sync.js','utf8');a.ok(/finally \{[^}]*tabbar\.js'\)\.touch\(\)/.test(sy),'sync apply touches');
 const titles={schedule:'麻雀观影护照',programmes:'专题',films:'片目',my:'我的观影护照'};
 for(const n of ['schedule','programmes','films','my']){const js=fs.readFileSync(root+`/pages/${n}/${n}.js`,'utf8');
   const show=js.slice(js.indexOf('  onShow()'),js.indexOf('\n',js.indexOf('  onShow()')));
   a.ok(/\bbuild\(\)\s*\{\s*TB\.mark\(this\);/.test(js),n+' build() marks fresh');
   a.ok(/TB\.stale\(this\)\) this\.build\(\)/.test(show),n+' onShow guards build with TB.stale');
   a.ok(!/setNavigationBarTitle/.test(show),n+' title is set once in onLoad, not on every show');
   const ld=js.slice(js.indexOf('  onLoad('),js.indexOf('  onUnload')>0?js.indexOf('  onUnload'):js.indexOf('  onShow()'));a.ok(ld.includes(`setNavigationBarTitle({ title: t('${titles[n]}') })`),n+' sets its title in onLoad');
   a.equal(JSON.parse(fs.readFileSync(root+`/pages/${n}/${n}.json`,'utf8')).navigationBarTitleText,titles[n],n+' json title matches');
   const wm=fs.readFileSync(root+`/pages/${n}/${n}.wxml`,'utf8');a.ok(/class="lang glass-seg"[^>]*>(<!--.*?-->)?<view wx:if="\{\{i\}\}" class="seg-lens"/.test(wm),n+' 中/EN lens waits for the language');}
 const my=fs.readFileSync(root+'/pages/my/my.js','utf8');a.ok(!/PC\.track\(/.test(my.slice(my.indexOf('  build() {'))),'my build() does not re-track plan changes');a.ok(/TB\.stale\(this, 'pp'\)\) this\.buildPassport\(\)/.test(my),'passport rebuild guarded');
 a.ok(/Want\.onChange/.test(my)&&/Want\.onChange/.test(fs.readFileSync(root+'/pages/films/films.js','utf8')),'films and my follow want changes');}
// watch
const tb={data:{},setData(d){Object.assign(this.data,d)}};
const pg={data:{selectorType:''},setData(d){Object.assign(this.data,d)},getTabBar:()=>tb};TB.watch(pg,['selectorType']);
pg.setData({x:1});a.equal(tb.data.hide,undefined);pg.setData({selectorType:'city'});a.equal(tb.data.hide,true);pg.setData({selectorType:''});a.equal(tb.data.hide,false);
// 必看 / 可看 / 随缘透镜上的白字（#fffaf0）浅色、暗色都要 ≥ 4.5:1（WCAG AA）
{const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
 const cr=(x,y)=>{const p=lum(x),q=lum(y);return(Math.max(p,q)+.05)/(Math.min(p,q)+.05)};
 const wx=fs.readFileSync(root+'/app.wxss','utf8'),cj=fs.readFileSync(root+'/utils/cfg.js','utf8');
 for(const n of [1,2,3]){const lt=(wx.match(new RegExp(`--tier${n}: (#[0-9a-f]{6})`))||[])[1],dk=(cj.match(new RegExp(`--tier${n}:(#[0-9a-f]{6})`))||[])[1];
   a.ok(lt&&dk,'tier '+n+' colours defined');a.ok(cr('#fffaf0',lt)>=4.5&&cr('#fffaf0',dk)>=4.5,'tier '+n+' white text contrast ≥ 4.5');
   a.ok(new RegExp(`seg-lens\\.t${n} \\{[^}]*var\\(--tier${n}\\)`).test(wx),'tier lens '+n+' uses --tier'+n);}
 const my=fs.readFileSync(root+'/pages/my/my.wxml','utf8');a.ok(/class="gt glass-seg"[^>]*--n:3/.test(my)&&/class="gt glass-seg"[^>]*><view class="seg-lens"/.test(my),'growth sub-tabs use glass-seg');}
console.log('PASS: liquid-glass tab bar — press shrink + lens pop on show (alternating, rendered, off under reduced motion), render layer gets all 4 tabs (zh/en) and the lens via setData, tab pages skip rebuilding when fresh, titles set once, pages set their own tab on show (no route guessing, no cross-page slide), re-tap scrolls to top, taps slide within one bar, no scroll-to-top mid-switch, switchTab fail restores, dark mode, hides under popups, tier lens contrast AA, growth sub-tabs glass.');
