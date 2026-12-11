// 私密笔记里的图片（2026-12-12）：压缩后只存在这台手机的小程序本地文件里，
// 不进云端同步、不进备份导出、不上传任何服务器；换手机不会跟过去。
// 存储：sk-note-img-v1 = { 影片id: [本地文件路径, …] }，文件放在 USER_DATA_PATH/note-img/
const KEY = 'sk-note-img-v1';
const MAX = 6;
const DIR = '/note-img';

let cache = null;
const fsm = () => wx.getFileSystemManager();

function all() {
  if (!cache) {
    try {
      const v = wx.getStorageSync(KEY);
      cache = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch (e) { cache = {}; }
  }
  return cache;
}
function persist() { try { wx.setStorageSync(KEY, all()); } catch (e) { } }
function exists(p) { try { fsm().accessSync(p); return true; } catch (e) { return false; } }
function raw(id) { const a = all()[id]; return Array.isArray(a) ? a.filter(p => typeof p === 'string' && p) : []; }

// 只返回文件还在的图片（系统清理或手动清缓存后自动跳过）
function list(id) { return raw(id).filter(exists); }
function count(id) { return list(id).length; }

function dir() {
  const d = wx.env.USER_DATA_PATH + DIR;
  try { fsm().accessSync(d); } catch (e) { try { fsm().mkdirSync(d, true); } catch (e2) { } }
  return d;
}
const safe = id => String(id || 'film').replace(/[^\w-]/g, '_').slice(0, 60);

// 保存弹层里的最终图片列表：已保存的保持原样，本次新选的临时文件复制进本地目录，不再用的文件删掉
function commit(id, next) {
  const old = raw(id), keep = [];
  let failed = 0, d = '';
  (Array.isArray(next) ? next : []).slice(0, MAX).forEach((p, k) => {
    if (typeof p !== 'string' || !p) return;
    if (old.indexOf(p) >= 0) { if (exists(p)) keep.push(p); return; }
    if (!d) d = dir();
    const to = d + '/' + safe(id) + '-' + Date.now() + '-' + k + '.jpg';
    try { fsm().copyFileSync(p, to); keep.push(to); } catch (e) { failed++; }
  });
  old.forEach(p => { if (keep.indexOf(p) < 0) { try { fsm().unlinkSync(p); } catch (e) { } } });
  const map = all();
  if (keep.length) map[id] = keep; else delete map[id];
  persist();
  return { saved: keep.length, failed };
}
function clear(id) { return commit(id, []); }

module.exports = { MAX, all, list, count, commit, clear };
