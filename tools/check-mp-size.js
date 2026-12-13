// 小程序主包体积检查（2026-12-13）：主包（miniprogram 下除 packages/ 分包以外的全部文件）上限 2048KB，
// 超过 WARN_KB 提示、超过 FAIL_KB 报错，给上传留出余量。超了先看 CONTRIBUTING.md「小程序包体积」一节。
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'miniprogram'), WARN_KB = 1900, FAIL_KB = 1950;
const files = [];
const walk = d => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n), st = fs.statSync(p);
  if (st.isDirectory()) { if (p !== path.join(root, 'packages')) walk(p); } else files.push([st.size, path.relative(root, p)]); } };
walk(root);
const kb = files.reduce((s, f) => s + f[0], 0) / 1024;
const top = files.sort((a, b) => b[0] - a[0]).slice(0, 8).map(f => '  ' + Math.round(f[0] / 1024) + 'KB ' + f[1]).join('\n');
if (kb > FAIL_KB) { console.error('小程序主包 ' + kb.toFixed(0) + 'KB，超过 ' + FAIL_KB + 'KB（上限 2048KB）。最大的文件：\n' + top); process.exit(1); }
console.log((kb > WARN_KB ? '提示：' : '') + '小程序主包 ' + kb.toFixed(0) + 'KB（建议 ≤' + WARN_KB + 'KB，上限 2048KB）');
