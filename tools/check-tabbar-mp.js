// 小程序液态玻璃底栏（2026-12-06）：app.json 用自定义 tabBar，组件按路由点亮标签、再点回顶、跟随暗色，弹层打开时收起。
// 在单独的进程里跑：测试改了 global.wx / getCurrentPages / Component 和外观设置
if(!process.env.TBMP_CHILD){const r=require('node:child_process').spawnSync(process.execPath,[__filename],{env:{...process.env,TBMP_CHILD:'1'},stdio:'inherit'});if(r.status)process.exitCode=r.status;return;}
const fs=require('node:fs'),root=require('node:path').join(__dirname,'../miniprogram');
const appJson=JSON.parse(fs.readFileSync(root+'/app.json','utf8'));
require('node:assert').ok(appJson.tabBar.custom===true&&appJson.tabBar.list.length===4,'app.json uses the custom tab bar and keeps the list');
const wxml=fs.readFileSync(root+'/custom-tab-bar/index.wxml','utf8');require('node:assert').ok(/tb-lens/.test(wxml)&&/bindtap="go"/.test(wxml),'tab bar has the glass lens and taps');
const path=require('node:path');
let route='pages/films/films',switched=null,scrolled=0,store={};
global.wx={getStorageSync:k=>store[k],setStorageSync:(k,v)=>store[k]=v,removeStorageSync(){},getWindowInfo:()=>({windowWidth:390}),getAppBaseInfo:()=>({theme:'light'}),onThemeChange(){},switchTab:o=>switched=o.url,pageScrollTo:()=>scrolled++,setNavigationBarColor(){},setBackgroundColor(){},setBackgroundTextStyle(){}};
global.getCurrentPages=()=>[{route}];
let def;global.Component=d=>def=d;
require(path.join(root,'custom-tab-bar/index.js'));
const a=require('assert');
a.ok(!def.pageLifetimes||!def.pageLifetimes.show,'tab bar must not guess the route on show');
const src=fs.readFileSync(root+'/custom-tab-bar/index.js','utf8').replace(/\/\/.*$/gm,'');a.ok(!/getCurrentPages|tabSel/.test(src),'tab bar does not guess from getCurrentPages / tabSel');
const TB=require(path.join(root,'utils/tabbar.js'));
const mk=()=>{const c={data:JSON.parse(JSON.stringify(def.data)),setData(d){Object.assign(this.data,d)},...def.methods};def.lifetimes.attached.call(c);return c;};
const page=tb=>({data:{},setData(d){Object.assign(this.data,d)},getTabBar:()=>tb});
// 复现：切到「专题」时 getCurrentPages() 还是「片目」——底栏不再按它点亮，以页面 onShow 告诉的为准
route='pages/films/films';
const c=mk();a.equal(c.data.selected,-1);a.equal(c.data.items.length,4);a.equal(c.data.items[0].t,'排片');a.ok(/--r:/.test(c.data.ps));a.equal(c.data.dk,false);
TB.select(page(c),1);a.equal(c.data.selected,1);a.equal(c.data.snap,true,'page show snaps without animation');
// 每个标签页源码在 onShow 里点亮自己的序号
[['schedule',0],['programmes',1],['films',2],['my',3]].forEach(([n,i])=>{const js=fs.readFileSync(root+`/pages/${n}/${n}.js`,'utf8');a.ok(new RegExp(`onShow\\(\\)\\s*\\{\\s*TB\\.select\\(this, ${i}\\)`).test(js),n+' onShow selects '+i);a.ok(/^const TB = require\('..\/..\/utils\/tabbar.js'\)/m.test(js),n+' requires tabbar at top level');});
// 再点当前标签：回到顶部，不切页
c.go({currentTarget:{dataset:{i:'1'}}});a.equal(scrolled,1);a.equal(switched,null);
// 点别的标签：本实例透镜滑过去（有动画），并切页
c.go({currentTarget:{dataset:{i:'0'}}});a.equal(switched,'/pages/schedule/schedule');a.equal(c.data.selected,0);a.equal(c.data.snap,false);
// 回到这一页：onShow 无动画地停回自己的标签（不会从上次点的位置滑回来）
TB.select(page(c),1);a.equal(c.data.selected,1);a.equal(c.data.snap,true);
// 四个实例来回切，各自始终亮在自己的标签
const bars=[mk(),mk(),mk(),mk()];[0,3,1,2,0,1,3].forEach(i=>{bars[i].go({currentTarget:{dataset:{i:String((i+1)%4)}}});TB.select(page(bars[i]),i);});bars.forEach((b,i)=>{TB.select(page(b),i);a.equal(b.data.selected,i);a.equal(b.data.snap,true);});
require(path.join(root,'utils/cfg.js')).setTheme('dark');a.equal(c.data.dk,true);a.ok(/--glass:/.test(c.data.ps));
def.lifetimes.detached.call(c);bars.forEach(b=>def.lifetimes.detached.call(b));
// watch
const tb={data:{},setData(d){Object.assign(this.data,d)}};
const pg={data:{selectorType:''},setData(d){Object.assign(this.data,d)},getTabBar:()=>tb};TB.watch(pg,['selectorType']);
pg.setData({x:1});a.equal(tb.data.hide,undefined);pg.setData({selectorType:'city'});a.equal(tb.data.hide,true);pg.setData({selectorType:''});a.equal(tb.data.hide,false);
console.log('PASS: liquid-glass tab bar — pages set their own tab on show (no route guessing, no cross-page slide), re-tap scrolls to top, taps slide within one bar, dark mode, hides under popups.');
