// 定位城市优先（与网站 locateCity / nearestCity 一致）：wx.getFuzzyLocation 取模糊位置，只在本机换算成最近的已收录城市，
// 不上传坐标；结果存本机 sk-geo-city（1 天内有效，显示页面时每 10 分钟静默刷新），util.geoCity / localProg 读取它来排序专题与片目。
const CITIES = require('./cities.js');
const KEY = 'sk-geo-city', TRY = 'sk-geo-try', DAY = 864e5;
const centerOf = (c, data) => {
  if (CITIES[c] && Array.isArray(CITIES[c].geo)) return CITIES[c].geo;
  const g = (data.venues || []).filter(v => v.city === c && Array.isArray(v.geo)).map(v => v.geo);
  return g.length ? [g.reduce((a, x) => a + (+x[0]), 0) / g.length, g.reduce((a, x) => a + (+x[1]), 0) / g.length] : null;
};
function nearest(lat, lng, data) {
  const R = Math.PI / 180;
  const pick = names => {
    let best = '', bd = Infinity;
    names.forEach(c => {
      const g = centerOf(c, data); if (!g) return;
      const lim = (CITIES[c] && CITIES[c].r) || 80;
      const a = Math.sin((g[0] - lat) * R / 2) ** 2 + Math.cos(lat * R) * Math.cos(g[0] * R) * Math.sin((g[1] - lng) * R / 2) ** 2;
      const d = 12742 * Math.asin(Math.sqrt(a));
      if (d <= lim && d < bd) { bd = d; best = c; }
    });
    return best;
  };
  // 先在有影院/专题的城市里找；都不在范围内再用全球城市表，任何城市都能定位（没有场次时仍按默认顺序）
  const active = Array.from(new Set((data.venues || []).map(v => v.city).concat((data.programmes || []).map(p => p.city)).filter(Boolean)));
  return pick(active) || pick(Object.keys(CITIES));
}
// 自动更新（2026-12-05）：每次显示排片 / 片目 / 专题页（含小程序从后台回到前台）时，已授权就静默重新定位，
// 距上次成功超过 FRESH（10 分钟）才取一次；到了新城市自动切换，不用再点「定位」。从没问过时首次请求一次授权；
// 用户拒绝过（authSetting 为 false）不再弹窗，只有手动点「定位」才重试；定位失败后 1 天内不自动重试。
const FRESH = 10 * 6e4;
let busy = false;
// force=true 时忽略缓存（手动重试）；done(c) 在城市变化后回调，页面据此重新排序
function locate(data, done, force, finish) {
  try {
    const o = wx.getStorageSync(KEY), t = +wx.getStorageSync(TRY) || 0, now = Date.now();
    if (typeof wx.getFuzzyLocation !== 'function') { if (finish) finish(false); return; }
    if (!force && (busy || (o && o.t && now - o.t < FRESH) || now - t < DAY)) return; // 刚定位过、正在定位或刚失败过
    const run = () => {
      busy = true;
      wx.getFuzzyLocation({
        type: 'gcj02',
        success: r => {
          busy = false;
          const c = nearest(r.latitude, r.longitude, data), prev = o && o.c;
          wx.setStorageSync(KEY, { c, t: Date.now() });
          try { wx.removeStorageSync(TRY); } catch (e) { }
          if (c !== prev && !finish) {
            if (prev && c) { try { if (require('./util.js').homeCity(data) === c) wx.showToast({ title: require('./i18n.js').tr('已按定位城市优先显示') + ' · ' + require('./i18n.js').tr(c), icon: 'none' }); } catch (e) { } }
            if (done) done(c);
          }
          if (finish) finish(true);
        },
        fail: () => { busy = false; try { wx.setStorageSync(TRY, Date.now()); } catch (e) { } if (finish) finish(false); }
      });
    };
    if (force || typeof wx.getSetting !== 'function') return run();
    wx.getSetting({
      success: s => { const a = (s.authSetting || {})['scope.userFuzzyLocation']; if (a === false) return; run(); }, // 拒绝过：不自动弹窗
      fail: () => run()
    });
  } catch (e) { busy = false; }
}
module.exports = { locate, nearest };
