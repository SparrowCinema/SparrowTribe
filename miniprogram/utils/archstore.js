// 排片档案馆（2026-12-02，与网站 js/archive.js 一致）：档案存在本机 sk-plan-archive-v1，随个人档案同步（shared/psync.js 的 arch）。
// 规则在 utils/plan-archive.js（由 tools/build-fallback.js 从 shared/plan-archive.js 复制）。整理提醒的「稍后」记在 sk-plan-tidy-dismiss-v1（不同步）。
const A = require('./plan-archive.js');
const KEY = 'sk-plan-archive-v1', KD = 'sk-plan-tidy-dismiss-v1';
let cache = null, rev = 0;
const listeners = [];
function all() { if (!cache) { try { cache = A.clean(wx.getStorageSync(KEY) || {}); } catch (e) { cache = {}; } } return cache; }
function put(next) {
  const c = A.clean(next);
  if (cache && JSON.stringify(c) === JSON.stringify(cache)) return true;
  try { wx.setStorageSync(KEY, c); } catch (e) { return false; }
  cache = c; rev++; listeners.forEach(fn => fn()); return true;
}
const copy = () => JSON.parse(JSON.stringify(all()));
// 同步：合并而不是覆盖（旧版 psync 云函数不认识 arch，返回的档案里没有这一项）
function mergeIn(remote) { return put(A.merge(all(), remote || {})); }
// 在本机把档案里的场次重新加进排片：从档案的 out 里去掉，同步时就不会再被过滤掉（utils/plan.js 每次保存时调用）
function release(keys) { const out = A.out(all()), hit = (keys || []).filter(k => out[k]); if (!hit.length) return; const a = copy(); A.release(a, hit, Date.now()); put(a); }
function count() { return A.list(all()).length; }
function dismissed() { try { return wx.getStorageSync(KD) || {}; } catch (e) { return {}; } }
function dismiss(id) { try { wx.setStorageSync(KD, A.dismiss(dismissed(), id, Date.now())); } catch (e) { } }
function onChange(fn) { listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; }
module.exports = { A, all, put, copy, mergeIn, release, count, dismissed, dismiss, onChange, rev: () => rev };
