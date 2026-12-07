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
let def;global.Component=d=>def=d;
require(path.join(root,'custom-tab-bar/index.js'));
const a=require('assert');
a.ok(!def.pageLifetimes||!def.pageLifetimes.show,'tab bar must not guess the route on show');
const src=fs.readFileSync(root+'/custom-tab-bar/index.js','utf8').replace(/\/\/.*$/gm,'');a.ok(!/getCurrentPages|tabSel/.test(src),'tab bar does not guess from getCurrentPages / tabSel');
const TB=require(path.join(root,'utils/tabbar.js'));
const mk=()=>{const c={data:JSON.parse(JSON.stringify(def.data)),setData(d,cb){Object.assign(this.data,d);cb&&cb();},...def.methods};def.lifetimes.attached.call(c);return c;};
const page=tb=>({data:{},setData(d){Object.assign(this.data,d)},getTabBar:()=>tb});
// 复现：切到「专题」时 getCurrentPages() 还是「片目」——底栏不再按它点亮，以页面 onShow 告诉的为准
route='pages/films/films';
const c=mk();a.equal(c.data.selected,-1);a.equal(c.data.items.length,4);a.equal(c.data.items[0].t,'排片');a.ok(/--r:/.test(c.data.ps));a.equal(c.data.dk,false);
TB.select(page(c),1);a.equal(c.data.selected,1);a.equal(c.data.own,1);a.equal(c.data.snap,true,'cold launch snaps without animation');
// 每个标签页源码在 onShow 里点亮自己的序号
[['schedule',0],['programmes',1],['films',2],['my',3]].forEach(([n,i])=>{const js=fs.readFileSync(root+`/pages/${n}/${n}.js`,'utf8');a.ok(new RegExp(`onShow\\(\\)\\s*\\{\\s*TB\\.select\\(this, ${i}\\)`).test(js),n+' onShow selects '+i);a.ok(/^const TB = require\('..\/..\/utils\/tabbar.js'\)/m.test(js),n+' requires tabbar at top level');});
// 再点当前标签：回到顶部，不切页
c.go({currentTarget:{dataset:{i:'1'}}});a.equal(scrolled,1);a.equal(switched,null);
// 点别的标签：不抢先移动旧页透镜（避免切页瞬间回跳），直接切页
c.go({currentTarget:{dataset:{i:'0'}}});a.equal(switched,'/pages/schedule/schedule');a.equal(c.data.selected,1);a.equal(c.data.own,1);
// 回到同一页（如从详情页返回）：不重播滑动，直接无动画停在本页
TB.select(page(c),1);a.equal(c.data.selected,1);a.equal(c.data.snap,true);
// 切到另一页：新页透镜先无动画停在上一页（1），下一帧带回弹滑到本页（0）
const b0=mk();TB.select(page(b0),0);a.equal(b0.data.selected,1,'incoming bar starts at prev tab');a.equal(b0.data.own,0);a.equal(b0.data.snap,true);
// 切页途中（switchTab 还没回调）再点任何标签：不当成「回到顶部」，也不重复切页
{TB.reset();const b=mk();TB.select(page(b),1);swMode='hold';switched=null;const sc=scrolled;
 b.go({currentTarget:{dataset:{i:'2'}}});a.equal(switched,'/pages/films/films');switched=null;
 b.go({currentTarget:{dataset:{i:'2'}}});a.equal(scrolled,sc,'tap during switch is not scroll-to-top');a.equal(switched,null);
 b.go({currentTarget:{dataset:{i:'1'}}});a.equal(scrolled,sc,'tap own during switch is ignored');
 held.complete();swMode='ok';
 // 切页失败：透镜仍停在本页自己的标签
 swMode='fail';b.go({currentTarget:{dataset:{i:'3'}}});a.equal(b.data.selected,1,'switchTab fail keeps own tab');a.equal(b.data.own,1);swMode='ok';
 // 失败后再点本页标签仍是回到顶部
 b.go({currentTarget:{dataset:{i:'1'}}});a.equal(scrolled,sc+1);def.lifetimes.detached.call(b);}
require(path.join(root,'utils/cfg.js')).setTheme('dark');a.equal(c.data.dk,true);a.ok(/--glass:/.test(c.data.ps));
def.lifetimes.detached.call(c);
setTimeout(()=>{a.equal(b0.data.selected,0,'incoming bar slides to target tab with spring');a.equal(b0.data.snap,false);def.lifetimes.detached.call(b0);},50);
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
console.log('PASS: liquid-glass tab bar — pages set their own tab on show (no route guessing), cross-tab spring slide from prev tab, re-tap scrolls to top, no scroll-to-top mid-switch, switchTab fail safe, dark mode, hides under popups, tier lens contrast AA, growth sub-tabs glass.');
