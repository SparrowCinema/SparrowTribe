// 底栏四个图标，按网站 index.html 底栏 SVG 拆成几层（2026-12-09）：每层是一张 24 × 24 的 SVG 图片，叠在一起和网站的图标一模一样，
// 动效在 index.wxss 里按层做（tl-<层名>），关键帧与网站 app.css「底栏四格图标切换动效」一致。
// 网站的描线效果在这里换成单独一层：胶片缠绕＝r=6.5 圆上长 14 的一段弧（随层转动），出片丝带、片目高光＝整条线（用裁切露出）。
// 改网站底栏图标时同步改这里（tools/check-tabbar-mp.js 会比对路径）。
const { svgUri } = require('../utils/svguri.js');
const LAYERS = {
  schedule: [
    ['base', '<path d="M3 10h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M7 15h5M7 18h8"/>'],
    ['clap', '<path d="M3 10 2.4 6.6a1 1 0 0 1 .8-1.2l15.9-3a1 1 0 0 1 1.2.8l.7 3.6z"/><path d="m7.4 8.6-1.5-4.9M12.4 7.7l-1.5-4.9M17.4 6.8l-1.5-4.9"/>'],
    ['sparks', '<path d="M21 4.2l1.6-1.6M22.2 7.2h1.6"/>']
  ],
  programmes: [
    ['reel', '<circle cx="12" cy="12" r="9.2"/><circle cx="12.00" cy="7.40" r="1.7"/><circle cx="16.37" cy="10.58" r="1.7"/><circle cx="14.70" cy="15.72" r="1.7"/><circle cx="9.30" cy="15.72" r="1.7"/><circle cx="7.63" cy="10.58" r="1.7"/><circle cx="12" cy="12" r=".9"/>',
      [['coil', '<path d="M18.5 12A6.5 6.5 0 0 1 8.42 17.43" stroke-width="1.3"/>']]],
    ['ribbon', '<path d="M17.8 19.2c1.8 1.5 3.8 1.8 5.4 1.1" stroke-width="1.7"/>']
  ],
  films: [
    ['base', '<rect x="2.6" y="5.4" width="18.8" height="13.2" rx="2"/>'],
    ['frames', '<rect x="5.2" y="9.8" width="13.6" height="4.4" rx=".8"/><path d="M5.4 7.9h1.2M9.4 7.9h1.2M13.4 7.9h1.2M17.4 7.9h1.2M5.4 16.1h1.2M9.4 16.1h1.2M13.4 16.1h1.2M17.4 16.1h1.2" stroke-width="1.6"/>'],
    ['glint', '<path d="M8.6 13.8l2.2-3.6M12.4 13.8l2.2-3.6" stroke-width="1.4"/>']
  ],
  my: [
    ['base', '<path d="M7 2.6h10a2 2 0 0 1 2 2v14.8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4.6a2 2 0 0 1 2-2z"/><path d="M8.5 17h7"/>'],
    ['leaf', '<path d="M5 4.6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v14.8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M8.5 8.5h7M8.5 12h5" stroke-width="1.4"/>'],
    ['stamp', '<circle cx="12" cy="9.6" r="3.4"/><path d="M12 7.6v4M10 9.6h4"/>'],
    ['psparks', '<path d="M20.2 3.8l1.6-1.4M21 6.8h1.6"/>']
  ]
};
// 与原 PNG 图标、cfg.js 的 PAL 同色：未选中 tab、选中 sel；暗色各一套
const COLORS = { light: ['#7a6a55', '#8e2a22'], dark: ['#a8977f', '#d9634f'] };
const svg = (body, color) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="' + color + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>';
const cache = {};
// 返回 [{c: 层名, u: 图片地址, k: [子层]}]，同一组颜色只生成一次
function layers(name, dk, on) {
  const key = name + (dk ? 'd' : 'l') + (on ? 1 : 0);
  if (cache[key]) return cache[key];
  const color = COLORS[dk ? 'dark' : 'light'][on ? 1 : 0];
  const build = list => list.map(([c, body, kids]) => ({ c, u: svgUri(svg(body, color)), k: kids ? build(kids) : [] }));
  return (cache[key] = build(LAYERS[name]));
}
module.exports = { LAYERS, COLORS, layers };
