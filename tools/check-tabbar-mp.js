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
let sets=0;const mk=()=>{const c={data:JSON.parse(JSON.stringify(def.data)),setData(d){sets++;Object.assign(this.data,d)},...def.methods};def.lifetimes.created.call(c);c.first=JSON.parse(JSON.stringify(c.data));def.lifetimes.attached.call(c);return c;};
const page=tb=>({data:{},setData(d){Object.assign(this.data,d)},getTabBar:()=>tb});
// 复现：切到「专题」时 getCurrentPages() 还是「片目」——底栏不再按它点亮，以页面 onShow 告诉的为准
route='pages/films/films';
const c=mk();a.equal(c.data.selected,-1);a.equal(c.first.items.length,4,'labels are in the first frame (created), not a setData later');a.equal(c.first.items[0].t,'排片');a.equal(c.data.items.length,4);a.equal(c.data.items[0].t,'排片');a.ok(/--r:/.test(c.data.ps));a.equal(c.data.dk,false);
TB.select(page(c),1);a.equal(c.data.selected,1);a.equal(c.data.snap,true,'page show snaps without animation');
// 每个标签页源码在 onShow 里点亮自己的序号
[['schedule',0],['programmes',1],['films',2],['my',3]].forEach(([n,i])=>{const js=fs.readFileSync(root+`/pages/${n}/${n}.js`,'utf8');a.ok(new RegExp(`onShow\\(\\)\\s*\\{\\s*TB\\.select\\(this, ${i}\\)`).test(js),n+' onShow selects '+i);a.ok(/^const TB = require\('..\/..\/utils\/tabbar.js'\)/m.test(js),n+' requires tabbar at top level');});
// 再点当前标签：回到顶部，不切页
c.go({currentTarget:{dataset:{i:'1'}}});a.equal(scrolled,1);a.equal(switched,null);
// 点别的标签：本实例透镜滑过去（有动画），并切页
c.go({currentTarget:{dataset:{i:'0'}}});a.equal(switched,'/pages/schedule/schedule');a.equal(c.data.selected,0);a.equal(c.data.snap,false);
// 新页面的底栏第一帧就停在刚点的标签（无动画），不再先画一帧没有透镜、没有文字的空栏
{a.equal(G.globalData.tabNext,0,'go remembers the tapped tab');const nb=mk();a.equal(nb.first.selected,0,'new bar starts on the tapped tab');a.equal(nb.first.own,0);a.equal(nb.first.snap,true);
 const n0=sets;TB.select(page(nb),0);a.equal(sets,n0,'select is a no-op when the first frame was already right');a.equal(G.globalData.tabNext,-1,'select clears tabNext');
 const nb2=mk();a.equal(nb2.first.selected,-1,'no stale pre-selection after select');def.lifetimes.detached.call(nb);def.lifetimes.detached.call(nb2);}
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
{const I=require(path.join(root,'utils/i18n.js'));I.set('en');const e=mk();a.notEqual(e.first.items[0].t,'排片','English labels in the first frame');a.ok(!/[\u4e00-\u9fff]/.test(e.first.items.map(x=>x.t).join('')),'no Chinese in English tab bar');def.lifetimes.detached.call(e);I.set('zh');const z=mk();a.equal(z.first.items[3].t,'我的');def.lifetimes.detached.call(z);}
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
console.log('PASS: liquid-glass tab bar — first frame already has labels in the current language and the tapped tab, tab pages skip rebuilding when fresh, titles set once, pages set their own tab on show (no route guessing, no cross-page slide), re-tap scrolls to top, taps slide within one bar, no scroll-to-top mid-switch, switchTab fail restores, dark mode, hides under popups, tier lens contrast AA, growth sub-tabs glass.');
