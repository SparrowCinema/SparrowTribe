# lottie-web 5.13.0（SVG 精简版）

`lottie_light.min.js` 是开源 [lottie-web](https://github.com/airbnb/lottie-web) 5.13.0 的 `build/player/lottie_light.min.js`，未修改（MIT，版权见同目录 LICENSE）。

网站的 Lottie 小动画（`js/fx.js`）第一次要播时才加载它；动画文件在 `data/lottie/`。小程序用的是 lottie-miniprogram（另一个文件，见 `miniprogram/packages/collect/utils/lottie.js`）。升级时替换文件，并把 `js/fx.js` 里 `FX_LIB` 的 `?v=` 改掉。
