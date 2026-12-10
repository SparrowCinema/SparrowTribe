// 液态玻璃嫁接件（vendor/liquid-glass）的回归检查（2026-12-10，PR #880 之后的三处修复）。
// lg.js 是打包产物，这里直接检查产物里的关键写法，免得重新打包时丢掉。
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const css=fs.readFileSync(path.join(root,'app.css'),'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
const lg=fs.readFileSync(path.join(root,'vendor/liquid-glass/lg.js'),'utf8');
const src=fs.readFileSync(path.join(root,'vendor/liquid-glass/src/features.tsx'),'utf8');

// 1. 输入框字号：任何带 !important 的输入框字号都必须 ≥16px，否则会盖过全局防缩放规则，iOS / 微信聚焦时放大整页。
for(const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)){
  if(!/\binput\b|\btextarea\b|\bselect\b/.test(m[1]))continue;
  const f=m[2].match(/font-size:\s*([^;}!]+?)\s*!important/);
  if(f)assert.ok(/^(1[6-9]|[2-9]\d)px$/.test(f[1]),'input font-size overridden below 16px: '+m[1].trim()+' => '+f[1]);
}

// 2. 分段切换：网站自己的选中状态（.on / aria-pressed）优先，嫁接写进去的 aria-checked 只作兜底
//    （地图「街道 / 手绘」只在原地切换 .on，曾因旧的 aria-checked 让高亮卡在「街道」）。
assert.ok(/findIndex\(([\w$]+)=>\1\.matches\('\.on,\[aria-pressed="true"\]'\)\)/.test(lg),'lg.js: segmented lens prefers .on / aria-pressed');
assert.ok(src.includes(`x.matches('.on,[aria-pressed="true"]')`),'features.tsx: segmented lens prefers .on / aria-pressed');

// 3. 片目搜索：返回片目时把保存的搜索词写进玻璃搜索框，和下方已筛选的列表一致。
/* 压缩变量名随每次打包变化，只认结构 */
assert.ok(/[\w$]+=\(0,[\w$]+\.createRoot\)\([\w$]+\);\(\(\)=>\{let ([\w$]+)=[\w$]+\.value;if\(!\1\)return;/.test(lg),'lg.js: films search box restores stored query');
assert.ok(src.includes("GlassSearch has no initial-query prop"),'features.tsx: films search box restores stored query');

// 4. 片目玻璃搜索框的画布左右伸出约 44px：不裁掉会把页面撑宽，手机浏览器缩小页面，底栏被挤到屏幕外。
assert.ok(/html\.lg-more \.lg-search-wrap\{[^}]*overflow-x:clip/.test(css),'app.css: .lg-search-wrap clips horizontal overflow (page must not widen on phones)');

console.log('PASS: liquid-glass grafts — input font-size ≥16px, segmented lens follows site state, films search restores stored query, search glass does not widen the page.');
