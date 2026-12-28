// 个人排片：本地存储 + 云端按微信用户同步
const KEY = 'sk-plan-v1';
const touch = () => { try { require('./watched.js').touch('picks'); } catch (e) { } };
let cache = null;
const listeners = [];

function get() {
  if (!cache) { try { cache = new Set(wx.getStorageSync(KEY) || []); } catch (e) { cache = new Set(); } }
  return cache;
}
const quota = () => { try { const q = require('./cloudquota.js'); return q && typeof q.inBackoff === 'function' ? q : null; } catch (e) { return null; } };
function save(push = true) {
  try { wx.setStorageSync(KEY, [...cache]); } catch (e) {}
  // 排片档案馆：本机重新加进排片的场次从档案的「已移出」里去掉，同步时才不会被过滤掉（utils/archstore.js）
  try { require('./archstore.js').release([...cache]); } catch (e) { }
  listeners.forEach(fn => fn(cache));
  const Q = push && wx.cloud ? quota() : null;
  if (push && wx.cloud && !(Q && Q.inBackoff())) wx.cloud.callFunction({ name: 'plan', data: { action: 'set', keys: [...cache] } }).catch(e => { if (Q) Q.noteQuotaError(e); });
}
const unremind = k => { try { require('./remind.js').cancel({ kind: 'show', key: k }); } catch (e) { } };
const unremindMany = keys => {
  if (!keys || !keys.length) return;
  try {
    const R = require('./remind.js');
    if (typeof R.cancelShows === 'function') R.cancelShows(keys);
    else keys.forEach(k => R.cancel({ kind: 'show', key: k }));
  } catch (e) { }
};
function toggle(k) { const s = get(); if (s.has(k)) { s.delete(k); unremind(k); } else s.add(k); touch(); save();
  try { const d = getApp().globalData.data, sh = d && d.shows.find(x => [x.d, x.t, x.v, x.h].join('-') === k); require('./stats.js').stat(s.has(k) ? 'plan_add' : 'plan_remove', sh && sh.id); } catch (e) { }
  return s.has(k); }
function add(k) { const s = get(); if (!k || s.has(k)) return false; s.add(k); touch(); save(); return true; }
function addMany(keys) { const s = get(); keys.forEach(k => s.add(k)); touch(); save(); }
function remove(k) { get().delete(k); unremind(k); touch(); save(); }
// 一次移出多场，撤销时用 addMany 加回
function removeMany(keys) { const s = get(), removed = (keys || []).filter(k => s.has(k)); if (!removed.length) return 0; removed.forEach(k => s.delete(k)); unremindMany(removed); touch(); save(); return removed.length; }
function clear() { const s = get(), removed = [...s]; s.clear(); unremindMany(removed); touch(); save(); }
// 场次改期后整体换新场次，并更新修改时间随同步更新
function migrate(keys) { const prev = get(), next = new Set(keys || []), removed = [...prev].filter(k => !next.has(k)); cache = next; unremindMany(removed); touch(); save(); }
function replace(keys) { const prev = get(), next = new Set(keys || []), removed = [...prev].filter(k => !next.has(k)); cache = next; unremindMany(removed); save(true); }
function onChange(fn) { listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; }

// 旧版 openid 排片备份：只在本机无排片、未连同步码时找回（取并集会把已移出场次加回来，2026-11-22）
function syncFromCloud() {
  // 调用前判断：有同步码/本机有排片时不付云调用；需要时与 watched 共用 planGet
  let code = ''; try { code = (wx.getStorageSync('sk-sync') || {}).code || ''; } catch (e) { }
  if (code || get().size) return Promise.resolve(false);
  return require('./cloudquota.js').planGet().then(result => {
    if (!result) return false;
    const remote = result.keys || [];
    // 应用前再确认一次（请求在路上时可能刚连同步码/加排片）
    let code2 = ''; try { code2 = (wx.getStorageSync('sk-sync') || {}).code || ''; } catch (e) { }
    if (code2 || get().size || !remote.length) return false;
    let keep = remote;
    try { const Arch = require('./archstore.js'); keep = Arch.A.filterPicks(remote, Arch.all()); } catch (e) { }
    if (!keep.length) return false;
    cache = new Set(keep); save(false);
    return true;
  }).catch(() => false);
}

module.exports = { get, toggle, add, addMany, remove, removeMany, clear, replace, migrate, onChange, syncFromCloud };
