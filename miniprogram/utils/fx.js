// Lottie 小动画（2026-12-11，与网站 js/fx.js 同一套动画）：盖章、现场签到成功的印章落下，拆盲盒开票的光点，票根册 / 海报墙空状态的胶片盘。
// 播放库 lottie-miniprogram（MIT）和内置动画都在 collect 分包（packages/collect/utils/fx-pack.js），第一次要播时 require.async 加载，不占主包。
// 动画优先用云端配置里的版本（cfg.fxData，网站部署时自动带上，换动画不用重新上传），没有或不完整时用分包内置版本。
// 颜色按浅色 / 暗色换成墨色、金色、灰字色（utils/lottie-fx.js 的 tint）。
// 页面 wxml 需要放：一次性动画 <canvas wx:if="{{lfx.on}}" type="2d" id="fx-cv" class="fx-cv" style="left:{{lfx.x}}px;top:{{lfx.y}}px;width:{{lfx.s}}px;height:{{lfx.s}}px"></canvas>
//                  循环动画   <canvas type="2d" id="fx-loop" class="fx-loop"></canvas>（app.wxss 有 .fx-cv / .fx-loop 样式）
// 播放库同一时间只能接一块画布（lottie.setup 是全局的），所以新动画开始前会停掉旧的；循环动画在页面 onHide / onUnload 时调 stop。
const cfg = require('./cfg.js');
const Fx = require('./lottie-fx.js');
// 颜色与网站相同，取自 shared/tokens.js 的 accent / gold / muted（tools/check-tokens.js 会比对）
const PAL = { light: { ink: '#8e2a22', gold: '#b8892f', muted: '#6b5c48' }, dark: { ink: '#e0705e', gold: '#d8b46a', muted: '#a8977f' } };
let packP = null, cur = null;
// 基础库太旧（没有 require.async）或在测试里运行时不播放
const pack = () => packP || (packP = (typeof require.async === 'function' ? require.async('../packages/collect/utils/fx-pack.js') : Promise.reject(new Error('require.async'))).catch(e => { packP = null; throw e; }));
const pal = () => PAL[cfg.isDark() ? 'dark' : 'light'];
const animData = (p, name) => { const d = cfg.fxData(name); return Fx.valid(d) ? d : p.data[name]; };
let PR = 2, WIN = { w: 375, h: 667 };
try { const w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(); PR = w.pixelRatio || 2; WIN = { w: w.windowWidth || 375, h: w.windowHeight || 667 }; } catch (e) { }
// 停掉正在播的动画（一次性的同时收起画布）
function stop(page) {
  const c = cur; if (!c || (page && c.page !== page)) return;
  cur = null; clearTimeout(c.timer);
  try { c.a.destroy(); } catch (e) { }
  if (c.kind === 'pop') { try { c.page.setData({ 'lfx.on': false }); } catch (e) { } }
}
function canvasNode(page, sel, cb) {
  try { page.createSelectorQuery().select(sel).fields({ node: true, size: true }).exec(res => cb(res && res[0])); } catch (e) { cb(null); }
}
function start(p, node, w, h, name, loop, extraPal) {
  node.width = Math.round(w * PR); node.height = Math.round(h * PR);
  p.lottie.setup(node);
  return p.lottie.loadAnimation({ loop, autoplay: true, animationData: Fx.tint(animData(p, name), Object.assign({}, pal(), extraPal || {})), rendererSettings: { context: node.getContext('2d') } });
}
// 一次性动画，盖在 o.at 选中的元素中心（没有就在屏幕中上方）。o.k：边长是元素长边的几倍；o.min / o.max：边长上下限（px）；o.pal：换色
function play(page, name, o) {
  o = o || {};
  pack().then(p => new Promise(ok => {
    if (!o.at) return ok([p, null]);
    try { page.createSelectorQuery().select(o.at).boundingClientRect(r => ok([p, r])).exec(); } catch (e) { ok([p, null]); }
  })).then(([p, r]) => {
    if (page.__fxGone) return;
    const has = r && r.width && r.height;
    const s = Math.round(Math.min(o.max || 220, Math.max(o.min || 120, has ? Math.max(r.width, r.height) * (o.k || 1.7) : 200)));
    const x = Math.round(has ? r.left + r.width / 2 - s / 2 : (WIN.w - s) / 2), y = Math.round(has ? r.top + r.height / 2 - s / 2 : WIN.h * 0.38 - s / 2);
    stop();
    page.setData({ lfx: { on: true, x, y, s } }, () => canvasNode(page, '#fx-cv', res => {
      if (!res || !res.node || page.__fxGone) { try { page.setData({ 'lfx.on': false }); } catch (e) { } return; }
      let a;
      try { a = start(p, res.node, s, s, name, false, o.pal); } catch (e) { page.setData({ 'lfx.on': false }); return; }
      const c = cur = { a, page, kind: 'pop', timer: 0 };
      const end = () => { if (cur === c) stop(); };
      c.timer = setTimeout(end, 4000);
      a.addEventListener('complete', end);
    }));
  }).catch(() => { });
}
// 循环动画（空状态），画在 #fx-loop 上
function loop(page, name) {
  if (cur && cur.page === page && cur.kind === 'loop') return;
  pack().then(p => canvasNode(page, '#fx-loop', res => {
    if (!res || !res.node || page.__fxGone || (cur && cur.kind === 'pop')) return;
    stop();
    try { cur = { a: start(p, res.node, res.width || 96, res.height || 96, name, true), page, kind: 'loop', timer: 0 }; } catch (e) { }
  })).catch(() => { });
}
// 页面卸载时调用：停掉并不再开始这页的动画
function leave(page) { page.__fxGone = true; stop(page); }
module.exports = { play, loop, stop, leave };
