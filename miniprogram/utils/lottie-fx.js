/* 由 tools/build-fallback.js 从 shared/lottie-fx.js 复制，请改 shared/lottie-fx.js 后重新运行。 */
/* shared/lottie-fx.js — Lottie 小动画的共用部分（2026-12-11）：网站直接加载（window.SparrowFx）；
   小程序副本 miniprogram/utils/lottie-fx.js 由 node tools/build-fallback.js 复制，请改这里后重新运行。
   动画文件在 data/lottie/<名>.json（tools/make-lottie.js 生成）。动画里用占位色写死颜色：
   纯红 [1,0,0] = 墨色（--accent），纯绿 [0,1,0] = 金色（--gold），纯蓝 [0,0,1] = 灰字色（--muted）；
   tint 按当前主题把占位色换成真实颜色（浅色 / 暗色都对），不是占位色的颜色原样保留。只用 ES5。 */
(function (root) {
  var NAMES = ['stamp', 'reveal', 'reel'];
  var SLOT = { ink: [1, 0, 0], gold: [0, 1, 0], muted: [0, 0, 1] };
  // 浅色与暗色的默认色值，与网站 app.css 的 --accent / --gold / --muted 一致（小程序用自己的色值，见 miniprogram/utils/fx.js）
  var PAL = {
    light: { ink: '#8e2a22', gold: '#b8892f', muted: '#7a6a55' },
    dark: { ink: '#e0705e', gold: '#d8b46a', muted: '#a8977f' }
  };
  function rgb(c) {
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c || '').trim());
    if (!m) return null;
    var h = m[1].length === 3 ? m[1].replace(/(.)/g, '$1$1') : m[1];
    return [0, 2, 4].map(function (i) { return Math.round(parseInt(h.substr(i, 2), 16) / 255 * 1000) / 1000; });
  }
  function slotOf(k) {
    if (!k || k.length < 3 || typeof k[0] !== 'number') return '';
    for (var n in SLOT) { var s = SLOT[n]; if (k[0] === s[0] && k[1] === s[1] && k[2] === s[2]) return n; }
    return '';
  }
  // 返回换好颜色的副本（原数据不动，可重复使用）
  function tint(data, pal) {
    var p = pal || PAL.light, c = {};
    for (var n in SLOT) c[n] = rgb(p[n]) || rgb(PAL.light[n]);
    var copy = JSON.parse(JSON.stringify(data));
    (function walk(o) {
      if (!o || typeof o !== 'object') return;
      if ((o.ty === 'fl' || o.ty === 'st') && o.c && o.c.a === 0) {
        var s = slotOf(o.c.k);
        if (s) o.c.k = c[s].concat([o.c.k.length > 3 ? o.c.k[3] : 1]);
      }
      for (var k in o) if (o.hasOwnProperty(k) && o[k] && typeof o[k] === 'object') walk(o[k]);
    })(copy);
    return copy;
  }
  // 简单校验：能当 Lottie 播的对象（网站读到坏文件、小程序云端配置里的动画缺字段时，改用内置版本）
  function valid(d) { return !!(d && typeof d === 'object' && d.layers && d.layers.length && d.w > 0 && d.h > 0 && d.op > d.ip); }
  var api = { NAMES: NAMES, PAL: PAL, tint: tint, valid: valid };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SparrowFx = api;
})(typeof window !== 'undefined' ? window : this);
