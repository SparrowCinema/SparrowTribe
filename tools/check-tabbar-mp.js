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
const c={data:JSON.parse(JSON.stringify(def.data)),setData(d){Object.assign(this.data,d)},...def.methods};
def.lifetimes.attached.call(c);
const a=require('assert');
a.equal(c.data.selected,2);a.equal(c.data.items.length,4);a.equal(c.data.items[0].t,'排片');a.ok(/--r:/.test(c.data.ps));a.equal(c.data.dk,false);
c.go({currentTarget:{dataset:{i:'2'}}});a.equal(scrolled,1);a.equal(switched,null);
c.go({currentTarget:{dataset:{i:'0'}}});a.equal(switched,'/pages/schedule/schedule');a.equal(c.data.selected,0);
route='pages/my/my';def.pageLifetimes.show.call(c);a.equal(c.data.selected,3);
require(path.join(root,'utils/cfg.js')).setTheme('dark');a.equal(c.data.dk,true);a.ok(/--glass:/.test(c.data.ps));
def.lifetimes.detached.call(c);
// watch
const TB=require(path.join(root,'utils/tabbar.js'));const tb={data:{},setData(d){Object.assign(this.data,d)}};
const pg={data:{selectorType:''},setData(d){Object.assign(this.data,d)},getTabBar:()=>tb};TB.watch(pg,['selectorType']);
pg.setData({x:1});a.equal(tb.data.hide,undefined);pg.setData({selectorType:'city'});a.equal(tb.data.hide,true);pg.setData({selectorType:''});a.equal(tb.data.hide,false);
// 跨页滑动：新页面的透镜先无动画停在上一页点亮的位置，下一帧滑到自己的标签
const G={};global.getApp=()=>({globalData:G});
const mk=()=>({data:JSON.parse(JSON.stringify(def.data)),setData(d,cb){Object.assign(this.data,d);cb&&cb()},...def.methods});
route='pages/schedule/schedule';const p1=mk();def.lifetimes.attached.call(p1);a.equal(p1.data.selected,0);a.equal(p1.data.snap,false);a.equal(G.tabSel,0);
route='pages/my/my';const p2=mk();def.lifetimes.attached.call(p2);a.equal(p2.data.selected,0);a.equal(p2.data.snap,true);a.equal(G.tabSel,3);
setTimeout(()=>{a.equal(p2.data.selected,3);a.equal(p2.data.snap,false);
  route='pages/schedule/schedule';def.pageLifetimes.show.call(p1);a.equal(p1.data.selected,3);a.equal(p1.data.snap,true);
  setTimeout(()=>{a.equal(p1.data.selected,0);a.equal(p1.data.snap,false);def.lifetimes.detached.call(p1);def.lifetimes.detached.call(p2);
    console.log('PASS: liquid-glass tab bar — custom tabBar, route highlight, re-tap scrolls to top, dark mode, hides under popups, lens slides over from the previous tab.');},60);
},60);
