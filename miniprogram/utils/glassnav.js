// 专题、片目、我的三页的自绘标题栏（吸顶玻璃）。
// 几何：状态栏高度 + 与胶囊按钮对齐的标题栏高度；标题左右各留出胶囊的宽度，居中不压到胶囊。
// 滚动：页面 onPageScroll(e){ GN.scroll(this, e); }，只在越过 ON 时 setData gnOn，玻璃层用透明度过渡淡入。
const ON = 8;
let G = null;
function geo() {
  if (G) return G;
  let sb = 20, ww = 375, nh = 44, pad = 96;
  try { const w = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(); sb = w.statusBarHeight || sb; ww = w.windowWidth || ww; } catch (e) { }
  try {
    const m = wx.getMenuButtonBoundingClientRect && wx.getMenuButtonBoundingClientRect();
    if (m && m.height && m.top >= sb) { nh = (m.top - sb) * 2 + m.height; pad = Math.max(88, ww - m.left); }
  } catch (e) { }
  G = { sb, nh, pad, h: sb + nh };
  return G;
}
function height() { return geo().h; }
function scroll(page, e) { const on = e.scrollTop > ON; if (on !== !!page.data.gnOn) page.setData({ gnOn: on }); }
module.exports = { geo, height, scroll, ON };
