// 云端配置（data/config.json 经 getData 下发）：字号缩放、公告、提示文案。改配置不用重新上传小程序。
const KEY = 'sk-cfg';
let C = { scale: 1, notice: '', tips: {} };
try { const s = wx.getStorageSync(KEY); if (s && typeof s === 'object') C = Object.assign(C, s); } catch (e) { }
const subs = [];
const scale = () => { const v = Number(C.scale); return v >= 0.8 && v <= 1.2 ? v : 1; };
// 字号单独缩放（data/config.json 的 font，0.85–1.25）：只改文字，不动间距与海报；改云端配置即可，不用重新上传
const font = () => { const v = Number(C.font); return v >= 0.85 && v <= 1.25 ? v : 1; };
// 与 app.wxss 一致：屏宽 ≤600px 时 1 个 --r = 屏宽/750，更宽的屏固定 0.552px；再乘云端缩放
// 专题页(列表+详情)整页等比缩小：只改 --r，字号、间距、封面一起按比例变
const PAGE_K = { 'pages/programmes/programmes': 1, 'pages/programme/programme': 0.9 };
const ps = route => {
  let w = 375; try { w = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowWidth || 375; } catch (e) { }
  const r = (w <= 600 ? w / 750 : 0.552) * scale() * (PAGE_K[route] || 1);
  // --r 管尺寸；--fr 管字号（= --r × 云端 font，font=1 时与原来完全一样）
  return '--r:' + r.toFixed(5) + 'px;--fr:' + (r * font()).toFixed(5) + 'px;' + (isDark() ? DARK : '');
};
// ---- 外观：跟随系统 / 浅色 / 暗色（选择存在本机 sk-theme；暗色靠 page-style 覆盖 app.wxss 里的颜色变量） ----
const TKEY = 'sk-theme';
let T = 'auto';
try { const v = wx.getStorageSync(TKEY); if (v === 'light' || v === 'dark') T = v; } catch (e) { }
const sysTheme = () => { try { const b = wx.getAppBaseInfo ? wx.getAppBaseInfo() : wx.getSystemInfoSync(); return b && b.theme === 'dark' ? 'dark' : 'light'; } catch (e) { return 'light'; } };
const isDark = () => T === 'dark' || (T === 'auto' && sysTheme() === 'dark');
const TOK = require('./tokens.js');
// 颜色变量来自 shared/tokens.js（tools/build-tokens.js 生成 utils/tokens.js），这里只补玻璃、图标滤镜等小程序独有的暗色值
const DARK = TOK.DARK + '--tier1:#a83a2a;--tier2:#7d5a12;--tier3:#2c6f6a;--float:rgba(33,27,21,.94);--glass:rgba(33,27,21,.7);--glass-rim:rgba(255,255,255,.14);--glass-hi:rgba(255,255,255,.18);--glass-shade:rgba(0,0,0,.55);--glass-ink:rgba(58,48,39,.82);--glass-ink-rim:rgba(255,255,255,.14);--glass-thick:rgba(33,27,21,.9);--glass-lens:rgba(255,255,255,.14);--glass-lens-hi:rgba(255,255,255,.22);--glass-lens-lo:rgba(255,255,255,.05);--glass-lens-acc:rgba(217,99,79,.16);--glass-lens-teal:rgba(74,163,157,.18);--ic-filter:brightness(0) invert(.88);--ic-bg:transparent;--barS:22%;--barL:26%;--lineL:40%;--inkL:90%;';
// 微信原生的导航栏、底部标签栏、页面底色不吃 CSS，只能用接口按当前外观改；非标签页调用标签栏接口会失败，已吞掉
const PAL = TOK.PAL;
const chrome = () => {
  const p = PAL[isDark() ? 'dark' : 'light'], nop = { fail() { } };
  try { wx.setNavigationBarColor(Object.assign({ frontColor: p.front, backgroundColor: p.nav }, nop)); } catch (e) { }
  try { wx.setBackgroundColor(Object.assign({ backgroundColor: p.page, backgroundColorTop: p.page, backgroundColorBottom: p.page }, nop)); } catch (e) { }
  try { wx.setBackgroundTextStyle(Object.assign({ textStyle: p.bgt }, nop)); } catch (e) { }
  // 底部标签栏已改为自定义液态玻璃组件（custom-tab-bar），它经 bind 自己跟随外观，不再调原生标签栏接口
};
// pmBg / pmBgt：页面根节点 page-meta 的底色与下拉文字颜色，跟页面第一次渲染一起生效。
// 原生窗口底色、下拉露出的底色按 theme.json 走系统外观；手机是浅色、小程序里选了暗色时，以前要等 onShow 调接口才换，
// 打开页面和切标签的一瞬间先露出浅色底，看着像整页闪白。
const view = route => { const p = PAL[isDark() ? 'dark' : 'light']; return { ps: ps(route), notice: String(C.notice || ''), dk: isDark(), tpref: T, pmBg: p.page, pmBgt: p.bgt }; };
// 页面初始数据（app.js 在 Page() 时并进 data）：第一帧就带上暗色变量与底色，不等 onLoad 的 setData。
// --r / --fr 不放进来，第一帧用 app.wxss 里按屏宽算的默认值，onLoad 后再换成带云端缩放的值（与以前一样）。
// dk 也放进来：排片 / 专题 / 片目 / 我的顶部的麻雀标志按 dk 选深色版，以前第一帧没有 dk，先画浅色版、onLoad 后再换，
// 每个标签第一次打开时标志会闪一下（2026-12-17）。
const first = () => { const p = PAL[isDark() ? 'dark' : 'light']; return { ps: isDark() ? DARK : '', dk: isDark(), pmBg: p.page, pmBgt: p.bgt }; };
// 已登记的页面定义（app.js 的 Page 包装）；换外观后把它们的初始数据也换掉，之后新开的页面第一帧仍是新外观
const defs = [];
const reg = o => { const f = first(); o.data = Object.assign({}, f, o.data || {}); defs.push({ o, f }); };
const refresh = () => { const f = first(); defs.forEach(d => { try { Object.keys(f).forEach(k => { if (d.o.data[k] === d.f[k]) d.o.data[k] = f[k]; }); d.f = f; } catch (e) { } }); };
const set = c => {
  if (!c || typeof c !== 'object') return;
  C = Object.assign({ scale: 1, notice: '', tips: {} }, c);
  try { wx.setStorageSync(KEY, C); } catch (e) { }
  subs.slice().forEach(fn => fn(view()));
};
// 给页面绑定：取当前配置，并在配置更新时刷新
const bind = page => {
  const mine = () => view(page.route);
  page.setData(mine());
  const fn = () => { try { page.setData(mine()); } catch (e) { } };
  subs.push(fn); page.__cfgOff = () => { const i = subs.indexOf(fn); if (i >= 0) subs.splice(i, 1); };
};
const setTheme = p => {
  T = p === 'light' || p === 'dark' ? p : 'auto';
  try { T === 'auto' ? wx.removeStorageSync(TKEY) : wx.setStorageSync(TKEY, T); } catch (e) { }
  subs.slice().forEach(fn => fn(view()));
  refresh();
  chrome();
};
// 系统外观变了（只有选「跟随系统」时才有影响）：刷新所有页面并重设原生栏
try { wx.onThemeChange && wx.onThemeChange(() => { if (T === 'auto') { subs.slice().forEach(fn => fn(view())); refresh(); chrome(); } }); } catch (e) { }
const tip = (key, dflt) => { const a = C.tips && C.tips[key]; return Array.isArray(a) && a.length ? a.map(String) : dflt; };
// Lottie 小动画（utils/fx.js）：部署时 tools/build-lottie.js 把 data/lottie/*.json 放进 data/config.json 的 lottie，换动画不用重新上传
const fxData = name => { const L = C.lottie; return L && typeof L === 'object' && L[name] && typeof L[name] === 'object' ? L[name] : null; };
module.exports = { set, bind, tip, view, first, reg, setTheme, chrome, fxData, isDark };
