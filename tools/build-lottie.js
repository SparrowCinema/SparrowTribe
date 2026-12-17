// Lottie 小动画（2026-12-11）下发给小程序：tools/build-scale.js 部署时调用 withLottie，把 data/lottie/*.json 放进 v3 目录元数据里的云端配置（config.lottie）。
// 小程序经云函数 getData 的 v3 接口拿到配置（utils/cfg.js），就会用这里的动画（utils/fx.js），换动画不用重新上传小程序。
// 只放进 v3 数据，不改网站上的 data/config.json：旧版小程序走的老接口首屏已接近云函数 1MB 返回上限，不能再加。
// 单独运行 node tools/build-lottie.js 只检查动画文件。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const Fx = require(path.join(ROOT, 'shared/lottie-fx.js'));
const MAX = 120 * 1024; // 云端配置每次启动都会下发并存在本机，动画加起来控制在 120KB 以内
function pack() {
  const lottie = {}, bad = [];
  let bytes = 0;
  for (const n of Fx.NAMES) {
    const f = 'data/lottie/' + n + '.json';
    let d = null;
    try { d = JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')); } catch (e) { bad.push(f + ' 读不出来：' + e.message); continue; }
    if (!Fx.valid(d)) { bad.push(f + ' 不是完整的 Lottie 动画'); continue; }
    if ((d.assets || []).some(a => a.p || a.u)) { bad.push(f + ' 带了图片素材，小程序画布播不了，请换成纯矢量动画'); continue; }
    bytes += Buffer.byteLength(JSON.stringify(d));
    lottie[n] = d;
  }
  if (bytes > MAX) bad.push('动画合计 ' + Math.round(bytes / 1024) + 'KB，超过 120KB，请精简');
  return { lottie, bytes, bad };
}
// 返回带 lottie 的配置副本；动画有问题时原样返回（小程序用分包内置版本），不让部署失败
function withLottie(config) {
  if (!config || typeof config !== 'object') return config;
  const p = pack();
  if (p.bad.length) { console.warn('lottie 未下发：' + p.bad.join('；')); return config; }
  return Object.assign({}, config, { lottie: p.lottie });
}
module.exports = { pack, withLottie };
if (require.main === module) {
  const p = pack();
  if (p.bad.length) { console.error(p.bad.join('\n')); process.exit(1); }
  console.log('lottie ok', Object.keys(p.lottie).join(' '), Math.round(p.bytes / 1024) + 'KB');
}
