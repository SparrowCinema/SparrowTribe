// 小程序吸顶玻璃标题栏（2026-12-14）：专题、片目、我的三页改用自绘标题栏（components/glass-nav）。
// 页面顶部时透明、和页面同色；上滑越过 8px 后变成底边渐隐的毛玻璃（--glass-thick），没有分隔线，跟随「外观」浅色 / 暗色。
// 在单独的进程里跑：测试改了 global.wx
if(!process.env.GNMP_CHILD){const r=require('node:child_process').spawnSync(process.execPath,[__filename],{env:{...process.env,GNMP_CHILD:'1'},stdio:'inherit'});if(r.status)process.exitCode=r.status;return;}
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert'),root=path.join(__dirname,'../miniprogram');
global.wx={getWindowInfo:()=>({statusBarHeight:47,windowWidth:390}),getMenuButtonBoundingClientRect:()=>({top:51,height:32,left:296,width:87})};
const GN=require(path.join(root,'utils/glassnav.js'));
// 1. 几何：标题栏与胶囊上下对齐，左右留出胶囊宽度
const g=GN.geo();a.equal(g.sb,47);a.equal(g.nh,(51-47)*2+32);a.equal(g.h,47+40);a.equal(g.pad,94);a.equal(GN.height(),87);
// 2. 滚动：只在越过阈值时 setData
const pg={data:{},n:0,setData(o){this.n++;Object.assign(this.data,o);}};
GN.scroll(pg,{scrollTop:0});a.equal(pg.n,0,'no setData at the top');
GN.scroll(pg,{scrollTop:30});GN.scroll(pg,{scrollTop:200});a.equal(pg.n,1);a.equal(pg.data.gnOn,true);
GN.scroll(pg,{scrollTop:3});a.equal(pg.n,2);a.equal(pg.data.gnOn,false);
// 3. 组件：玻璃层用厚玻璃、底边渐隐、透明度过渡，没有分隔线；层级低于各页弹层
const c=root+'/components/glass-nav/index';
a.ok(JSON.parse(fs.readFileSync(c+'.json','utf8')).component);
const css=fs.readFileSync(c+'.wxss','utf8');
for(const k of ['var(--glass-thick','backdrop-filter','mask-image','linear-gradient(to bottom','opacity: 0','.gn.on .gn-glass { opacity: 1; }','var(--fg','prefers-reduced-motion'])a.ok(css.includes(k),'glass-nav wxss has '+k);
a.ok(!/border(-bottom)?\s*:/.test(css)&&!/box-shadow/.test(css),'no divider line under the bar');
const z=+css.match(/\.gn \{[^}]*z-index: (\d+)/)[1];a.ok(z<50,'nav sits below page overlays (z '+z+')');
const w=fs.readFileSync(c+'.wxml','utf8');a.ok(/class="gn-sp"/.test(w),'spacer keeps the content below the bar');a.ok(/\{\{on \? 'on' : ''\}\}/.test(w));
// 4. 暗色厚玻璃有色值
a.ok(/--glass-thick:rgba\(33,27,21,\.9\)/.test(fs.readFileSync(root+'/utils/cfg.js','utf8')),'dark --glass-thick in cfg.js DARK');
// 5. 三个页面接上
const T={programmes:'专题',films:'片目',my:'我的观影护照'};
for(const p in T){const b=root+'/pages/'+p+'/'+p,j=JSON.parse(fs.readFileSync(b+'.json','utf8'));
  a.equal(j.navigationStyle,'custom',p+' uses the custom bar');a.equal(j.usingComponents['glass-nav'],'/components/glass-nav/index');a.equal(j.navigationBarTitleText,T[p],p+' keeps its title');
  const x=fs.readFileSync(b+'.wxml','utf8'),i=x.indexOf('<glass-nav');a.ok(i>0&&i<x.indexOf('<view class="brandbar">'),p+' bar sits above the brand row');
  a.ok(x.includes(`<glass-nav title="{{L.t(i,'${T[p]}')}}" on="{{gnOn}}" />`),p+' bar title follows the language');
  const s=fs.readFileSync(b+'.js','utf8');a.ok(/onPageScroll\(e\) \{ T\.scroll\(this, e\); GN\.scroll\(this, e\); \}/.test(s),p+' toggles the glass on scroll');}
a.ok(/pageScrollTo\(\{selector:'\.fp',offsetTop:-\(GN\.height\(\)\+8\)/.test(fs.readFileSync(root+'/pages/my/my.js','utf8')),'passport jump clears the bar');
console.log('PASS: glass nav on 专题 / 片目 / 我的 (transparent at top, fading frosted glass after scroll, no divider, follows the theme).');
