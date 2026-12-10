# Liquid Glass UI 试验（不上线）

`tabbar.js` 是开源 [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass)（MIT，版权见同目录 LICENSE）的 `GlassLayer`（底栏胶囊，clear 玻璃）与 `GlassLens`（滑动透镜）连同 React 19 用 esbuild 打成的单文件（约 330KB，gzip 约 110KB）。源码未修改，只加了一段把它接到现有 `.tabbar .in` 的胶水代码。

只有网址带 `?lg=1` 才加载；平时页面不受影响。原理：库把玻璃后面的页面 DOM 重新画进画布（`dom-snapshot.ts`），再用 WebGL2 折射。

`tabbar.src.tsx` 是胶水代码源文件（esbuild 打包：`--bundle --minify --format=iife --jsx=automatic`，需 react@19、react-dom@19 和库源码）。透镜画布（z-index 30）滑动时会盖住图标并画静态副本，所以图标原有的切换动效（`tab-anim` / `tab-nudge`）会等透镜落定（`data-glass-moving` 消失）后再播放。
