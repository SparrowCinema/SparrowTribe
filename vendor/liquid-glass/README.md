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

底栏各格（`.tab`）始终在透镜画布（z-index 30）上面，透镜不再画它们的副本（`lg.js` 的 glass-lens paintOptions 里跳过带 `data-lg-noglass` 的元素，lg.tsx 给每格加上），所以按下即播图标动效、没有变形和重影；手指按下（pointerdown）时 `js/router.js` 的 `tabSwitch` 就点亮这一格、开始动效，下一帧再渲染新页面，松手的 click 不再算重复点击；每格还带 `data-glass-skip`，透镜边缘也不倒映图标文字（之前的重影）。底栏和分段控件的选中底色（`.lg-hl` / `.lg-seghl`）必须是不透明色：透镜落定那一下只取它的 RGB，半透明白会闪成纯白。库给 `[data-glass-host][data-glass-ready]` 清掉底色和边框，分段控件没有 GlassLayer，app.css 用 `.lg-seg[data-glass-ready]` 把胶囊外框加回来。`lg.js` 里这些是直接按源码改的压缩代码，没有整包重打。

重新打包：库源码 + `npm i react@19 react-dom@19 @ui-sdk/core@0.1.0-beta.13 @ui-sdk/react@0.1.0-beta.13 tailwindcss@4 @tailwindcss/cli@4 esbuild`；`npx @tailwindcss/cli -i src/tailwind.in.css -o out.css`，`python3 src/wrap.py`（把工具类包进 `@scope (.lg-tw)`，不碰网站其他元素），esbuild 压缩后以文本导入；`esbuild src/lg.tsx --bundle --minify --format=iife --jsx=automatic --loader:.css=text`。

第二批（2026-12-10，`src/features.tsx` 末尾）：影片页「加入排片」、趣味图谱「生成」、「生成 AI 观影评语」是酒红玻璃胶囊（GlassLayer tinted），「在排片中查看」「提醒我」是透明玻璃胶囊；「只看我的排片」的圆点换成玻璃勾选框（Checkbox 的 `useGlassCap`）；票根裁切换成玻璃滑块（RangeSlider，值写回原滑杆并触发 input）；AI 观影画像卡片垫一层 GlassCard 光学参数的玻璃。

重新打包时 glass-lens.tsx 有一处本站补丁：`paintOptions` 的 walk 开头跳过 `data-lg-noglass`（底栏各格在透镜上面，透镜不画副本）。克隆库源码后先打上这处补丁再打包。


第 4 条（2026-12-10）：个人排片按天卡片 `.pday` 与排片首页「今日我的排片」`.my-today` 做成透明玻璃卡片（`.lg-daycard`，tint 0.5）。卡片靠近屏幕 700px 内才挂玻璃、离远卸掉；每张卡片带 `data-lg-card` 编号并作为 GlassLayer 的 `except`，卡片自己的字不进快照，边缘不出叠影（`#ai-portrait` 同样处理）。导出预览 `.share-paper` 里的不挂。

底栏折射（2026-12-10，用户选「滑动时折射，停下变干净」）：只有当前格带 `data-lg-noglass` 且在透镜上面；透镜滑动时（`.in[data-glass-moving]`）其他格沉到透镜下，由透镜折射放大，停下后透镜只在当前格，不重影。重打 lg.js 时库还要打 `src/dom-snapshot.patch`：快照克隆 SVG 时把 opacity / display / 描边 / transform 等计算样式写进克隆，透镜里的图标才不会变形。
