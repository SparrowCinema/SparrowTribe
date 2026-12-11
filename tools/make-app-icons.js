// 生成「添加到主屏幕」图标和网页小图标：icons/icon-512.png、icon-192.png、apple-touch-icon.png(180)、favicon-32.png、maskable-512.png
// 图标原稿是 brand/app-icon.svg（墨绿底、红封条透明自封袋、袋里一张带光圈星和红色入境章的票根，2026-12 定稿）。
// 用法：npm i --no-save @resvg/resvg-js && node tools/make-app-icons.js
// 原稿没有文字，不依赖字体。微信小程序头像在微信公众平台后台上传，不在代码里。
const fs = require('fs'), path = require('path');
const { Resvg } = require('@resvg/resvg-js');
const root = path.join(__dirname, '..');
const svg = fs.readFileSync(path.join(root, 'brand/app-icon.svg'), 'utf8');
// 安卓自适应图标（maskable）会被裁成圆形或圆角方，内容要在中心 80% 的圆里：把袋子从 1.22 倍缩到 1.02 倍，底色仍铺满
const maskable = svg.replace('scale(1.22)', 'scale(1.02)');
if (maskable === svg) throw new Error('brand/app-icon.svg 里找不到 scale(1.22)，maskable 图标无法缩放');
const out = (src, file, size) => {
  const png = new Resvg(src, { fitTo: { mode: 'width', value: size } }).render().asPng();
  fs.writeFileSync(path.join(root, 'icons', file), png);
  console.log(file, size);
};
out(svg, 'icon-512.png', 512);
out(svg, 'icon-192.png', 192);
out(svg, 'apple-touch-icon.png', 180); // iOS 自己加圆角，原稿底色铺满到边，不用再留边
out(svg, 'favicon-32.png', 32);
out(maskable, 'maskable-512.png', 512);
