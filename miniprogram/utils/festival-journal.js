// 影展总结的本机存储（2026-12-13）：每届一个键 sparrow-festival-v1:<届次id>，值是总结（选片、排名、城市、寄语等，不含照片）
// 加上修改时间 t；删除留 {del:1,t}，随个人档案同步（shared/psync.js 的 fj，逐届取较新者）。
// 放在主包，供同步（utils/sync.js）和影展分包（packages/festival/model.js）共用。
const PRE = 'sparrow-festival-v1:';
const listeners = [];
const pad = n => String(n).padStart(2, '0');
const today = () => { const n = new Date(); return n.getFullYear() + '-' + pad(n.getMonth() + 1) + '-' + pad(n.getDate()); };
const get = id => { try { return wx.getStorageSync(PRE + id) || null; } catch (e) { return null; } };
const notify = () => listeners.forEach(fn => { try { fn(); } catch (e) { } });
function read(id) { const v = get(id); return v && typeof v === 'object' && !v.del ? v : null; }
function write(id, value) { wx.setStorageSync(PRE + id, Object.assign({}, value, { savedAt: today(), t: Date.now() })); notify(); }
function remove(id) { if (!get(id)) return; wx.setStorageSync(PRE + id, { del: 1, t: Date.now() }); notify(); }
function all() {
  const out = {}; let keys = [];
  try { keys = wx.getStorageInfoSync().keys || []; } catch (e) { }
  keys.filter(k => k.indexOf(PRE) === 0).forEach(k => {
    const id = k.slice(PRE.length), v = get(id); if (!v || typeof v !== 'object') return;
    if (v.del) { out[id] = { del: 1, t: +v.t || 0 }; return; }
    const j = Object.assign({}, v); delete j.t; out[id] = { j, t: +v.t || 0 };
  });
  return out;
}
// 同步合并后写回（不触发同步回调）；合并结果包含两边全部届次，所以只写不删
function replaceAll(m) {
  Object.keys(m || {}).forEach(id => {
    const r = m[id], cur = get(id); if (!r) return;
    const curT = cur && typeof cur === 'object' ? +cur.t || 0 : -1;
    if (r.t < curT || (r.t === curT && cur)) return;
    try { wx.setStorageSync(PRE + id, r.del ? { del: 1, t: r.t } : Object.assign({}, r.j, { t: r.t })); } catch (e) { }
  });
}
function onChange(fn) { listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; }
module.exports = { PRE, read, write, remove, all, replaceAll, onChange };
