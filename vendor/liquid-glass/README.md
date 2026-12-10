# Liquid Glass UI（网站默认开启）

`lg.js` 是开源 [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass)（MIT，版权见同目录 LICENSE）的组件连同 React 19、UI SDK 和组件用到的 Tailwind 样式打成的单文件（约 580KB，gzip 约 190KB）。库的源码未修改；`src/` 是接到网站上的胶水代码。

默认开启：页面 load 后空闲时（requestIdleCallback，最多等 3 秒）才加载，不阻挡首屏；网址加 `?lg=0` 关闭；省流量、减少动态效果、降低透明度时不加载（`?lg=1` 可强制加载）；不支持 WebGL2 时库自己不启用。原理：库把玻璃后面的页面 DOM 重新画进画布（`dom-snapshot.ts`），再用 WebGL2 折射。

嫁接位置（`src/lg.tsx` 底栏，`src/features.tsx` 其余）：底栏胶囊与透镜；影片页「分享影片 / 分享海报」；「时间轴 / 清单」、中 / EN、外观三处分段切换的透镜（网站重绘时记住上一项，从旧位置滑过去）；现场签到与整理排片「直接删除这个范围的全部」改成拖动确认；「生成结算长图」与海报墙导出改成带进度的按钮；「新」「新场次」流光标签；观影日记弹层的日期卷轴（今天 / 昨天 / 上周末）。被替换的原按钮只是隐藏，嫁接件最后都是点原按钮或写原输入框，网站逻辑不变。

透镜画布（z-index 30）滑动时会盖住底栏图标并画静态副本，所以图标切换动效（`tab-anim` / `tab-nudge`）等透镜落定后再播放。

重新打包：库源码 + `npm i react@19 react-dom@19 @ui-sdk/core@0.1.0-beta.13 @ui-sdk/react@0.1.0-beta.13 tailwindcss@4 @tailwindcss/cli@4 esbuild`；`npx @tailwindcss/cli -i src/tailwind.in.css -o out.css`，`python3 src/wrap.py`（把工具类包进 `@scope (.lg-tw)`，不碰网站其他元素），esbuild 压缩后以文本导入；`esbuild src/lg.tsx --bundle --minify --format=iife --jsx=automatic --loader:.css=text`。
