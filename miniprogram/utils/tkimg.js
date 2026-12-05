// 购票码本地化（2026-12-05）
// 购票码改走网站在线图后（不再打进安装包），image 的 show-menu-by-longpress 在真机上常常认不出图里的小程序码：
// 长按识别要先把图片下载到本机，而小程序后台没有配置 sparrowcinema.org 为 downloadFile 合法域名。
// 这里经 getData 云函数（{tk:'tickets/xxx.png'}）取回图片，写进本机用户目录，image 改用本地文件，长按识别恢复。
// 本地文件保留 3 天，过期后照常显示旧文件并在后台重新取；取不到时仍用网站在线图（点击放大后同样可以长按识别）。
const SITE = 'https://sparrowcinema.org/';
const OLD = /^https:\/\/sparrowcinema\.github\.io\/SparrowTribe\//i;
const RE = /^https:\/\/sparrowcinema\.org\/(tickets\/[\w.-]+\.(?:png|jpe?g))(?:[?#].*)?$/i;
const TTL = 3 * 864e5;
const pending = {};

const pathOf = url => { const m = String(url || '').replace(OLD, SITE).match(RE); return m ? m[1] : ''; };
const fileOf = p => wx.env.USER_DATA_PATH + '/tk-' + p.slice(8);
const fsm = () => wx.getFileSystemManager();
function stat(f) {
  try { const s = fsm().statSync(f); const m = s && s.lastModifiedTime; return { age: Date.now() - (m > 1e11 ? m : m * 1000) }; } catch (e) { return null; }
}

function fetchTo(p, f) {
  if (pending[p]) return pending[p];
  pending[p] = wx.cloud.callFunction({ name: 'getData', data: { tk: p } }).then(res => {
    const r = res && res.result;
    if (!r || !r.ok || !r.b64) throw new Error((r && r.err) || 'no image');
    return new Promise((resolve, reject) => fsm().writeFile({ filePath: f, data: r.b64, encoding: 'base64', success: () => resolve(f), fail: reject }));
  }).finally(() => { delete pending[p]; });
  return pending[p];
}

// 返回 Promise<本地路径 | ''>
function local(url) {
  const p = pathOf(url);
  if (!p || typeof wx === 'undefined' || !wx.cloud || !wx.env) return Promise.resolve('');
  const f = fileOf(p), s = stat(f);
  if (s && s.age < TTL) return Promise.resolve(f);
  const job = fetchTo(p, f).catch(() => (stat(f) ? f : ''));
  return s ? (job.catch(() => {}), Promise.resolve(f)) : job;
}

module.exports = { local, pathOf };
