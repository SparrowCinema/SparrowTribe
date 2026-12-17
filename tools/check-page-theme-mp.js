// 小程序整页暗色不闪白（2026-12-14）：手机是浅色、小程序里选了暗色时，以前新页面第一帧按浅色画（page-style 的暗色变量要等 onLoad 的 setData），
// 原生窗口和下拉露出的底色按 theme.json 走系统浅色、要等 onShow 才换，打开页面和切标签时整页闪一下白。
// 现在：Page 包装在注册时把暗色变量和底色并进初始数据（cfg.reg），每页 page-meta 用 pmBg / pmBgt 设底色，onLoad 就重设原生栏。
// 在单独的进程里跑：测试改了 global.wx / Page
if(!process.env.PTMP_CHILD){const r=require('node:child_process').spawnSync(process.execPath,[__filename],{env:{...process.env,PTMP_CHILD:'1'},stdio:'inherit'});if(r.status)process.exitCode=r.status;return;}
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert'),root=path.join(__dirname,'../miniprogram');
const store={'sk-theme':'dark'},calls=[];
global.wx={getStorageSync:k=>store[k],setStorageSync:(k,v)=>store[k]=v,removeStorageSync:k=>delete store[k],getWindowInfo:()=>({windowWidth:390}),getAppBaseInfo:()=>({theme:'light'}),onThemeChange(){},
  setNavigationBarColor:o=>calls.push(['nav',o.backgroundColor]),setBackgroundColor:o=>calls.push(['bg',o.backgroundColor]),setBackgroundTextStyle:o=>calls.push(['bgt',o.textStyle])};
const CFG=require(path.join(root,'utils/cfg.js')),TOK=require(path.join(root,'utils/tokens.js'));
// 1. 系统浅色 + 小程序暗色：初始数据带暗色变量与暗色底色
const f=CFG.first();a.ok(f.ps.includes(TOK.DARK)&&f.ps.includes('--glass:'),'first frame carries the dark variables');a.equal(f.dk,true,'first frame picks the dark brand logos');a.equal(f.pmBg,TOK.PAL.dark.page);a.equal(f.pmBgt,TOK.PAL.dark.bgt);
a.ok(!/--r:/.test(f.ps),'first frame leaves --r to app.wxss (no size jump)');
const v=CFG.view('pages/films/films');a.equal(v.pmBg,TOK.PAL.dark.page);a.ok(v.ps.includes(TOK.DARK));
// 2. reg：页面自己的 data 优先；换外观后新开的页面按新外观
const o1={data:{x:1}},o2={data:{pmBg:'#123456'}};CFG.reg(o1);CFG.reg(o2);
a.equal(o1.data.x,1);a.equal(o1.data.pmBg,TOK.PAL.dark.page);a.equal(o2.data.pmBg,'#123456','page own data wins');
CFG.setTheme('light');a.equal(o1.data.pmBg,TOK.PAL.light.page,'theme switch refreshes registered page defaults');a.equal(o1.data.dk,false);a.equal(o1.data.ps,'');a.equal(o2.data.pmBg,'#123456');
CFG.setTheme('dark');a.ok(o1.data.ps.includes(TOK.DARK));
// 3. app.js 的 Page 包装：注册时 reg，onLoad 就重设原生栏
const app=fs.readFileSync(root+'/app.js','utf8');a.ok(/CFG\.reg\(o\)/.test(app),'Page wrapper registers initial theme data');
a.ok(/o\.onLoad = function \(q\) \{ try \{ CFG\.bind\(this\); CFG\.chrome\(\);/.test(app),'native bars are set in onLoad');
// 4. 每个页面的 page-meta 都带底色属性，且没有页面在自己的 data 里把 ps 写成空串
const aj=JSON.parse(fs.readFileSync(root+'/app.json','utf8'));let pages=[...aj.pages];for(const s of aj.subpackages||aj.subPackages||[])pages=pages.concat(s.pages.map(p=>s.root.replace(/\/$/,'')+'/'+p));
for(const p of pages){const w=fs.readFileSync(path.join(root,p+'.wxml'),'utf8'),m=w.match(/<page-meta[^>]*>/);a.ok(m,p+' has page-meta');
  for(const at of ['background-color="{{pmBg}}"','background-color-top="{{pmBg}}"','background-color-bottom="{{pmBg}}"','root-background-color="{{pmBg}}"','background-text-style="{{pmBgt}}"','page-style="{{ps}}"'])a.ok(m[0].includes(at),p+' page-meta '+at);
  const js=fs.readFileSync(path.join(root,p+'.js'),'utf8');a.ok(!/^\s*ps\s*:\s*''/m.test(js),p+' must not reset ps to empty in its data');}
console.log('PASS: page first frame follows the in-app theme on '+pages.length+' pages (dark variables + page-meta background), native bars reset in onLoad.');
