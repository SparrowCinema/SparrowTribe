// 由 tools/build-tokens.js 从 shared/tokens.js 生成，不要手改。
// DARK：暗色外观下覆盖 app.wxss 颜色变量的字符串（cfg.js 再补玻璃等小程序独有的值）；PAL：原生导航栏与页面底色。
module.exports = {
  "DARK": "--fg:#f1e6d3;--muted:#a8977f;--bg:#17130f;--surface:#211b15;--line:#3b3128;--line-soft:#2c241d;--chip:#2e261e;--accent:#e0705e;--accent-fill:#a83a2a;--on-accent:#fff8ec;--oxblood:#a8382e;--teal:#4aa39d;--gold:#d8b46a;--ochre:#d9953a;--olive:#6b7a35;--on-block:#fff8ec;--bad-bg:#3b1f1b;--bad-fg:#ff8f80;",
  "PAL": {
    "light": {
      "front": "#000000",
      "nav": "#f8f2e6",
      "page": "#efe6d4",
      "tab": "#6b5c48",
      "sel": "#8e2a22",
      "border": "white",
      "bgt": "dark",
      "ic": ""
    },
    "dark": {
      "front": "#ffffff",
      "nav": "#211b15",
      "page": "#17130f",
      "tab": "#a8977f",
      "sel": "#e0705e",
      "border": "black",
      "bgt": "light",
      "ic": "-d"
    }
  }
};
