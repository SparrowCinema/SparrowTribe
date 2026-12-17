// 麻雀观影护照 · 共用设计变量（网站与小程序同一份）
// 改这里，然后运行 `node tools/build-tokens.js`：它会改写 app.css 开头的 :root、小程序 app.wxss 的颜色与字号变量、
// miniprogram/utils/tokens.js（cfg.js 的暗色变量与原生栏颜色）和 miniprogram/theme.json。
// `node tools/check-tokens.js` 检查这些地方是否一致、文字对比度是否达标（WCAG AA 4.5:1）。
//
// 配色按 realtimecolors 的五个角色组织：文字 text、背景 background、主色 primary、次色 secondary、强调色 accent，
// 再加几项辅助色（线条、标签底、警示）。主色仍是海报的酒红，次色海青，强调色护照金。
(function (root) {
  const COLORS = {
    light: {
      // 文字与背景
      fg: '#2b2117',        // text：正文
      muted: '#6b5c48',     // 次要文字（原 #7a6a55 在米色底上 4.2:1，略低于 AA，加深一点）
      bg: '#efe6d4',        // background：页面底
      surface: '#f8f2e6',   // 卡片、顶栏
      line: '#d8cbb1', 'line-soft': '#e6dcc7', chip: '#e5d8bf',
      // 主色 / 次色 / 强调色
      accent: '#8e2a22',        // primary：链接、选中、主按钮文字色
      'accent-fill': '#8e2a22', // 主按钮底色（暗色下比 accent 深，白字才清楚）
      'on-accent': '#fffaf0',   // 主按钮上的字
      oxblood: '#8e2a22',       // 品牌标题酒红
      teal: '#2f6f6c',          // secondary：语言、口味、趣味图谱
      gold: '#b8892f',          // accent：护照金、印章金（装饰色，不用作小字）
      ochre: '#b26a1f', olive: '#5d6b2e',
      'on-block': '#fffaf0',    // 色块上的字（甘特图色块、海报角标）
      'bad-bg': '#f3dcd6', 'bad-fg': '#b8322a' // 冲突、错误（原 #c4372d 在页面底上 4.3:1）
    },
    dark: {
      fg: '#f1e6d3', muted: '#a8977f',
      bg: '#17130f', surface: '#211b15',
      line: '#3b3128', 'line-soft': '#2c241d', chip: '#2e261e',
      accent: '#e0705e',        // 网站原值；小程序原来是 #d9634f，统一成对比度更高的这个
      'accent-fill': '#a83a2a', // 原来主按钮直接用 accent 作底，白字只有 2.9:1
      'on-accent': '#fff8ec',
      oxblood: '#a8382e',
      teal: '#4aa39d',          // 小程序原值；网站原来 #33807b 在深底上只有 4.0:1
      gold: '#d8b46a',
      ochre: '#d9953a', olive: '#6b7a35',
      'on-block': '#fff8ec',
      'bad-bg': '#3b1f1b', 'bad-fg': '#ff8f80'
    }
  };

  // 字号层级（typescale）：下面三档是 2026-11-25 用户选定的紧凑尺寸，不动；
  // 往上按 1.2 的比例延伸，给影片页片名这类大标题用，替换原来零散的 22.7 / 28.4 / 31.2px。
  // 网站单位 px；小程序单位 --fr（与现有紧凑尺寸一致：13px 正文 ≈ 19.3 --fr，比例 1.485）。
  const TYPE = {
    xs: 11,   // 小字：辅助说明、标签
    s: 12,    // 场次：影院、时间、筛选值
    m: 13,    // 正文：正文、按钮、列表片名
    l: 16,    // 标题：区块标题
    xl: 20,   // 页面标题
    '2xl': 24, // 片名：影片页片名（手机）
    '3xl': 29  // 片名大：影片页片名（宽屏 / 有海报头图）
  };
  const MP_K = 1.485;
  // 行高：中文正文比西文放大一些
  const LH = { title: 1.3, body: 1.6, read: 1.85 };

  const api = { COLORS, TYPE, MP_K, LH };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SP_TOKENS = api;
})(typeof self !== 'undefined' ? self : this);
