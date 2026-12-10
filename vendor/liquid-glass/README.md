# Liquid Glass UI（默认开启，?lg=0 关闭）

`lg.js` 是开源 [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass)（MIT，版权见同目录 LICENSE）的组件连同 React 19、UI SDK 和组件用到的 Tailwind 样式打成的单文件。库的源码未修改；`src/` 是接到网站上的胶水代码。

默认在页面显示后空闲加载；网址带 `?lg=0`、开启省流量、减少动态效果、降低透明度或不支持 WebGL2 时不启用。原理：库把玻璃后面的页面 DOM 重新画进画布（`dom-snapshot.ts`），再用 WebGL2 折射。

嫁接位置（`src/lg.tsx` 底栏与路由重绘刷新，`src/features.tsx` 其余）：
- **底栏与全站分段控件**：底栏胶囊与滑动透镜（暗色模式独立深色选中胶囊、切路由自动重绘快照）、全站 11 组分段切换（时间轴/清单、标准/总览、中/EN、外观、护照签章/成长、片单、档位、口味对比、地图模式与排序等）。
- **按钮组（`GlassButtonGroup`）**：影片页海报上的「分享影片 / 分享海报」共享透镜按钮组、影院地图页「＋ / － / ⌖」水平缩放工具条。
- **轻提示与弹层（`GlassToaster` / `GlassDialog`）**：全站操作提示 `#toast` 接管为可堆叠液态玻璃轻提示（置于底栏上方）、首次保存提醒 `#safe-nudge` 接管为 `GlassDialog`，筛选器与观影日记弹层统一玻璃质感。
- **选择器与浮层（`GlassSelect` / `GlassPopover`）**：现场签到场次选择、票根墙导出下拉框改用 `GlassSelect`，结算专题多选改用 `GlassPopover`。
- **搜索与输入（`GlassSearch` / `GlassInput`）**：片目搜索改用多图层 `GlassSearch`（全部影片 / 想看 / 已看，实时联动筛选并可直达影片页）；云端同步码与归档档名/备注改用带清除水滴的 `GlassInput`。
- **交互与动效（`GlassSlideToConfirm` / `GlassActionButton` / `GlassBadge` / `GlassDateReel` / `GlassAccordion` / `sweepPage`）**：现场签到与批量删除拖动确认、长图/海报墙导出进度按钮、「新」「新场次」流光标签、观影日记日期卷轴、使用指南章节手风琴卡片，以及浅色/暗色切换与签到成功时的 `sweepPage` 液态波浪转场。

被替换的原控件只是隐藏，所有嫁接件最终都转发到原控件或原输入框，网站业务逻辑（保存、撤销、同步、导出、多语言）完全不变。

透镜画布（z-index 30）滑动时会盖住底栏图标并画静态副本，所以按下时立刻播放图标切换动效（`tab-anim` / `tab-nudge`），并在动效播放和透镜滑动期间把这一格提到透镜上面（`.lg-top`，z-index 31），停稳后透镜回到上面。`lg.js` 里这段是直接按 `src/lg.tsx` 改的压缩代码，没有整包重打。

重新打包：库源码 + `npm i react@19 react-dom@19 @ui-sdk/core@0.1.0-beta.13 @ui-sdk/react@0.1.0-beta.13 tailwindcss@4 @tailwindcss/cli@4 esbuild`；`npx @tailwindcss/cli -i src/tailwind.in.css -o out.css`，`python3 src/wrap.py`（把工具类包进 `@scope (.lg-tw)`，不碰网站其他元素），esbuild 压缩后以文本导入；`esbuild src/lg.tsx --bundle --minify --format=iife --jsx=automatic --loader:.css=text`。
