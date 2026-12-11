// 检查共用设计变量：网站 / 小程序生成段与 shared/tokens.js 一致，正文文字对比度达到 WCAG AA（4.5:1），
// 主按钮上的字也达标；Lottie 着色与底栏图标用的颜色与变量一致。用法：node tools/check-tokens.js
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), T = require('../shared/tokens.js');
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const cr = (a, b) => { const p = lum(a), q = lum(b); return (Math.max(p, q) + .05) / (Math.min(p, q) + .05); };
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
try { execFileSync('node', [path.join(__dirname, 'build-tokens.js'), '--check'], { stdio: 'pipe' }); } catch (e) { ok(false, 'generated token blocks are stale: run node tools/build-tokens.js'); }
for (const [mode, C] of Object.entries(T.COLORS)) {
  for (const fg of ['fg', 'muted', 'accent', 'teal', 'bad-fg']) for (const bg of ['bg', 'surface'])
    ok(cr(C[fg], C[bg]) >= 4.5, `${mode}: ${fg} on ${bg} ${cr(C[fg], C[bg]).toFixed(2)} < 4.5`);
  ok(cr(C['on-accent'], C['accent-fill']) >= 4.5, `${mode}: on-accent on accent-fill < 4.5`);
  ok(cr(C['muted'], C['chip']) >= 4.5, `${mode}: muted on chip < 4.5`);
}
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const L = T.COLORS.light, D = T.COLORS.dark;
for (const f of ['shared/lottie-fx.js', 'miniprogram/utils/fx.js']) {
  const s = read(f);
  ok(s.includes(`ink: '${L.accent}', gold: '${L.gold}', muted: '${L.muted}'`) && s.includes(`ink: '${D.accent}', gold: '${D.gold}', muted: '${D.muted}'`), f + ': Lottie colours match tokens');
}
ok(read('miniprogram/custom-tab-bar/icons.js').includes(`light: ['${L.muted}', '${L.accent}'], dark: ['${D.muted}', '${D.accent}']`), 'tab bar icon colours match tokens');
// 主按钮：不再用 accent 作底配白字（暗色下 2.9:1）
for (const f of ['app.css']) ok(!/background:var\(--accent\)[^}]*(?<![-\w])color:(var\(--on-block\)|#fff\b|#fffaf0)/.test(read(f)), f + ': light text on --accent background (use --accent-fill)');
console.log(bad ? `FAILED (${bad})` : 'PASS: tokens in sync, text contrast AA in light and dark, Lottie and tab bar colours match');
if (bad) process.exit(1);
