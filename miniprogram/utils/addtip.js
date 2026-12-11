// 「添加到我的小程序」轻提示（2026-12-10）：排片首页右上角一个深色气泡，箭头指向微信胶囊里的「···」。
// 做法参照成熟小程序的引导，原则是只提醒还没添加、而且已经回来用过的人，不反复打扰：
// - 已添加的不出现：基础库 2.29.1 起用 wx.checkIsAddedToMyMiniProgram 判断；从「我的小程序」列表（场景 1103 / 1104 / 电脑版 1257）
//   或安卓桌面图标（1023）打开，也当作已添加，以后不再提示。旧基础库没有这个接口时只按下面的次数规则。
// - 第一次打开不打扰（多半是从分享卡片进来先看内容），从第 2 次启动起才出现；进入首页约 1.5 秒后出现，期间切走就不弹。
// - 每次启动最多一次，累计最多 3 次，两次之间至少隔 3 天；10 秒自动消失；点气泡本身只收起这一次，点 × 以后不再出现。
// - 电脑版微信（Windows / Mac）胶囊位置不同，不显示；本次启动已经弹过「主页」提示（utils/hometip.js）时不再弹。
// - 文案可在 data/config.json 的 tips.addmine 里改（两行：标题、说明，中文界面用），不用重新上传小程序。
// 本机记录 sk-addtip：{ n 启动次数, k 已显示次数, last 上次显示时间, off 点过 ×, added 已添加 }。
const KEY = 'sk-addtip';
const ADDED_SCENES = { 1023: 1, 1103: 1, 1104: 1, 1257: 1 };
const DELAY = 1500, LIFE = 10000, MAX = 3, GAP = 3 * 864e5;
const ZH = ['添加到「我的小程序」', '点右上角「···」添加，下次在微信首页下拉就能打开'];
const EN = ['Add to My Mini Programs', 'Tap ··· at top right, then pull down in Chats to open it next time'];

const load = () => { try { const s = wx.getStorageSync(KEY); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } };
const save = s => { try { wx.setStorageSync(KEY, s); } catch (e) { } };

// app.js 的 onLaunch 调用：记一次启动
function launch() { const s = load(); s.n = (s.n || 0) + 1; save(s); }
// app.js 的 onShow 调用（冷启动、从后台切回都会走）：从「我的小程序」或桌面图标打开说明已经添加过
function scene(sc) { if (!ADDED_SCENES[Number(sc)]) return; const s = load(); if (!s.added) { s.added = 1; save(s); } }

// 现在是否该提示（不含「是否已添加」的接口判断）
function due(s, now) {
  if (s.off || s.added) return false;
  if ((s.n || 0) < 2 || (s.k || 0) >= MAX) return false;
  return !(s.last && now - s.last < GAP);
}
function isPC() {
  try { const p = String((wx.getDeviceInfo ? wx.getDeviceInfo() : wx.getSystemInfoSync()).platform || '').toLowerCase(); return p === 'windows' || p === 'mac'; } catch (e) { return false; }
}
// 是否已添加：true / false；接口不可用或失败时按未添加处理（只是多提示一次，不会出错）
function checkAdded(cb) {
  try {
    if (typeof wx.checkIsAddedToMyMiniProgram !== 'function') return cb(false);
    wx.checkIsAddedToMyMiniProgram({ success: r => cb(!!(r && r.added)), fail: () => cb(false) });
  } catch (e) { cb(false); }
}
// 气泡右边与胶囊右边对齐，箭头对准胶囊左半边的「···」（单位 px，原生导航栏下页面坐标与屏幕横坐标一致）
function place() {
  let W = 375, m = null;
  try { W = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowWidth || W; } catch (e) { }
  try { m = wx.getMenuButtonBoundingClientRect(); } catch (e) { }
  if (!m || !m.width || m.right > W) m = { left: W - 94, right: W - 7, width: 87 };
  return { r: Math.max(4, Math.round(W - m.right)), a: Math.round(m.width * 0.75 - 7) }; // 箭头宽 14px，a 是箭头右边到气泡右边的距离
}
function text() {
  let en = false; try { en = require('./i18n.js').isEn(); } catch (e) { }
  if (en) return EN;
  let c = ZH; try { c = require('./cfg.js').tip('addmine', ZH); } catch (e) { }
  return [c[0] || ZH[0], c[1] || ZH[1]];
}

// 排片页 onShow 调用
function show(page) {
  try {
    const g = getApp().globalData;
    if (g.addTipDone || g.homeTipShown || page._addTipW) return;
    if (!due(load(), Date.now()) || isPC()) return;
    page._addTipW = setTimeout(() => {
      page._addTipW = null;
      checkAdded(added => {
        if (g.addTipDone || g.homeTipShown) return;
        const s = load();
        if (added) { s.added = 1; save(s); g.addTipDone = 1; return; }
        if (!page._addTipOn || !due(s, Date.now())) return; // 等待期间已切到别的页面
        g.addTipDone = 1;
        s.k = (s.k || 0) + 1; s.last = Date.now(); save(s);
        const p = place(), c = text();
        page.setData({ addTip: { r: p.r, a: p.a, t: c[0], s: c[1] } });
        clearTimeout(page._addTipT); page._addTipT = setTimeout(() => hide(page), LIFE);
      });
    }, DELAY);
  } catch (e) { }
}
// 排片页 onShow / onHide 时登记页面是否在前台
function visible(page, on) { page._addTipOn = !!on; if (!on) { clearTimeout(page._addTipW); page._addTipW = null; } }
function hide(page) { clearTimeout(page._addTipT); if (page.data && page.data.addTip) page.setData({ addTip: null }); }
function close(page) { hide(page); const s = load(); s.off = 1; save(s); }
module.exports = { launch, scene, show, visible, hide, close, due, place, KEY };
