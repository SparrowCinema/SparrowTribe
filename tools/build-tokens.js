// 从 shared/tokens.js 生成网站与小程序的颜色、字号、行高变量。
// 用法：node tools/build-tokens.js        （写入）
//       node tools/build-tokens.js --check（只比对，不一致时退出码 1；check-tokens.js 会调用）
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const T = require('../shared/tokens.js');
const check = process.argv.includes('--check');

const vars = (o, sep, sp) => Object.entries(o).map(([k, v]) => `--${k}:${sp}${v}`).join(sep);
const typeWeb = () => Object.entries(T.TYPE).map(([k, v]) => `--t-${k}:${v}px`).join('; ');
const lh = sp => Object.entries(T.LH).map(([k, v]) => `--lh-${k}:${sp}${v}`);
const r2 = n => Math.round(n * 100) / 100;

function web() {
  return [
    ':root{',
    '  ' + vars(T.COLORS.light, '; ', '') + ';',
    '  ' + typeWeb() + ';',
    '  ' + lh('').join('; ') + ';',
    '}',
    '@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){' + vars(T.COLORS.dark, ';', '') + '}}',
    ':root[data-theme="dark"]{' + vars(T.COLORS.dark, ';', '') + '}'
  ].join('\n');
}
function wxss() {
  const t = Object.entries(T.TYPE).map(([k, v]) => `--t-${k}: calc(${r2(v * T.MP_K)} * var(--fr))`).join('; ');
  return [
    'page {',
    '  ' + vars(T.COLORS.light, '; ', ' ') + ';',
    '  ' + t + ';',
    '  ' + lh(' ').join('; ') + ';',
    '}'
  ].join('\n');
}
function mpModule() {
  const L = T.COLORS.light, D = T.COLORS.dark;
  const pal = {
    light: { front: '#000000', nav: L.surface, page: L.bg, tab: L.muted, sel: L.accent, border: 'white', bgt: 'dark', ic: '' },
    dark: { front: '#ffffff', nav: D.surface, page: D.bg, tab: D.muted, sel: D.accent, border: 'black', bgt: 'light', ic: '-d' }
  };
  return '// 由 tools/build-tokens.js 从 shared/tokens.js 生成，不要手改。\n' +
    '// DARK：暗色外观下覆盖 app.wxss 颜色变量的字符串（cfg.js 再补玻璃等小程序独有的值）；PAL：原生导航栏与页面底色。\n' +
    'module.exports = ' + JSON.stringify({ DARK: vars(D, ';', '') + ';', PAL: pal }, null, 2) + ';\n';
}
function theme() {
  const L = T.COLORS.light, D = T.COLORS.dark;
  return JSON.stringify({
    light: { navBg: L.surface, navText: 'black', pageBg: L.bg, bgText: 'dark', tabColor: L.muted, tabSel: L.accent, tabBg: L.surface, tabBorder: 'white' },
    dark: { navBg: D.surface, navText: 'white', pageBg: D.bg, bgText: 'light', tabColor: D.muted, tabSel: D.accent, tabBg: D.surface, tabBorder: 'black' }
  }, null, 2) + '\n';
}

function between(file, body) {
  const p = path.join(ROOT, file), s = fs.readFileSync(p, 'utf8');
  const a = s.indexOf('/* tokens:start'), b = s.indexOf('/* tokens:end */');
  if (a < 0 || b < 0) throw new Error(file + ': tokens markers missing');
  const head = s.slice(0, s.indexOf('*/', a) + 2);
  return [p, s, head + '\n' + body + '\n' + s.slice(b)];
}
const outs = [
  between('app.css', web()),
  between('miniprogram/app.wxss', wxss()),
  [path.join(ROOT, 'miniprogram/utils/tokens.js'), null, mpModule()],
  [path.join(ROOT, 'miniprogram/theme.json'), null, theme()]
];
let stale = 0;
for (const [p, cur, next] of outs) {
  const now = cur != null ? cur : (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '');
  if (now === next) continue;
  stale++;
  if (check) console.log('out of date:', path.relative(ROOT, p));
  else { fs.writeFileSync(p, next); console.log('wrote', path.relative(ROOT, p)); }
}
if (check) { console.log(stale ? 'FAIL: run node tools/build-tokens.js' : 'tokens in sync'); process.exit(stale ? 1 : 0); }
