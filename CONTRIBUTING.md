# Claude / GPT 协作流程

正式版本以 main 为准。GPT 使用 gpt/<task> 分支，Claude 使用 claude/<task> 分支，所有改动通过 PR 合并。

## 每次修改

1. 读取最新远程 main、AGENTS.md 和相关文件，并查看现有 PR。
2. 从最新 main 创建任务分支；若有重叠修改，先与用户协调范围。
3. 完成修改并进行相关验证，不覆盖其他任务的工作。
4. 提交 PR，说明修改原因、结果、实际验证及限制。
5. 合并前再次检查最新 main，解决冲突后重新验证。
6. 在用户授权范围内、相关检查通过后合并，不直接推送或强推 main。
7. 网站代码变化后，确认 GitHub Pages 工作流部署成功。

## 项目结构与现状

- 网站：https://sparrowcinema.org/（2026-11-24 起；仓库 SparrowCinema/SparrowTribe，原名 style-kaleidoscope。旧网址 https://sparrowcinema.github.io/SparrowTribe/ 由 GitHub 整站跳转到新域名，见 docs/domain-move.md）
- 内部标识沿用 style-kaleidoscope：localStorage 键、风格万相专题 id、ICS 事件 UID 后缀，修改会导致已保存排片或日历重复，不要改。
- 单页静态应用：index.html 是页面骨架，样式在 app.css、路由与交互脚本按功能拆在 js/*.js（部署时合并为 app.js，见文末「网站代码文件」一节）；数据在 data/（线上启动时读部署生成的精简数据，影片详情按需补全，见文末「精简启动数据」一节）：
  - data/catalog.json：专题（id、名称、类型、period、start/end ISO 日期、city、cover、file）与影院影厅。
  - data/programmes/<专题id>.json：该专题的 films 与 shows（[日期, 时间, 影片id, 影院id, 影厅id]）。新增影展＝新增一个专题文件并在 catalog 登记。
  - 同一部影片可被多个专题的场次引用，只需在一个专题文件里定义；场次归属看所在文件。
  - 专题状态按 start/end 自动计算（即将开始 / 进行中 / 已结束），已结束进「往期专题」；结束日前 2 天内（含当天）已公布的场次全部散场，也提前算已结束，不必等到结束日 24:00（网站 `progDone`、小程序 `utils/util.js` 的 `progInfo`；院线专题不提前结束）；catalog 中标记 `"ongoing": true` 的常设专题（如麻雀部落电影空间）开始后一直算进行中、标签显示「常设」，不进入往期；排片首页与影片详情只显示尚未散场的场次，已放映的场次与日期自动隐藏（个人排片中的记录保留）；片目按「近期放映 / 院线与待排片 / 已放映」排序并支持搜索。
  - 调试可在网址加 ?now=2026-11-07T15:00 模拟当前时间。
- 首页排片顶部显示「今日我的排片」（今天尚未散场的个人场次，按时间线排列）；超过一场时默认只显示最近一场，其余折叠，可用按钮展开或收起（网站与小程序一致）。个人排片与导出页可按专题筛选，导出的长图、日历与分享链接只包含所选专题。小程序「我的」页同样可按专题筛选，统计与「分享给朋友」只包含所选专题（小程序没有长图导出）。
- 微信小程序：`project.config.json` + `miniprogram/` + `cloudfunctions/`（AppID wx1f3f065d4885ac25，云环境 cloud1-d9gvudh6vc59007ac），说明见 miniprogram/README.md。小程序通过 getData 云函数自动读取网站 data/ 的最新数据（失败时用 cache 集合缓存），排片和影片数据只改网站即可，无需重新审核；`miniprogram/data/data.js` 是离线兜底数据，发新版前运行 `node tools/build-fallback.js` 从网站 data/ 重新生成（规则与 getData 云函数一致）。小程序安装包图片有增减时运行 `node tools/build-bundled.js` 并重新部署 getData。小程序场次键格式与网站一致。 首页与影片详情的「已散场场次隐藏」「今日我的排片」逻辑在小程序 pages/schedule、pages/film 中同步实现；这类页面代码改动需在微信开发者工具上传新版本并提交审核，排片数据本身仍自动同步。 外观（跟随系统/浅色/暗色）：网页靠 `data-theme` + localStorage(`sk-theme`)；小程序靠 `app.json` 的 `darkmode`/`theme.json`（原生导航栏、标签栏随系统）和 `utils/cfg.js`（`DARK` 变量串经 page-meta 的 page-style 覆盖 `app.wxss` 的颜色变量，并用接口按选择重设原生栏与标签图标 `images/tab/*-d.png`）。新写的样式请用 `var(--bg/--surface/--fg/--muted/--line/--accent/--bad-bg/--bad-fg)`，不要写死浅色底色；暗色色值改动要同步 `theme.json` 与 `cfg.js` 的 `PAL`。
- 海报目录：posters/；发布配置：.github/workflows/pages.yml；PWA：manifest.webmanifest、sw.js（替换同名静态文件时需升级缓存名）、icons/。
- 网站与小程序名称：麻雀观影护照（2026-10 起，原名「麻雀映画&麻雀部落展映排片表」），制作设计：麻雀映画 × 麻雀部落。风格万相是其中一个影展专题，后续会加入院线电影、艺术影院等排片。
- 专题封面放在 programmes/。影片缺少片长时显示「片长待定」，缺少简介、导演介绍等字段时详情页自动隐藏对应板块。
- 主要路由：排片、片目、影片详情、#prog-<专题id>（专题页）、#my（我的）、#plan（个人排片）、#export（导出）、#share=…（分享）、#install（添加到手机）。
- 个人排片保存在浏览器 localStorage，键为 style-kaleidoscope-plan-v1；没有账号或跨设备自动同步。
- 分享链接编码场次键；场次键由日期、时间、影院、影厅构成。修改这些字段时必须考虑已有收藏和链接兼容性。
- 导出包含 PNG、ICS 日历及打印保存 PDF；影院和影厅应保持完整显示。

## 字号、圆角与颜色变量（2026-11-25，网站）

- 视觉翻新方向 A「放映档案」：保留米色纸张与酒红，细节统一使用 `app.css` 开头 `:root` 的变量。
- 字号只用五档（紧凑版，2026-11-25 用户选定，保留以往缩小后的密度；2026-12-11 往上加了 `--t-2xl` / `--t-3xl` 两档给大片名，见「共用设计变量」）：`--t-xs` 11px（辅助说明、标签，网站最小字号）、`--t-s` 12px（筛选值、影院、场次信息）、`--t-m` 13px（正文、按钮、片名）、`--t-l` 16px（区块标题）、`--t-xl` 20px（页面标题）。整体调大调小只改这五个值。新样式写 `font-size:var(--t-s)`，不要再写 10.6px 之类的值。32px 以上的大标题、`calc(var(--u)*…)` 的护照与印章、`--k` 缩放的组件不在此列。
- 圆角：`--r-s` 6px、`--r-m` 12px、`--r-l` 18px、`--r-pill` 999px。色块上的文字用 `var(--on-block)`；护照金色用 `var(--gold)`（暗色模式另有色值）。
- 护照、票根、印章、长图等手工造型（`.fp-*`、`.st-*`、`.pw-*`、`.share-*`、`.plate`、`.seal`、`styles/tickets.css`）保留各自的尺寸与颜色。
- 小程序字号维持原有较紧凑的尺寸（见「小程序字号」），这次只改网站。

## 共用设计变量：配色、字号层级、线条图标（2026-12-11，网站与小程序）

- **一份来源**：颜色、字号、行高都写在 `shared/tokens.js`，改完运行 `node tools/build-tokens.js`，它改写 `app.css` 开头和 `miniprogram/app.wxss` 里 `tokens:start` 到 `tokens:end` 之间的变量、`miniprogram/utils/tokens.js`（`cfg.js` 的暗色 `DARK` 与原生栏 `PAL` 从这里取）和 `miniprogram/theme.json`。这几段不要手改。`node tools/check-tokens.js`（随 check-companion 运行）检查是否同步、文字对比度是否达到 AA 4.5:1、Lottie 着色和底栏图标的颜色是否一致。
- **配色角色**（realtimecolors 的五个角色）：文字 `--fg` / `--muted`，背景 `--bg` / `--surface`，主色 `--accent`（酒红），次色 `--teal`（海青），强调色 `--gold`（护照金，装饰用，不做小字）。主按钮底色用 `--accent-fill`、上面的字用 `--on-accent`：暗色下 `--accent` 是亮一些的珊瑚红，适合做文字，但做按钮底配白字只有 2.9:1。新写的选中态 / 主按钮请用这两个变量。冲突与错误用 `--bad-fg` / `--bad-bg`（网站以前没定义这两个变量，只靠后备值）。
- **2026-12-11 统一的差异**：小程序暗色主色 `#d9634f` → 与网站一致的 `#e0705e`；网站暗色海青 `#33807b` → 与小程序一致的 `#4aa39d`；网站暗色赭石 → `#d9953a`；浅色灰字 `#7a6a55` → `#6b5c48`、错误红 `#c4372d` → `#b8322a`（原值在米色底上不到 4.5:1）。
- **字号层级**（typescale）：下三档仍是 2026-11-25 选定的紧凑尺寸，往上按 1.2 倍延伸：`--t-xs` 11 小字、`--t-s` 12 场次、`--t-m` 13 正文、`--t-l` 16 区块标题、`--t-xl` 20 页面标题、`--t-2xl` 24 影片页片名、`--t-3xl` 29 宽屏片名（替换原来零散的 22.7 / 24.1 / 28.4 / 31.2px）。行高 `--lh-title` 1.3、`--lh-body` 1.6、`--lh-read` 1.85（简介等中文长段落）。小程序同名变量按 1px = 1.485 `--fr` 换算（13px 正文 = 19.31 `--fr`，与原来一致），2026-12-11 把各页面与某一档相差不到 6% 的字号（约 450 处）换成了变量；差得多的（如排片页单独放大的 21–22 档、护照与票根的手工造型）保留原值。
- **线条图标**：「我的」菜单、影片页「分享影片 / 分享海报」、场次旁的地图图钉改用 iconoir（MIT，`vendor/iconoir/LICENSE`），线宽 1.5、圆角端点。网站在 `js/my.js` 的 `menuIcon` 与 `js/core.js` 的 `ICON_PIN`，小程序在 `miniprogram/images/menu/*.svg`（`pin.svg` 新增）。iconoir 没有票根图标，典藏票根册沿用自绘的票根，线宽同样 1.5。底栏四个图标是带动效的分层图标，不在这次范围。
- 小程序这些改动是页面样式与图片，需要在微信开发者工具上传新版本。

## 换域名（sparrowcinema.org，2026-11-24 起）

- 已从 `sparrowcinema.github.io/SparrowTribe` 迁到 `https://sparrowcinema.org`，方案与上线步骤见 docs/domain-move.md。代码里的站点地址统一写 `https://sparrowcinema.org/`；比对、去前缀的地方（`artKey`、`myposter.js` 的 `key`、`shared/tickets.js` 的 `normArt`、getData / fallback 的 `posterUrl`）同时认旧地址，因为用户本机和云端还存着旧地址。
- 根目录 `move-ready.json` 表示新域名已生效（旧网址上缓存的页面据此转到新网址），不要删除。
- `index.html` 最前面的搬家加载器（`shared/domain-move.js`）必须在其他脚本之前；`boot()` 先等 `window.SP_MOVE`。新增本机存储键请沿用 `sparrow` / `sk-` 前缀，搬家才会带上。
- 改了 `shared/domain-move.js` 要运行 `node tools/build-bridge.js`，并把 `move/` 同步到 `SparrowCinema/sparrowcinema.github.io` 仓库。

## 已确认的用户要求

- 用词：所有影片介绍（简介、导演介绍、荣誉、编辑推荐、使用指南与界面文字）一律写「首作」，不写「处女作」（如「长片首作」「导演首作」「最佳首作奖」），引用影展官方文案时同样替换。适用于 Claude、GPT、Gemini 等所有协作代理；`node tools/check-content.js` 会拦下（2026-12-02 用户要求，已把原有 48 处全部改掉）。
- 保留用户提供的完整剧情简介、演职员、时长与版本，不能用通用资料擅自替换。
- 每部影片展示影展与荣誉，明确区分获奖、提名、入围和影史评选。
- 页面不显示“资料来源”板块及“评分沿用原页面”说明。
- 每部片名后显示 4K、4K修复或2K；笑傲江湖2：东方不败为4K修复。
- 甘特图显示影院和影厅，底部导航第三项为“我的”。
- 已有个人排片与导出分享功能，后续优化需保留已保存数据。
- 网站与小程序保持同步：网站新增或修改功能时，同一个 PR 里同步修改小程序对应页面，并在 PR 说明里写明；小程序没有的能力（如添加到手机桌面）除外。小程序页面代码改动需在微信开发者工具上传新版本并提交审核。
- 排片时刻表（甘特图）查看今天时显示红色「当前时间」线和时间标签，每 30 秒移动一次（网站与小程序一致）；时刻表上的映后交流以虚线色块显示。

## 验证与发布

按变更范围检查 JavaScript 语法、受影响功能和桌面/手机布局。个人排片相关改动需验证加入、移除、刷新保存、分享与导入兼容性，并检查受影响的导出功能。仅文档改动审阅差异与链接即可。未执行的检查应如实说明。

继续使用现有 GitHub Pages。发现问题通过新的分支和回退 PR 修复，不重写 main 历史。

## 分支保护

AGENTS.md 和 CLAUDE.md 是协作约定，不等于 GitHub 强制保护。此次配置不自动启用仓库规则。
如需强制执行，可在 GitHub Settings → Rules → Rulesets 中为 main 启用必须通过 PR 合并、阻止强推和删除。
Claude 与 GPT 可能使用同一 GitHub 身份，审批人数可先设为0；不要要求尚不存在的 CI 检查。

## 专题页分组与头图

- 专题页影片卡与小程序一致：海报 + 单行片名（超长省略）+ 一行小字「版本 · 下一场日期时间」（`progFilmSub`；无场次显示「场次待公布」，已结束只显示版本），完整场次点进影片页；海报网格手机 3 列 / 桌面 5–7 列；小程序 `pages/programme` 竖屏手机 3 列，宽 ≥600px（横屏手机、折叠屏、iPad）5 列、≥760px 6 列、≥1000px 7 列（2026-12-09，以前横屏也是 3 列，海报按 1/3 屏宽撑得很大）。
- 专题页（网站 `progFilmsHTML` / 小程序 `pages/programme`）把影片分为「即将放映」（含场次待公布，按下一场先后）和「已结束」（按最近一场由近及远，可折叠；没有待映影片时默认展开）。
- 专题头图放在 `programmes/<专题id>.jpg`（建议 1860×660），在 `data/catalog.json` 的 `cover` 里填路径即可。小程序联网时用网站在线图，离线兜底只含常设专题，所以**不要再往小程序安装包里放专题头图**（2026-11-29 删掉了山一、吴天明、天坛巡展三张，约 115KB）；只有常设专题且 catalog 没填 `cover` 时才需要 `miniprogram/images/brand/prog-<专题id>.jpg`，放了要运行 `node tools/build-bundled.js`。
- 小程序联网时头图用网站在线图（2026-11-20 起）：部署时 `tools/build-thumbs.py` 生成 `programmes/w930/<名>.jpg`（不提交），getData 云函数返回这个地址，所以**换头图只要改网站，不用重新上传小程序**。包内那份只在离线兜底时用。微信可能缓存旧图，换图时把该专题的 `coverV` 加 1（如 `"coverV": "3"`）。

## 英文版（网站）

- 页面右上角「中 / EN」切换；也可用 `?lang=en` / `?lang=zh`。选择记在本机，首次访问按浏览器语言。
- 英文内容全部在 `data/i18n/en.json`：`films`（按影片 id 覆盖片名 title、导演、主演、剧情简介、荣誉等）、`programmes`、`venues`、`ui`（界面中文→英文词典，长词优先匹配）、`exact`（只整句匹配的短词）。荣誉条目保留中文前缀（获奖｜/提名｜）用于分类，页面上再由词典译成 Won / Nominated。
- 新增影片或专题后，请在 `en.json` 补译；没补的字段自动显示中文，不会报错。界面上带数字的句式（N 场、N 分钟、日期等）在 `index.html` 的 `PATS` 里。

## 英文版（小程序）

- 首页右上角「中 / EN」切换，选择记在本机；首次打开按微信语言。切换后用 `reLaunch` 重新进入首页，各页面在 `onLoad` 里取 `I.dict()`。
- 与网站共用同一份词典 `data/i18n/en.json`。getData 云函数会一并返回 `en`；离线兜底是 `miniprogram/data/en.js`，由 `node tools/build-fallback.js` 生成（和 `data.js` 一起）。
- 页面里的 JS 文字用 `tr()`（`miniprogram/utils/i18n.js`），WXML 里的固定文字用 `L.t(i, '中文')` / `L.n(i, 数量, 单位)`（`utils/l.wxs`）。词典里没有的文字原样显示中文，不会报错。新增界面文字后请在 `en.json` 的 `ui` 补译，并运行 `node tools/build-fallback.js`。
- 长图（`utils/poster.js`）在英文模式下按单词折行；页脚「微信搜索「麻雀观影护照」」保留中文名，因为小程序在微信里就叫这个名字。
- 小程序页面代码改动需要在微信开发者工具上传新版本并提交审核；英文译文数据随网站自动同步（需重新部署 getData 云函数一次，之后 `en` 会随网站更新）。

## 观影护照（看过 / 评分 / 印章 / 影院观影结算）

- 影片页「我的观影」：点「看过」盖章，五星十分制打分（每颗星 2 分，可半颗；再点同一分数清除）。默认观影日期取已放映的个人排片场次，其次本片最近一场已放映场次，否则今天；可改日期。
- 「我的」页顶部是可翻页的观影护照：封面 → 资料页 → 印章页（每页 4 枚）。每部影片一枚印章，形状（圆章 / 方章 / 八角章 / 票根章）、倾角、墨色按影片 id 固定，网站与小程序一致。
- 「生成我的影院观影结算」按年份、专题筛选，生成长图（统计、本期最爱、按专题、印章墙、观影清单）。
- **观影总账与影展总结分工（2026-12-13）**：上面这张长图现在叫「我的观影总账」（My Film Ledger，原「我的影展观影结算」「生成我的影院观影结算」），定位是跨影展、院线与艺术影院的年度 / 跨专题总账，「我的」菜单用 iconoir `book-stack` 图标（网站 `menuIcon('ledger')`，小程序 `images/menu/ledger.svg`）。单届影展的总结是「影展总结」（`js/festival-studio.js` / `packages/festival`），入口在影展专题页「做一份影展总结」和「我的影展档案」（仍用 `recap` 图标）。新写面向用户的文字时，年度汇总叫「总账」，一届影展叫「总结」，不要混用。代码里的 `recap` 变量名、`shared/recap.js` 文件名不变。
- 护照页印章（2026-11-18 起两端一致）：画面是 `shared/recap.js` 的 `stampSVG`（油墨纹理滤镜、片名排版、评分星、×N 角标），姿态是 `stampPose`；网站直接插入 SVG，小程序用 `inline` 模式转成 data URI 图片（`utils/svguri.js`），只为当前页及前后页按需生成（`pages/my` 的 `ensureSvg`），图片显示失败时退回文字印章。小程序的 SVG 不带滤镜（`ink:false`，手机按低分辨率处理 SVG 滤镜会让字发虚），油墨纹理改用 `my.wxss` 里 `.st-img` 的遮罩图（由网站滤镜的斑驳层渲染而来，最淡处保留 62% 墨色），×N 角标用 `.st-x` 单独显示。版式同网站：3 列 × 5 行，印章宽为页宽 21%。`shared/*.js` 被 service worker 缓存优先，改了网站依赖的新函数时要同时改 `index.html` 里该脚本的 `?v=` 并升级 `sw.js` 缓存名。
- **按专题归类看实际观影所在的专题（2026-12-15）**：海报墙的「专题」筛选、观影总账的专题筛选和「专题分布」都用 `shared/recap.js` 的 `watchedIn`：绑了场次按那一场的专题；没绑场次时，这部片当天只有一个专题有场次就算那个专题；当天没有场次时，会期包含观影日期的专题只有一个才算它；都对不上或同时对上几个（金鸡、金马、风格万相、院线会期常重叠）就不算进任何专题，只在「全部专题」里出现，总账的专题分布里归「其他」。只看所选时段（海报墙的年 / 季 / 月，总账的年份 / 月份）内的那几次观影。不要再用 `inProgramme`（片单归属）给观影记录归类，否则在别的影展看的片会混进来。护照印章顶上的专题名仍用 `watchProgrammes`（对不上时归主专题）。网站 `js/passport.js` 的 `watchedProgs`，小程序 `utils/watched.js` 的 `watchedIn`；测试 `tools/check-recap.js`、`tools/check-poster-filters.js`。
- 结算长图与画布印章的代码在 `shared/recap.js`，网站直接加载；小程序用的 `miniprogram/utils/recap.js` 由 `node tools/build-fallback.js` 复制生成，不要直接改小程序那份。
- 记录保存：网站存在浏览器 localStorage `sparrow-watched-v1`（护照持有人名 `sparrow-holder`）；小程序存在本机 `sk-watched-v1` 并通过 `plan` 云函数（action `setWatched` / `get`）按微信用户同步，`plan` 云函数改动后需重新部署。

## 个人档案云端同步（同步码）

「我的」页的「个人档案云端同步」板块（网站和小程序都有）：用一串同步码（`SP-` 开头）在多台设备间同步看过记录、评分、护照照片、持有人和个人排片，不用注册账号。

- 后端：与米其林全球名录共用同一个 Supabase 项目（`mg_pull` / `mg_push`），只保存同步码的 SHA-256；同步码前缀 `SP-` 与米其林的 `MG-` 互不冲突，无需改数据库。
- 合并规则：`shared/psync.js`（网站直接引用；`node tools/build-fallback.js` 会把它复制到 `miniprogram/utils/psync.js` 和 `cloudfunctions/psync/psync.js`）。每一项都带更新时间，取较新者；删除用 `{del:1,t}` 留痕。个人排片整体取较新的一份。
- 网站：`index.html` 里直接请求 Supabase。小程序：通过 `psync` 云函数请求（不用配置 request 合法域名）。
- 本机附加存储：网站 `sparrow-sync`（同步码）、`sparrow-profile-meta`（各项修改时间）、`sparrow-holder-photo`；小程序 `sk-sync`、`sk-profile-meta`。
- 小程序默认用微信登录自动同步：启动时 `utils/sync.js` 的 `init` 调 `psync` 云函数的 `wx` 动作，按 openid 取得或创建绑定的同步码（集合 `psync_bind`），用户不用操作；用户点过「停止同步」后不再自动开启。
- **云开发配额保护（2026-12-26）**：`-501003` 是微信云开发环境共用请求配额耗尽，耗尽后所有云函数一起失败，改代码不能恢复已用完的配额（等账期重置或在云开发控制台升级）。小程序 `utils/cloudquota.js` 命中配额错误后在本机记 30 分钟退避（`sk-cloud-quota-backoff-until`）：退避期内自动同步与启动拉取不再重试，用户手动「立即同步」仍可试一次，成功后清除退避；错误提示统一为「云同步配额已用完，稍后再试；本机记录已保存」。冷启动时排片旧备份恢复（`utils/plan.js`）与看过记录合并（`utils/watched.js`）共用同一次 `plan` 云函数 `action=get`（`cloudquota.js` 的 `planGet`，30 秒内复用）；排片恢复改为调用前先判断，有同步码或本机已有排片就不为注定被丢弃的旧备份付云调用。`plan set` / `setWatched` 旧备份推送保留。测试 `tools/check-sync-quiet.js`（随 check-companion 运行）。小程序代码改动需在微信开发者工具上传新版本并提交审核，云函数无改动、无需重新部署。
- 扫码连接（2026-11-16）：网站同步卡片的「用小程序扫码连接」显示同步码二维码（内容 `SPARROW-SYNC:<同步码>`，没有同步码时先生成一串）；小程序「扫码连接网站」（`pages/my` 的 `syScan`，`wx.scanCode`）扫到后确认，再走原有的 `join`：改用网站的同步码、把本微信绑定到这串码、合并两边记录。网站显示二维码期间每 5 秒同步一次（最多 3 分钟），拉到合并结果后自动收起。云函数没有改动。
- **影展总结（2026-12-13）**：个人档案多了 `fj` 字段 `{届次id:{j:总结,t}|{del:1,t}}`（`shared/psync.js` 的 `cleanFJ` / `mergeFJ`，逐届取较新者），完整备份的导出、恢复和清空云端都带上。总结只有文字和选择（选片、排名、城市、寄语、影展之最、页面顺序与隐藏、放映类型、风格），照片只在本机。页面类型、放映类型等枚举在同步里只查格式，具体取值由客户端按当前版本过滤，以后加新的页面类型不会在同步或备份里被丢掉。网站存在 `sparrow-festival-journals-v1`（`js/sync.js` 的 `fjSnap` / `fjApply`），小程序每届一个键 `sparrow-festival-v1:<id>`（主包 `utils/festival-journal.js`，影展分包 `model.js` 也用它）；保存时记修改时间 `t`，清空本届留删除标记。应用云端档案时合并而不是覆盖，旧版云函数不认识 `fj` 也不会清掉本机总结。**`psync` 与 `plan` 云函数需要重新部署**（带上新的 `psync.js`）才会在小程序与网站之间同步。小程序原有的每届「微信云备份」（`plan` 云函数的 `journal.js`）保留，它以前写死的页面列表漏了 `footprint`（影展足迹），备份后足迹页的隐藏与顺序会丢，现在同样只查格式。测试 `tools/check-festival-journal-sync.js`（随 check-companion 运行）。

## 影院地图、转场时间、时区与智能排片（网站与小程序同步）

- `data/catalog.json` 的每个影院可配置 `"geo": [纬度, 经度]`（中国大陆使用 **GCJ-02** 高德/腾讯坐标；台湾与海外使用 **WGS-84**）、`"addr": "地址"` 与可选 IANA 时区 `"tz"`（专题 `programmes[]` 也可写 `"tz"`，如 `"Asia/Taipei"` / `"Europe/Paris"`；缺省按城市表推导，兜底 `"Asia/Shanghai"`）。`getData` 云函数会自动同步给小程序。
- 共有模块：`shared/tz.js`（多时区场次时间、红线、日历 `VTIMEZONE` 与订阅提醒时区，由 `node tools/build-fallback.js` 复制到 `miniprogram/utils/tz.js` 与 `cloudfunctions/remind/tz.js`）与 `shared/planner.js`（转场估算、映后 30 分钟提醒、地图链接、冲突一键换场、基于「想看」清单的智能排片建议，复制到 `miniprogram/utils/planner.js`）。测试在 `tools/check-planner-tz.js`（随 `check-companion.js` 运行）。
- 有 `geo` 的影院：网页与小程序的影片页场次旁出现「📍 地图」，个人排片页转场行出现「地图 ›」（小程序调 `wx.openLocation`，网页按大陆/海外自动打开高德或 Google Maps）。
- 个人排片里相邻两场之间的转场行：同影院约 10 分钟（换厅/取票）；跨影院按直线距离 ×1.35 估算路程，无坐标按 30–45 分钟；跨城市提示无法衔接。
- 交通方式按城市区分（2026-12-02，`shared/planner.js` 的 `METRO_CITIES` / `hasMetro` / `legsOf` / `venueLegs`）：路程 ≤1.2km 写「步行约 N 分钟」；两家影院所在城市都有地铁（含轻轨、市域快线）写「地铁约 · 打车约」；否则写「打车约」，路程 ≤6km（大陆与台湾）再加「骑行约」。嘉兴、三亚只有有轨电车，海口、平遥、陵水没有地铁，不在表里。**新增影展城市时核对一下它是否有地铁**，有就加进 `METRO_CITIES`；地铁城市的远郊影院附近没有站点时，在 catalog 该影院写 `"metro": false`（反之写 `true`；`transit.metro` 有线路说明也视为有地铁）。影院地图页的「跨影院转场参考」（网站 `venueTransfersHTML`、小程序 `pages/venues`）用同一套规则。含映后活动（`映后活动 · ` 或 `qaStart`/`qaEnd`）的场次会把约 30 分钟映后纳入提醒，若留步映后会导致换场偏紧或冲突会明确标橙提醒。
- 加入排片之前的冲突预警（2026-11-30）：还没加入、未散场的场次，如果和已选场次时间重叠（容忍 2 分钟）、当天跨城市，或相邻两场间隔不够转场（同上，同影院约 10 分钟、跨影院按距离估算），在场次备注位置显示一行「与《XX》重叠 30 分钟」/「距《XX》散场只有 15 分钟，赶场约需 40 分钟」（红色为冲突，橙色为偏紧）。规则 `shared/planner.js` 的 `preAddCheck` / `preAddText`（测试在 `tools/check-planner-tz.js` 4j）。网站：影片页场次、排片清单视图、影院地图的影院排片（`preWarnHTML`，`js/plan.js`）；甘特图色块放不下，改在加入后的轻提示里带上同一句（`js/share-export.js`）。小程序：`utils/util.js` 的 `showView` 统一算出 `warn` / `warnLv`，影片页、排片清单、影院地图三处模板显示（`.prewarn`，`app.wxss`），需上传小程序新版本。
- 冲突一键换场与想看一键排片：个人排片出现时间冲突时，冲突卡片内给出同片无冲突替代场次的一键换场按钮；点「✦ 想看一键排片」可基于「想看」清单在不改动已有排片的前提下给出可勾选的无冲突排片建议。

## 影院地图与交通：地图固定、点影院看排片（2026-11-26，网站与小程序同步）

- 专题的「影院地图与交通」页（网站 `#venues-<专题id>`，小程序 `pages/venues`）：上滑时地图不动，只有影院列表滚动。网站用吸顶（`.vm-dock` 吸在顶栏下沿（注意 `.vm-pin` 是地图上的影院标记，不要混用），`--vm-top` 由 `vmPinTop` 按顶栏实际高度并换算 `#main.prog-scale` 的 `zoom:.9`）；宽屏（≥900px）左右分栏，列表在左、地图在右；矮屏（高 <560px，如横屏手机）地图不吸顶。小程序页面 `disableScroll`，地图在上方，影院列表是 `scroll-view`（回到顶部、滚到某张卡片都用 `scroll-into-view`）。小程序横屏（宽 ≥600px 且横向，2026-12-09）同网站宽屏：影院列表在左、地图在右并占满整列高度（`venues.wxss` 的 `orientation: landscape` 媒体查询，只改样式）；竖屏（含 iPad 竖放）不变。
- 点影院卡片、地图上的编号 / 标记或「看本院影片与排片」，展开这家影院在本专题的影片与排片：海报条（点海报只看这部，再点取消）、日期条（待映超过 24 场时默认只看最近一天）、按日期分组的待映场次（每场可加入排片，小程序加入时照常请求开场提醒）。只显示即将放映和正在放映的影片与场次：已散场的场次、在这家影院已放完的影片都不列，卡片上的数字也只数待映的（没有待映时显示「暂无待映场次」）。一次只展开一家；地图同时移到这家影院并高亮。网站展开后影院标题条吸在地图下沿（`--vm-list`）。
- 规则在 `shared/venue-board.js`（`board()`，小程序副本由 `node tools/build-fallback.js` 复制），测试 `tools/check-venue-board.js`、`tools/check-venues-mp.js`（随 check-companion 运行）。网站代码在 `js/programmes.js`（`venueCardsHTML` / `venueBoardHTML` / `vmSelect`），选中的影院、筛选和地图视角按专题记在内存里；加入排片、数据自动更新时只换影院列表，地图不重建。
- 小程序页面代码改动需在微信开发者工具上传新版本并提交审核。

## 映后活动

某一场有映后活动时，在对应影片的 `screeningNotes["日期-时间-影院id-厅id"]` 里写 `映后活动 · 角色：姓名、姓名；角色：姓名（以实际到场为准）`。网站和小程序会把「映后活动」显示成黄色标签，甘特图里该场色块带「映后」小标签；英文版在 `data/i18n/en.json` 的 `films.<id>.screeningNotes` 里同样的键下写英文（以 `Post-screening event · ` 开头）。

## 输入框防缩放（勿破坏）

手机上输入框字号 <16px 会让 iOS/微信浏览器聚焦时放大整页。index.html 里有两道守卫：全局 `input,select,textarea{font-size:16px!important}`，以及聚焦时临时锁定 viewport 的脚本。新增任何输入框都不要把字号设小于 16px；改完跑 `node tools/check-input-zoom.js`（需先起本地 http.server 8123）。

甘特图里带「映后活动」备注的场次，会在影片结束后自动预留 30 分钟的「映后」虚线时段（网站与小程序；常量 `POST_MIN` / 30）。已有「映后交流」专用时段的影片不重复显示。

## 片目分组折叠

- 进行中 / 即将开始的专题：标题右侧圆形按钮可收起（状态存本机 `sparrow-fold-v1`，小程序 `sk-fold-v1`；搜索时自动全部展开）。专题里已放映完的影片收在组内底部「本专题已放映」。
- 专题整体结束（`progStatus` 为 ended）后，整组自动移到最底部「往期专题」，按结束时间由近到远。常设专题（`ongoing`，如麻雀部落电影空间）永远不会进往期。往期的展示方式见下一节「往期专题书架」。

## 往期专题书架（2026-11-24，网站与小程序同步）

- 片目底部与「专题」页的「往期专题」是一个可收起的抽屉（默认收起，标题旁是前 5 个专题的迷你书脊）。展开后每个专题是一本竖排书脊（日期、影片数、专题名、头图，颜色按专题 id 固定，`shared/library.js` 的 `spineStyle` / `spineTitle`），横向滑动浏览。片目里点书脊在下方展开该专题片单（再点或 × 收起，「专题页 ›」进入专题页）；「专题」页点书脊直接进入专题页。
- 分年（`groupPastByYear`）：往期专题不超过一批（`PAST_YEAR_BATCH` = 12 个）时不分年份，书脊一排放完，也不显示年份胶囊；超过 12 个且跨年时按结束年份分组，带年份胶囊筛选，默认展开最近一年，最近一年不足 `PAST_OPEN_MIN`（6）个时连下一年一起展开（`defOpen`）。每组先显示 12 本，「展开其余」每次再加 24 本。往期 ≥6 个且有看过的影片时，多一个「我看过的」：只留看过的影片，书脊部数和展开的片单都只算看过的，一部没看过的专题不显示（2026-12-01 起；之前只筛专题、片单原样，看过的专题多了就和没点一样）。
- **搜索或「我的」筛选（看过、想看、已排片等）时不用书架**：命中的往期影片按专题全部列出，每个专题一张展开的卡片（网站 `filmsPastListHTML`，小程序 `pastList`），避免结果藏在没点开的书脊后面。
- 选了某个往期专题（专题筛选）时自动展开抽屉并选中它；用户手动开合过就以手动为准，换搜索词或筛选后恢复自动（网站 `flPastOpen` 为 `null` 表示自动，小程序 `this.pastDrawerOpen`）。专题筛选不会强制展开进行中专题的折叠状态（网站 `autoOpen` 只看搜索和「我的」，与小程序 `autoSec` 一致）。
- 代码：网站 `js/films.js` 的 `filmsPastHTML` / `filmsPastListHTML` / `rerenderFilmsList`，`js/core.js` 的 `progSpineHTML` / `pastProgsArchiveHTML`（专题页）；小程序 `pages/films`（`togglePastDrawer` / `togglePast` 选书脊 / `closePastPanel` / `togglePastYear` / `setPastYear` / `morePastYear` / `togglePastWatched`）与 `pages/programmes`。测试在 `tools/check-library.js`。书脊竖排用 `text-orientation:mixed`，片名里的数字和英文按行文方向排。

## 院线新片按年份建专题

院线新片专题按自然年命名：`cinema-2026`（名称「2026院线新片」，档期 2026.01–2026.12）。每年年底新建下一年的专题：
1. 复制 `data/programmes/cinema-2026.json` 为 `cinema-2027.json`，清空影片与场次后录入新数据；
2. 在 `data/catalog.json` 新增 `cinema-2027`（名称「2027院线新片」、`start` 2027-01-01、`end` 2027-12-31、`period`、`cover`）；
3. 运行 `node tools/make-cinema-cover.js 2027` 生成中/英头图（`programmes/cinema-2027.jpg` / `-en.jpg`）（小程序不用另放缩小图）；
4. `data/i18n/en.json` 的 `programmes` 里补英文名（如「2027 Now Showing」）。
5. catalog 里同样写上 `"filmTicketShortLink": "#小程序://麻雀映画/WUHek33elQaW6FE"`（麻雀映画首页），专题页才会出现「购票直达」，影片购票码点击也才会跳转（不会从上一年继承）。
2026 专题结束（12.31 之后）会自动进入片目的「往期专题」。

## 杭州影院优先

- 网站会定位用户所在城市（浏览器定位，只在本机换算成最近的已收录城市、距离不超过城市半径（默认 80km），不上传坐标，结果存本机 `sparrow-geo-city` 1 天）。定位城市有尚未散场的场次时排在最前，杭州其次；没有场次、不在已收录城市或拒绝授权时维持杭州优先。首次打开请求一次授权（`sparrow-geo-asked`），之后已授权则静默刷新；排片页「只看我的排片」旁的「定位」按钮可手动重试。全球城市中心坐标在 `data/cities.json`（已含全国主要地级市与全球 400 余个城市及英文名；定位先在有影院/专题的城市里找，范围内没有再用整张表，因此任何城市都能被识别，只是没有场次时仍按杭州优先），新增影展只要影院 `city` 写对中文城市名即可自动定位；表里没有的城市补一行（可加 `r` 调半径）或给影院填 `geo`。底栏「专题」与「片目」同样按定位：定位城市里进行中/即将开始的专题（专题 `city` 为该城，或有未散场场次在该城影院）排在最前（专题页在「进行中」「即将开始」各组内靠前），没有就保持默认（网站 `localProg` / `geoActiveCity`；定位候选城市包括影院城市和专题城市）。小程序已写好同样的排序（`utils/util.js` 的 `geoCity` / `localProg`，读本机 `sk-geo-city`），小程序定位已接入：`utils/locate.js` 在排片页 onShow 调 `wx.getFuzzyLocation`（`app.json` 已声明 `requiredPrivateInfos` 与 `scope.userFuzzyLocation`），在本机按 `utils/cities.js`（由 `tools/build-fallback.js` 从 `data/cities.json` 生成）换算最近城市并写入 `sk-geo-city`。
- **到了新城市自动更新（2026-12-05）**：小程序排片、片目、专题页每次 onShow（含从后台回到前台）调 `utils/locate.js` 的 `locate`：已授权（`wx.getSetting` 的 `scope.userFuzzyLocation` 为 true）且距上次成功超过 10 分钟（`FRESH`）就静默重新定位；从没问过时请求一次授权；拒绝过（false）不再自动弹窗；定位失败后 1 天内不自动重试；手动点「定位」不受限制。网站 `geoBoot` 在启动和页面回到前台（`visibilitychange`，距上次超过 10 分钟）时运行；已授权就静默定位（`maximumAge` 5 分钟），浏览器不支持权限查询时以前定位成功过也照常刷新。城市变化且该城有场次时轻提示「已按定位城市优先显示 · 城市」。测试 `tools/check-geo-auto.js`（随 check-companion 运行）。

- 首页甘特图的影院列、城市/影院选择器、同时间场次的先后，都固定把「杭州」的影院排在最前，其他城市按 `data/catalog.json` 里的顺序跟在后面（网站 `loadData`、小程序 `utils/util.js` 的 `index()` 同步实现）。新增杭州影院无需调整顺序；以后若要换成别的本地城市，改这两处的 `杭州` 即可。

## 影厅名较长时的排版

- 影厅名在影片页、专题页、个人排片里以独立小标签显示（网站 `placeHTML()` / `.hall-tag`，小程序 `.thall` / `.htag`），名称很长（如「5号Dolby Cinema 杜比影院厅」）时整体换行，不会挤乱影院名。甘特图列头用 `short`，请给长影厅名填一个简短的 `short`。

## 小程序字号

- 小程序字号保持现有较紧凑的尺寸（2026-11-09 试过整体放大到 iOS 规范，用户认为太大已回退）。专题页上半部分（标题、简介、统计、按钮、活动入口、单元选择）在 `pages/programme/programme.wxss` 末尾单独大一档（约 ×1.15），海报网格片名 24、小字 19 不变。首页排片页（`pages/schedule/schedule.wxss`）中用 `--fr` 的文字整体 ×1.1 再 ×1.08（约 ×1.19，甘特图色块、日期条等固定框仍用 `--r` 不变）；片目页筛选（标签 19 / 值 21）与排片页筛选同大。
- 字号写 `calc(N * var(--fr))`，尺寸、间距写 `var(--r)`。`--fr` = `--r` × `data/config.json` 的 `font`（0.85–1.25，默认 1），改云端配置约 10 分钟生效、不用重新上传；`scale` 则连间距、海报一起缩放。固定尺寸的字符框（星级、×、✓、圆点）、甘特图色块与日期条、护照与印章仍用 `var(--r)`，避免放大后溢出。

## 小程序包体积（主包上限 2MB）

- **体积检查（2026-12-13 / 2026-12-27）**：`node tools/check-mp-size.js`（随 check-companion 运行）统计主包（`miniprogram` 下除 `packages/` 以外的全部文件），超过 1900KB 提示、超过 1950KB 报错并列出最大的文件。2026-12-13 主包已涨到 1955KB，主要是离线英文层 `data/en.js` 的界面词典 `ui` 随网站长到 2300 多条；`build-fallback.js` 只保留在小程序代码、`data.js` 或 `data/config.json` 里出现过的词条。2026-12-27 主包再次贴近 1950KB，现将使用指南专用英文兜底随 `DATA` 一起放到 `collect` 分包的 `packages/collect/utils/guide.js`（`module.exports.EN`，指南页离线英文时兜底），不计入主包 `data/en.js`，主包回落约 58KB 至 ~1892KB；联网后 getData 仍带回完整词典。
- 微信小程序主包（含 data、images）不能超过 2MB，上传前用 `find miniprogram -type f -printf '%s\n' | awk '{s+=$1}END{print s/1024" KB"}'` 自查，建议 ≤ 1900KB。
- `node tools/build-fallback.js` 生成的离线兜底数据是精简版（去掉简介、荣誉、内容提示、收录短片等长文字段；英文层同理），完整内容联网后由 getData / 网站数据补全。需要新增离线必备字段时，注意别让包体积再次超限。
- 包内海报宽 300px、专题封面不超过 930px 宽、小程序码为灰度 JPEG；新增图片请按此压缩。
- 品牌方形标志（`images/brand/*-sq*.png`）在页面里按 76rpx 显示，文件不超过 240×240；2026-11-16 把两张深色版从 600×600 缩到 240×240、友情链接图标压成 128 色，主包从 1806KB 降到 1671KB。
- 主包构成（2026-11-16）：离线兜底数据约 650KB、图片约 340KB、页面约 406KB、工具代码约 254KB。页面分包能省的不到 100KB，持续增长的是兜底数据。
- **最小兜底（2026-11-22 起）**：兜底数据只含常设专题（catalog 里 `ongoing: true`，如麻雀部落电影空间）的影片和场次，加上全部影院；各影展、院线专题都不放进安装包（`data.js` 带 `minimal: 1`）。只影响「第一次打开且没有网络 / 云函数失败」，联网后由 getData 补全，老用户还有本机缓存。兜底数据不再随影展增减变化，**影展结束后不需要为了瘦身重新上传小程序**；改了小程序页面要上传时照常先运行一次 `node tools/build-fallback.js`（它也负责复制 shared/ 下的共用代码）。2026-11-22：data.js 509KB → 约 20KB，主包 1854KB → 约 1400KB。（2026-11-16 至 11-22 的旧规则是按日期保留进行中和即将开始的专题。）
- **分包（2026-11-21）**：只从「我的」进入的四个页面放在分包 `miniprogram/packages/collect/`（`tickets` 典藏票根册、`ticket-edit` 票根详情、`poster-wall` 海报墙、`taste-map` 趣味图谱），只有趣味图谱用的 `taste-report.js` 也放在分包 `utils/` 里（`build-fallback.js` 复制到那里）。页面路径是 `/packages/collect/<页>/<页>`；`app.json` 的 `preloadRule` 在打开「我的」时预下载分包。分包页面引用主包工具用 `../../../utils/`。影片页、专题页、分享页等会被分享卡片 / 小程序码直接打开的页面留在主包，路径不要动。新增只从「我的」进入、不需要分享直达的页面，优先放进这个分包（单个分包上限 2MB，全部合计 20MB）。
- **离线英文层瘦身（2026-11-21）**：`miniprogram/data/en.js` 只保留兜底数据里有的影片和专题，影片只留片名、原名、导演、国家、年份、类型、语言、版本、上映（`build-fallback.js` 的 `EN_FILM_KEEP`），演职员、场次备注等联网后由 getData 带回。226KB → 158KB。2026-11-21 主包 1986KB → 1759KB，分包 160KB。
- 本机数据缓存：`miniprogram/utils/datacache.js`。每次从 getData 取到数据后，把列表 / 排片 / 护照需要的字段写到用户目录的 `sparrow-data-cache.json`；下次启动先用它，云端返回后照常替换。安装包是最小兜底（`minimal`）时本机缓存一律优先（它总比兜底全）；旧版完整兜底才比较 `savedAt` 与 `builtAt`。因此影展影片只在「第一次打开且没有网络」时看不到。

## 国际化字段（内容提示 / 外链 / 分享 / 日历）

- 影片可选字段：`warnings`（内容提示数组，如 `["儿童受虐"]`，影片页显示「内容提示」，需在 `data/i18n/en.json` 的 `ui` 里给英文）、`medium`（放映格式）、`ageRating`（年龄提示）、`access`（无障碍信息数组，如听障字幕场）、`links`（`{imdb:"tt…", lb:"letterboxd-slug", douban:"id"}`，填了就是直达链接，没填则跳转各站搜索结果）。
- 内容提示只作参考，不是官方分级；正文简介里不再写「观影前请知悉」。
- 分享预览卡片与订阅日历在部署时由 `node tools/build-extras.js` 生成（`s/` 分享页、`cal/` 的 `.ics`，均已在 `.gitignore`，不要提交）。默认分享图由 `node tools/make-og-default.js` 生成 `brand/og-default.jpg`。
- 英文名规范：片名优先用国际发行英文名（对照 IMDb / 影展官方英文手册）；内地导演用拼音、姓在前，港台导演用本人惯用拼法（如 Tsui Hark）。

## 影展活动与短片合辑（金马影展专题）

- 专题可带 `eventKinds` 与 `events`（见 docs/golden-horse-2026-notes.md），网站 `eventsHTML` 与小程序 `pages/programme` 同步显示；英文放在 `en.json` 的 `programmes.<id>.kindEn` / `evEn`。
- 影片可带 `parts`（合辑收录的短片，字段 cn/en/y/c/min/dir/dirO/syn/synEn/honors），影片页显示「收录短片」。专题可带 `ticketUrl` / `ticketLabel`（购票链接）。

## 活动场次（可加入个人行程）

- 有明确时间、地点的影展活动（如金马大师讲堂、沙龙、论坛）做成「活动场次」：在专题文件的 `films` 里加一条带 `ev:1`、`evId:<活动id>` 的伪影片（id 形如 `gh63-ev-<活动id>`，`min` 为时长，`syn` 为简介），再在 `shows` 里按常规写场次，场地在 `data/catalog.json` 的 venues 登记（如台北文创大楼）。个人排片、排片表、甘特图、日历、分享沿用现有机制。
- 网站 `loadData` 把 `ev` 影片排除出 `FILMS`（片目、专题片单、统计不含活动），但仍保留在 `F` 里供场次使用；活动详情页隐藏评分、外链、看过与映后交流。小程序在 films / programme / programmes / schedule 页同样过滤 `ev`。
- 活动页（`#events-<专题id>` / `pages/events`）按 `evId` 找到场次并显示「加入我的行程」按钮；英文放在 `en.json` 的 `films.<伪影片id>`。
- 冲突判断容忍 2 分钟以内的重叠（映后讲堂紧接上一场放映，片长取整会有 1–2 分钟误差）。

## 字幕机场次（2026-11-20）

- 需要字幕机的场次，在 `screeningNotes` 里单独写一段「字幕机」（用 ` · ` 与其他内容分隔，如「字幕机 · 票价65元」，有映后活动时写在映后内容之后），英文写 `Subtitle display`。这一段会从备注里拿掉，改在影厅标签下方显示蓝色「字幕机」小标签（网站 `subTagHTML` / `noteHTML`，小程序 `util.js` 的 `SUB_SEG` + `pages/film`），不和映后活动放在一起；旧版小程序照常显示为文字。

## 场次收费说明

- 是否免费属于场次信息，不放在影片资料里（同一部影片不同场次收费可能不同）。免费场次在该影片 `screeningNotes["日期-时间-影院id-厅id"]` 里写「免费放映」（普通灰色备注）；同一场还有映后活动时，该键只能有一条备注，写成「映后活动 · 角色：姓名（以实际到场为准）· 免费放映」。英文在 `en.json` 对应键下写 Free admission。

## 每部影片必备的观影提示

- 新增与修改影片必须包含 `warnings` 数组、`contentNote`、`editorial` 与 `contentReview`；英文层补对应的三项文案。未查证的内容使用 `status: "pending"`、空提示数组与明确的待核实文案，不能写成“无敏感内容”。
- `contentReview` 包含 `status`（`synopsis-reviewed` / `official-advisory` / `pending`）、`checked`（核对日期）、`sensory`（`unverified` / 已查实闪烁提示的 `flashing`）。简介核对不等于完整审片，提示说明须保留此范围。
- 内容提醒针对具体情节，不把性取向、身份或残障本身作为风险。光敏与音量提示无法从剧情推断。
- 美国 MPA 分级只使用已核实的 `mpa: {rating, edition, checked}`，证据记录在内部文档。不同剪辑版不能套用旧版分级；未知时不显示破折号占位。
- 提交前运行 `node tools/build-fallback.js`、`node tools/check-content.js`、`node tools/check-library.js`、`node tools/check-companion.js`、`node tools/check-config.js`（改小程序云端配置 data/config.json 后）`；部署也会执行后三项，避免后续片目漏掉提醒。

## 口味标签与「你可能还会喜欢」（2026-12-10，网站与小程序同步；每部影片必填）

- 影片字段 `moods`（必填）：只用 10 个词，顺序固定为 `烧脑` `轻松` `沉重` `催泪` `浪漫` `黑色幽默` `紧张刺激` `节奏明快` `慢节奏` `适合带孩子`（词表在 `shared/moods.js` 的 `TAGS`，英文写在 `data/i18n/en.json` 的 `exact`）。其中 `轻松`/`沉重`、`慢节奏`/`节奏明快` 是成对的两面，同一部片不要同时标。每部片 2–3 个，只标简介和内容提示看得出来的明显特征。所有专题（含已结束的影展和院线专题）的每部影片都要有；新增影片导入时一并写上，不写的话 `node tools/check-moods.js` 会报错并列出缺标签的片。只有活动、拼场放映（`screeningParts`）、短片合辑（`parts`）和盲盒（`blind-box-*`）可以不写；盲盒和拼场放映不能写。同一部片出现在几个专题文件里时标签必须一致。
- 标签根据影片简介整理，界面上一律写明「根据影片简介整理，仅供参考」，不提 AI，与内容提示「不是官方分级」的说法一致；「怎么匹配的」用大白话说排序方法，不写具体分值。`适合带孩子` 只标内容温和的动画、儿童片和合家欢；内容提示里有暴力、血腥、性、死亡、战争等字样的影片不能标，`node tools/check-moods.js`（由 `check-companion.js` 调用）会拦下。
- 专题页口味开关：专题未结束，且片单里至少 6 部已打标签、用到至少 2 个词时才显示，放在单元选择下方。多选取交集；开关上的数字是再选上它后剩几部，0 部的开关变灰不可点；片单里没有人用到的词不显示。网站 `js/programmes.js` `moodChipsHTML`，小程序 `pages/programme` `toggleMood`。
- 影片页「你可能还会喜欢」（2026-12-11 由原「片单里相似的片」和「看完再看」合并成一块）：先列口味相同的片，规则不变：只在本片所在、未结束的专题里找，候选至少有一个相同口味，且在该专题还有未放映场次或场次待公布；每个相同口味 3 分，相同类型每个 1.5 分（最多算 2 个），同一单元加 1 分，同分时有待映场次的在前，最多 4 部。再用 `shared/recommend.js` `forFilm`（原「看完再看」的规则：同导演、同单元 / 同专题、趣味评分相近、类型、地区、年代，偏向没看过、还有场次、不和个人排片冲突的片）补上没列过的片，一共最多 6 部；一部口味相同的都没有时补满 4 部。每行写明理由（「同为 烧脑」或「同导演 · 同单元」）。说明写在「怎么匹配的」（网站）/ 列表下方（小程序），用大白话，不写分值。网站 `js/film-detail.js` `likeHTML`，小程序 `pages/film` `buildRecs`。
- 2026-12-10 首批覆盖 6 个在映专题；同日改为全部影片必填，并加入 `沉重` `浪漫` `黑色幽默` `节奏明快` 四个词，已有的 705 部影片全部补齐。2026-12-11 起每部片至少 2 个标签，原来只有 1 个的 360 部都补到 2 个，说明文字去掉了「AI」。开关只在未结束的专题显示，已结束专题的标签供以后的片单与推荐使用。

## 人物编号与导演页（2026-12-11）
- 为以后的导演个人页（影片页点导演名跳到这位导演在库里的全部作品）准备：`data/people.json` 给每位导演一个固定编号，一人一行，字段只有 `id`、`cn`（标准中文名）、`o`（外文名）、`alt`（其他译法，中外文都放这里）。影片资料里的 `dir` / `dirO` 原样保留，不改、不加字段；编号由 `shared/people.js` 按名字对上。
- 比对规则（`shared/people.js`）：多位导演用「 / 」「、」「，」「&」分开（「和」不是分隔符：袁和平、西川美和），中外文人数相同时按位置配对，对不上时只按中文名找；括号里的说明不算名字。中文名去掉间隔号、空格后比；外文名不分大小写、重音和姓名顺序（`Quentin DUPIEUX` = `Quentin Dupieux`）；没有 `dirO` 时用英文层 `en.json` 的 `dir`。中文名和外文名分别对到两个人时，取两个名字都有的那一位。
- 编号：外文名转成小写连字符（`ruben-ostlund`），没有外文名时用中文名算一个短码（`p-xxxxxxx`），重名加 `-2`。**编号一经发布不再改**，改标准名或补译名都不换编号；影片下架后人物也保留。
- 新导入影片后运行 `node tools/assign-people.js`（`--dry` 只看不写）：只新增人物和其他译法，已有人物的编号、标准名不动。它会列出「需要核对」的情况而不自动归并：外文名相同但两边中文名都像中日韩人名（拼音相同的两位华语导演），或中文名相同但外文名没有一个词相同。确认是同一人时，把多出来那条的写法加进原人物的 `alt`，删掉多出来的那条。
- `node tools/check-people.js`（由 `check-companion.js` 调用）：编号唯一、格式正确，两个人物不能中外文名都相同，片单里每位导演都能对上编号，已知的几位不同译名（基亚罗斯塔米有无间隔号、瓦尔达 / 安妮华达、杜皮约 / 杜皮尔、萨金塞夫 / 兹维亚金采夫、许鞍华两种英文名）对到同一人。PR 检查里找不到编号会报错；发布工作流设了 `PEOPLE_WARN_ONLY=1` 只提示，不拦发布。
- 2026-12-11 首次生成：751 位导演，853 处导演署名全部对上；5 位有不同写法已归并；38 位没有外文名，用短码。演员表暂不编号（只有前 3–6 位主演，绝大多数只出现一次）。
- 第二步网站导演页（2026-12-11）：`#person-<编号>`，页面代码在 `js/people.js`。影片页「导演介绍」卡片和「影片信息」的导演、联合导演名字对上编号后是链接（浅下划线，样子不变）；人物资料 `data/people.json` 第一次打开影片页时才加载，到了再把名字换成链接。导演页列出片库里这位导演（含联合导演）的全部影片，按年份新到旧，海报格子同「我的影院观影海报墙」，标出看过的和还有场次的；导演介绍优先取独立编审资料；其余从全部影片和短片中选择最充分的独立介绍，合作背景另行标注。英文版影片的 `dir` 换成英文，中文原名留在 `dirZh`（`js/i18n.js`），对编号仍按中文名。「你可能还会喜欢」的同导演在网站上同时按名字和编号比（`shared/recommend.js` 的 `ctx.directorIds`；第三步起小程序也传）。片目搜导演名本来就能搜到这位导演的片，没有另加入口。
- 第三步小程序导演页（2026-12-12）：新页面 `pages/person/person?id=<编号>`（主包），影片页「导演介绍」卡片和「影片信息」的导演、联合导演名字对上编号后可点，样子同网站（浅下划线）。人物表跟着数据走：`tools/build-scale.js` 把 `data/people.json` 作为 meta 里的 `['people', 表]` 一行打进 v3 数据页，`catalog-scale.js` 读到 `data.people`，本机缓存 `datacache.js` 一并保存；云函数原样转发 meta 行，不用重新部署。`miniprogram/utils/people.js` 是 `shared/people.js` 的副本（`check-people.js` 核对两份一致），比对逻辑在 `miniprogram/utils/directors.js`，与网站 `js/people.js` 相同。英文模式下 `utils/i18n.js` 把中文原名留在 `dirZh` / `dirOZh` / `coDirectorZh`，对编号仍按中文名。导演页内容同网站：片库里这位导演的影片按年份新到旧，海报格子同海报墙，标出看过的和下一场，底部导演介绍（优先独立编审、最佳个人资料索引及短片介绍；兼容旧版本的影片详情回退）；编号不存在时显示「找不到这位导演」。可以转发。旧缓存里没有人物表时会重新读一次数据，读不到人物表时名字只是普通文字。
- 导演照片统计（2026-12-12，只读）：`tools/audit-director-photos.js` 数一数导演里有多少位在维基数据 / 维基共享资源上有照片，先按影片的 IMDb 编号在维基数据对上导演（可信），没对上的再按名字找（只认职业是电影人、同名只有一位的，用前要人工核对），并列出照片授权。只在 GitHub Actions 里跑（`.github/workflows/director-photos.yml`，手动或改脚本时运行），不下载照片、不改数据。要不要给导演页加头像，看这份统计再定。
- 导演头像（2026-12-12）：导演页标题左边的圆形头像，网站（`js/people.js`）和小程序（`pages/person`）一样；没有照片时显示名字第一个字（`shared/people.js` 的 `initial`），有照片时名字下方一行小字署名「照片：作者 · 授权 · 维基共享资源」或其他公开来源 `site`（`photoCredit`，网站上点它打开来源页）。照片存在 `people/<编号>.jpg`，署名在 `data/people-photos.json`；网站和人物表一起读这个文件，小程序由 `tools/build-scale.js` 并进人物表的 `ph`。维基共享资源照片继续严格核对公开授权（公有领域、CC0、CC BY、CC BY-SA），其他公开来源（如 MUBI 等）须注明 `site` 与 `src`，统一成最宽 320 像素的渐进式 JPEG。认错人或照片不合适时，把编号加进 `data/people-photos.json` 的 `hide`。`check-people.js` 核对每张照片都有来源与署名。
- 导演独立履历库（`data/people-bios.json`，2026-12-12）：按导演编号存放深度个人介绍与履历（`{life, zh, en}`），网站导演页按需加载、小程序经 `tools/build-scale.js` 与 `cloudfunctions/getData/scale.js` 逐条写入 v3 `meta`（`['personBio', id, val]`，不撑爆单页上限）。导演页优先显示 `people-bios.json`，未收录时回退到该导演单独执导或联合执导影片的 `bio`（自动跳过短片合辑通用说明），解决联合导演与短片导演无介绍、单片简介过短的问题。`check-people.js` 核对编号合法、不含「处女作」且随 scale meta 下发。
- 自动更新（2026-12-12）：`.github/workflows/director-auto.yml`「Director pages auto update」在片库改动（`data/catalog.json`、`data/programmes/`、`data/i18n/en.json`、`data/people.json`、`data/people-photos.json`）合并进 main 后自动跑，每周一凌晨 3 点（北京时间）再补跑一次，也可手动运行。它先跑 `assign-people.js` 给新导演编号，再跑 `fetch-director-photos.js` 给还没有头像的导演取照片（不重取已有的），每一步都跑 `check-people.js`；取照片出错或检查不通过时丢掉照片改动，只留编号。有改动就由 github-actions[bot] 直接提交到 main，并触发「Publish website」重新发布；运行摘要列出新增编号、「需要核对」和跳过的照片。PR 里加片时应同步跑 `assign-people.js` 并为缺少头像的新导演补齐经目视核对的正方形头像（`people/<编号>.jpg` ≤320×320 渐进式 JPEG + `data/people-photos.json` 来源署名，见上文「导演头像」与 `AGENTS.md`），自动流程仅作补漏（且只查维基共享资源）。要全部重取照片时手动运行「Fetch director photos」并勾选全部重取。
- 头像裁切（2026-12-12）：维基共享资源的人像多是竖幅，圆形头像按中间裁会把头顶裁掉。`tools/crop-director-photos.py` 用 OpenCV 的人脸检测模型 YuNet（`tools/models/`，MIT 许可）找到最大的一张脸，把 `people/<编号>.jpg` 裁成正方形，脸的中心在从上往下约 42% 处，脸太小时适当放大（边长不小于 200 像素）；找不到脸时偏上裁。`data/people-photos.json` 里写上 `sq`（1 按脸，2 没找到脸）和新的宽高，`check-people.js` 核对每张头像都是正方形。两个取照片的工作流取完照片会紧接着裁；本地运行要先 `python3 -m pip install opencv-python-headless`。裁得不好的照片可以加进 `hide`。
- 编剧、主演、出镜的名字（2026-12-12）：影片信息里这几栏的名字是人物表里已有的人（目前都是导演）时也链到导演页，其余照常是文字；按名字对编号用 `shared/people.js` 的 `creditIds`（括号说明不算名字，一格写了几个人的不拆；英文版按 `writersZh` / `castZh` 里的中文写法对）。网站在 `js/people.js` 的 `creditNamesHTML`，小程序在 `utils/directors.js` 的 `creditLinks`。导演页在执导作品下面另列这个人做编剧、主演或出镜的影片（不含已列的执导作品），年份后注明担任什么。`check-people.js` 核对几个已知例子。
- 2026-12-12 导演独立履历：`data/people-bios.json` 以固定人物编号记录中英文独立编审资料（来源放 sources，不展示给用户），无需重复修改同导演的多部影片。部署时 `tools/build-people-profiles.js` 扫描全部影片及合辑短片，优先独立编审，其他取内容最充分的个人介绍；合拍资料明确标为合作创作背景，未核实履历留待补充。短片导演页同时列出片库收录的短片；`tools/build-scale.js` 生成网站按需加载的 `data/people-profiles.json`，小程序将同一索引随人物表下发。生成文件不需手工维护。
- 扩充头像：`tools/fetch-director-photos.js` 补扫合辑内短片的 IMDb；同名候选必须经影片 IMDb 或片名、年份、导演署名复核才可自动使用。人工核过人物的共享资源照片可登记在 `data/people-photo-reviewed.json`，运行时仍确认授权、文件格式、尺寸、署名；hide 列表优先，无合法来源的保持姓名首字，不用生成的脸或其他人的照片。手动 Fetch director photos 工作流的 extended 参数开启严格片名、年份交叉核验；自动更新使用 IMDb 和已经人工核对的文件，避免每次片库更新都对数百人重新搜索。
- 后续：演员页等演员表资料补全后再做。

## 影展影片介绍完整性（2026-12-08）

- 新影展导入时以前常常只写了剧情简介，导演介绍（`bio`）和创作背景（`st`）要等之后补资料的 PR 才补上，期间影片页是空的。现在 `node tools/check-intro.js`（由 `check-content.js` 调用，部署与 PR 检查都会跑）：**即将开始**的影展专题里，非活动、非合辑 / 联映的影片缺剧情简介、导演介绍（有导演时）或创作背景就报错；进行中的只提示；已结束、常设、院线专题不检查。`node tools/check-intro.js --list` 列出全部专题待补的影片。`tools/import-festival.js` 的诊断也会列出缺 `bio` / `st` 的新片。只用可核实的资料补写，查不到的不要编。
- 小程序影片页（`pages/film`）与网站一致：剧情简介、导演介绍、创作背景没有内容时整块不显示（`f.hasDir` 同网站 `has.dir`）；一项介绍都没有时显示「影片介绍整理中，排片与场次信息已可查看。」，长文还在加载时显示「影片介绍加载中…」。

## 全球首映资料（每部新片必备）

- 每部非活动影片使用 `worldPremiere: {status, date, festival, festivalEn, kind, checked}`。日期用 ISO `YYYY-MM-DD`；只证实年/月时保留 `YYYY` / `YYYY-MM`，状态为 `partial`，禁止补猜日。
- 全球首映指原作最早公开放映；不得用影片制作年份、入围影展、本地公映、亚洲/台湾/内地首映或修复版首映替代。非影展首映用 `kind: "theatrical"`。短片合辑用 `kind: "collection"`，不把合辑放映日当作每部短片的全球首映。
- `verified` / `partial` 记录须有 `checked` 核对日期，并在 `docs/world-premiere*.json` 的 `verifiedRecords` 中按影片 ID 记录证据。已公布的未来首映按官方公布首场登记；具体日期可能调整。
- 未证实用 `status: "pending"` 和 null 字段；尚未公布可用 `unannounced`；盲盒使用 `withheld`，不得反推泄露片名。普通未知与非影展首映分开显示。
- 影片资料表（网站及小程序）自动显示“全球首映时间 / 首映影展”；新导入影片即使未填也显示“待核实”。运行 `node tools/build-fallback.js` 自动补入缺失字段，`check-content.js` / 发布检查会阻止漏字段、非法日期、跨专题资料不一致或无证据的“已核实”资料。
- 小程序同步了资料表及已放映场次的一行“年份日期 / 时间 / 城市·影院·厅”。网站合并后发布；小程序页面代码仍需在微信开发者工具上传审核才能生效。

## 影片画幅（每部新片必备）

- 每部非活动影片必须包含 `aspectRatio: {status, ratios, note?, noteEn?, kind?, checked}`，是影片资料表的必备项。
- `ratios` 使用规范比例字符串数组（如 `["1.85:1"]`、`["2.39:1"]`、`["1.37:1"]`），IMAX 或多画幅影片按主画幅到扩展画幅列出（如 `["2.39:1", "1.90:1", "1.43:1"]`），可附 `note` / `noteEn` 双语补充说明（有 `note` 必须同时写 `noteEn` 且不含中文）。支持全部常见与特殊画幅（`1.33:1`、`1.37:1`、`1.43:1`、`1.50:1`、`1.66:1`、`1.78:1`、`1.85:1`、`1.90:1`、`2.00:1`、`2.20:1`、`2.35:1`、`2.39:1`、`2.55:1`、`2.76:1` 等，见 `shared/aspect-ratio.js`）。
- 页面显示为每个画幅一行「1.85:1（遮幅）」「2.39:1（宽银幕）」，括号里默认用 `shared/aspect-ratio.js` 的名称表（1.85＝遮幅，2.35/2.39/2.40＝宽银幕，不写「变形宽银幕」「遮幅宽银幕」）。多版本影片可加 `uses` / `usesEn`（与 `ratios` 一一对应的版本或影厅，英文不含中文），括号里改写版本，如《奥德赛》「1.43:1（IMAX 70mm 与双激光 IMAX）」「2.39:1（35mm 胶片与等高银幕影厅）」；`note` 只作内部备注，不在资料行显示。
- 仅使用可核实的公开片方/影展/技术资料库信息，不得猜测或编造画幅；`verified` / `partial` 须填写 `checked` 日期，并在 `docs/aspect-ratio-evidence.json` 的 `verifiedRecords` 中按影片 ID 记录核对来源（来源不展示在公开页面）。
- 盲盒影片用 `status: "withheld"`；短片合辑用 `status: "not-applicable", kind: "collection"`；片方尚未公布用 `status: "unannounced"`；暂未查证用 `status: "pending"`（页面显示「待核实」）。
- **新增影片自动检索**：`node tools/import-festival.js ... --write` 导入新片时会自动补齐 `aspectRatio` 字段并运行 `node tools/fetch-aspect-ratios.js --programme <专题id> --apply` 从公开影视技术资料库自动检索；也可随时手动运行 `node tools/fetch-aspect-ratios.js [--programme <id>] [--film <id>] [--apply]`（未自动命中的条目会生成 IMDb Technical / Blu-ray.com 等检索队列供人工核对，`tools/enrich-metadata.js` 亦包含待核实画幅队列）。
- 运行 `node tools/build-fallback.js` 会自动补入缺失字段并同步 `shared/aspect-ratio.js` 到 `miniprogram/utils/aspect-ratio.js`；`check-content.js`（内置 `check-aspect-ratios.js`）与 `check-companion.js` 会拦截漏字段、非法比例、缺少英文备注、无证据的已核实记录以及跨专题画幅不一致。
- 网站与小程序影片页同步展示「画幅 / Aspect ratio」；电影数据经 `getData` 云函数自动生效，小程序影片页代码需在微信开发者工具上传审核后生效。

## 结算项目与个人海报墙

- 影院观影结算可独立选择封面、统计、本期最爱、专题统计、印章墙、观影清单。品牌与二维码始终保留，不参与多选。省略 `sections` 的旧调用仍显示全部；取消项目时渲染与画布高度一起缩短，不留空白。选择仅保存在本机，不修改或同步观影记录。
- 「我的」在个人排片下一行提供「我的海报墙」：网页 `#poster-wall`，小程序 `pages/poster-wall/poster-wall`。仅收录已看过的非活动影片，一部一张海报，显示当前个人评分；按最近观影日期排列，点击进入影片页。
- 海报墙按视窗宽高比自动适配：竖屏每排 5 张、横屏每排 10 张，过渡尺寸为 5–10 张；网格始终填满可用宽度，只上下浏览，不横向滑动，也不再读取旧的手动列数。缺图时显示片名，不移除观影记录。
- 小程序页面、菜单与结算控制同步修改；这些页面代码需在微信开发者工具上传并提交审核后才能上线。

## 影片页专题标签与已放映记录

- 影片详情顶部最多展示两个专题及对应单元：进行中、即将开始优先于已结束；同优先级按最近日期排序（进行中/即将开始取开始日期，已结束取结束日期）。此限制只作用于顶部标签，不改变影片的全部专题归属、筛选或购票入口。
- 已放映场次单行显示年份日期、开场时间、城市·影院·影厅·该场所属专题，不再显示结束时间。窄屏缩小字号并允许整行横向查看，保留完整名称；网页和小程序一致。

## 趣味评分 V1

趣味字段 `fun` / `bore` 为独立 0–5，步长 0.5（可打半星，网页与小程序一致），0 不是未评；数据库为 numeric(2,1)，半星上线前须在 Supabase 重新执行 backend/taste-v1.sql（可重复执行，已有整数评分保留）；撤销与公开意愿带 `tasteAt` 字段时间戳。修改、合并或迁移观影记录时使用 shared/taste.js / shared/psync.js，保留 `r`、`v`、`f` 和排片键。社区只汇总有趣度与无聊度，私人 plans/档案不对社区公开。发版步骤、后端权限、测试与人工微信步骤见 docs/taste-v1-release.md。提交前增加运行 check-taste.js 及 check-taste-db.js。新增影片后：若生产库已执行最新 backend/taste-v1.sql（影片首次投票自动登记），无需操作；否则重新执行 backend/taste-films.sql。状态见 docs/taste-v1-release.md。

### 趣味评分的页面结构（2026-11-09）

- 影片页「我的观影」里只有一行趣味摘要（网页 `tasteRowHTML`，小程序 `.ts-row` / `tsRowModel`）：我的有趣/无聊分数 + 社区均分，点开是底部弹层（网页 `#ts-sheet`，桌面为居中对话框；小程序 `page-container`）。弹层在打分前提示本片趣味评分会自动计入社区。新打分后通过已连接的云端同步上传，历史私密评分不批量发布；可在同一弹层撤回本片社区评分。
- 四象限是「我的」里个人排片与我的海报墙之间的独立板块：网页 `#taste-map`（`tasteMapPage`），小程序 `pages/taste-map/taste-map`，样式沿用海报墙页标题与成长卡片；不再放在护照「成长」里。
- 不做短评：公开短评需要内容审核且个人主体小程序难以开放 UGC 评论；私人备注以后如有需要再单独评估。

### 影片页观影日记（2026-11-09）

- 看过后，「我的观影」是：标题 + 印章状态「已盖章 · N 次 ›」，下面一张卡片依次为「我的评分」（多次观影时标「最近一次」）、「趣味」、每一次观影、「＋ 再看一次」。卡片内每行左侧是统一的灰色小标签（网页 `.mrc` / `.mrc-k`，小程序 `.mrc` / `.mrc-k`）。未看过时卡片上方是整行「＋ 看过 · 盖章」按钮。
- 观影日记行（新→旧）显示日期、场次/版本；只有看过多次时才显示每次的分数与首刷/最近标记，避免和「我的评分」重复。
- 观影日记折叠：多于 3 次时默认只显示最近 3 次，下方一行「展开其余 N 次 ▾」/「收起较早的观影 ▴」切换（网页 `DY_SHOW` / `DY_OPEN` / `.dy-more` / `data-dy="toggle"`，小程序 `dyToggle` / `mine.dyFold`）；折叠只影响显示，行的 `data-i` 仍是原始序号，展开状态只存在本次页面内存里，刷新后恢复折叠。
- 点「已盖章」不再直接跳转，而是弹出小弹层（网页 `stOpen` / `#st-sheet` / `data-st-open`，小程序 film `stampMenu` 的 `wx.showActionSheet`）：「在护照中查看印章」＝原跳转（展开护照并翻到这部电影印章所在的册与页，印章做一次盖章动画；网页 `ppJump`，小程序 film `toStamp` → my `ppJump`，`app.globalData.openPassport` 传影片 id）；「取消印章 · 移出观影护照」＝二次确认后整部移出（与观影日记里的「移出观影护照」同一操作，`unstamp` / `W.remove`）。
- 网页里 `.mc`、`.lg-d` 已被其他样式占用，新类名用 `mrc-` / `dy-` 前缀。
- 点一行或「再看一次」打开底部编辑弹层（网页 `lgOpen` / `#lg-sheet`，沿用 `.ts-sheet` 样式；小程序 `lgOpen` + `page-container`）：观影日期、放映场次（从本片已放映场次中选，改日期会自动关联当天场次）、放映版本、这一次的评分；改动先存草稿，点「保存」才写入，关闭即放弃。底部「删除这一次」，只剩一次时为「移出观影护照」。
- 写入规则统一在 `shared/growth.js` 的 `setViews` / `putView` / `dropView`（小程序副本由 `node tools/build-fallback.js` 复制），保留趣味分、公开意愿等其他字段；数据结构（`v` 数组与顶层 d/r/k/f）不变。


## 院线片放映场次筛选

- 影片属于「院线」类专题（`kind: "院线"`，如 2026院线新片）且待映场次有 2 个以上日期或影院时，影片页「放映场次」上方出现与片目同款的筛选条：「放映日期」「影院」两格（只有一种维度时一格），点开是可搜索、多选的弹层（日期行显示当天场次与时间，影院多城市时带城市名）。格子里显示「11/11 周三 等 2 天」；筛选后下方显示「已筛选 2 / 7 场 · 清除」。只影响本页显示，不保存，换一部影片即清空。
- 网站 `showFilterHTML` / `showfRows`（弹层沿用 `openScheduleSelector`，scope `showf`）/ `FSF`；小程序 `pages/film` 的 `sf`、`sfOpen` / `sfPick` / `sfClose`（`sel-*` 弹层）。影展专题影片不显示。

## 影片页场次折叠（2026-12-04，网站与小程序）

- 影片页「放映场次」（筛选后）多于 4 场时只显示时间最近的 3 场，下面一条虚线票边的「展开其余 N 场 · 12/5–12/7」按钮，点开后变成「收起 · 只看最近 3 场」。不足 5 场时不折叠，避免只藏一两场。适用所有影片，院线新片最常见。
- 网站 `js/film-detail.js` 的 `SH_FOLD` / `SH_SHOW` / `showFoldHTML`（按钮 `aria-expanded` + `aria-controls="fd-showmore"`，折叠部分用 `hidden`；展开状态记在 `FSF.open`，换一部影片清零；收起时按钮若已滚出屏幕就滚回来），样式 `.fd-shfold`（`app.css`）。小程序 `pages/film` 的 `shMore` / `shToggle`（`.sh-fold`）。测试 `tools/check-show-fold.js`（随 check-companion 运行）。小程序页面代码改动需在微信开发者工具上传新版本并提交审核。

## 影展总结画布引擎（2026-12-13 起两端共用）

- 影展总结的 3:4 组图、1:1、9:16 与连续长图全部画在 `shared/festival-print.js`（只依赖 2d 画布接口）。网站由 `index.html` 加载（全局 `SparrowFestivalPrint`），`js/festival-print.js` 只在它上面加网站专用的导出（组图 ZIP、单张 JPEG），对外仍叫 `FestivalPrint`。小程序的 `packages/festival/print.js` 由 `node tools/build-fallback.js` 复制生成，**不要直接改**。
- 以前两份各 1100 多行手工同步，已经出现过一端改了另一端漏改。`tools/check-festival-studio.js` 会检查小程序那份是不是最新副本、网站 `FestivalPrint` 是否齐全，以及 `js/festival-print.js` 有没有又塞进绘图代码。
- 改了 `shared/festival-print.js`：把 `index.html` 和 `sw.js` 里它的 `?v=` 一起加 1，运行 `build-fallback.js`，小程序要上传新版本。

## 影片 / 专题分享海报

- 影片页（网页「分享海报」、小程序「生成分享海报」）和专题页（「分享海报」）生成一张分享图：影片＝海报 + 片名、版本、英文名、导演/年份/地区/片长、所属专题 + 最近 3 场；专题＝头图 + 名称、档期城市、统计（全为 0 时不显示）、简介（最多 5 行）+ 即将放映的 5 张海报。页脚深色通栏放二维码。
- 版式代码 `shared/share-poster.js`（网站直接加载；`node tools/build-fallback.js` 复制成 `miniprogram/utils/share-poster.js`，不要直接改小程序那份），测试 `tools/check-share-poster.js`（随 check-companion 运行）。
- 小程序：`utils/share-make.js` 调 `wxacode` 云函数（`wxacode.getUnlimited`，scene＝影片/专题 id 前 32 个字符，`checkPath:false`），生成该页面专属小程序码并缓存到云存储与数据库集合 `wxacode`；失败时退回通用小程序码。扫码进入时页面用 `fromScene` 按 scene（必要时前缀匹配）找到影片/专题。生成后用 `wx.showShareImageMenu` 直接发给朋友或保存。小程序码按当前版本生成（`wx.getAccountInfoSync().miniProgram.envVersion` 传给云函数的 `env`）：正式版的码打开正式版，体验版 / 开发版的码打开对应版本，缓存键含版本。注意：正式版里还没有扫码解析代码之前，正式版码扫进去会落到旧逻辑（找不到影片 / 默认专题）。影片页顶部（标签下方）有「分享影片」「分享海报」两个按钮，与网页一致。`wxacode` 云函数新增或改动后需在开发者工具上传部署（含 config.json 的 openapi 权限）。
- 网站：页脚二维码是该页的分享链接（`s/f|p/<id>.html`），结果用 `showImageSheet` 保存。

## 海报墙筛选

- 海报墙使用与片目一致的三栏检索条：专题（可搜索，单选）、海报墙（年度/季度/月度）、观影时间，三项都是单选，选完即关闭弹层。网页和小程序同步；跨专题影片按完整归属匹配且只展示一次。
- 导出标题二选一（`shared/library.js` 的 `posterTitle` / `posterPeriodLabel`）：选了专题＝「我的{专题}海报墙」（有护照持有人名则用名字），副标题「影院观影 · 2026年」；全部专题＝「2026年11月影院观影海报墙」（年 / 第N季度 / 月），副标题「我的观影护照」。观影时间显示为「2026年」「2026年第四季度」「2026年11月」。
- 导出前可勾选「导出时显示评分」（网页 `#pw-score` / 本机 `sparrow-pw-score`，小程序 `toggleScore` / `sk-pw-score`，默认勾选）；不勾选时 `shared/recap.js` 收到 `posterScores:false`，海报下不画星级和「未评分」，行高同步缩短。
- 导出必须使用当前专题及时间交集，副标题注明专题；无结果时禁用导出，不修改记录和评分。海报下方使用五星（十分制、支持半星），不绘制数字分数；未评分保留文字提示。双端共用 shared/recap.js。
- check-companion.js 包含 check-poster-filters.js，验证搜索、多选、跨专题归属及筛选导出。

## 海报墙「放映」视图（2026-11-25，网站与小程序）

- 海报墙右上角「网格 / 放映」切换（本机 `sparrow-pw-view`，默认网格）。「放映」是同一个 3D 圆环的两种距离：近看＝档案（正面一张最大，两侧沿弧线后退转开；左右拖动转圈，松手吸附到最近一张；左侧 / 手机顶部资料栏显示片名、版本、导演 / 年份 / 地区、我的评分、观影日期与影院、看过几次），点正面海报进影片页，点侧面的转到正面；拉远＝放映环（「全景」按钮或双指捏合，整圈可见、带惯性随手转；点任意一张推近回到档案）。
- 圈上最多 36 个位置（`PW_RING_MAX`）；影片更多时转到背后的位置换成后面的影片，可以一直转下去。每个位置的位置与朝向在弧形与圆环之间按镜头距离插值（`pwrApply`），只改 transform / opacity。竖向滑动照常滚动页面；系统「减少动态效果」时没有惯性和推拉动画。用当前专题 / 观影时间筛选结果，导出长图不变。
- 网站：`js/my.js`（`pwRingHTML` / `pwrMount` / `pwrLayout` / `pwrApply` / `pwrBind`），样式在 `app.css` 末尾。
- 小程序：分包页 `packages/collect/poster-wall`，切换存 `sk-pw-view`。跟手、吸附、惯性、远近推拉都在 `ring.wxs`（视图层逐帧 `setStyle`，拖动不经过 setData），规则与网站一致，改一边要同步另一边；圈上最多 24 个位置（`RING_MAX`），每个位置只有一个面，转到背面的海报在侧对镜头时整张翻过来朝向镜头。页面只在正面那张变化时（wxs 调 `ringFront`）更新资料栏和换片；`ringFar` / `ringOpen` 是远近切换和点正面海报。没有「减少动态效果」设置。
- 测试 `tools/check-poster-ring.js`（随 check-companion 运行）：在 Node 里用假组件跑 ring.wxs 的拖动、吸附、竖滑放行、点侧面 / 正面、按钮、全景与捏合，以及页面的资料栏、24 位换片和视图切换。

## 分享进入的「主页」提示（小程序）

- 从分享卡片或海报小程序码直接打开影片页 / 专题页时（页面栈只有一页，微信左上角显示「主页」按钮），顶部弹出深色轻提示「更多影片与排片 · 点左上角「主页」查看」，箭头指向主页按钮。点提示直接回首页，点 × 关闭后不再出现；8 秒自动消失，每次启动最多一次，累计最多 3 次（本机 `sk-hometip`）。代码 `miniprogram/utils/hometip.js`，样式在 `app.wxss` 的 `.home-tip`。

## 「添加到我的小程序」提示（小程序，2026-12-11）

- 排片首页右上角的深色轻提示（和「主页」提示同款），箭头用 px 对准微信胶囊左半边的「···」（`wx.getMenuButtonBoundingClientRect`），文案「添加到「我的小程序」 / 点右上角「···」添加，下次在微信首页下拉就能打开」。代码 `miniprogram/utils/addtip.js`，样式在 `app.wxss` 的 `.add-tip`，测试 `tools/check-addtip-mp.js`（随 check-companion 运行）。
- 规则：第一次启动不提示（第 2 次启动起），进入首页约 1.5 秒后出现、10 秒自动消失；每次启动最多一次，累计最多 3 次，两次至少隔 3 天；点气泡只收起这一次，点 × 以后不再出现；电脑版微信、本次启动已弹过「主页」提示时不出现。
- 已添加的不提示：基础库 2.29.1 起用 `wx.checkIsAddedToMyMiniProgram`；`app.js` 的 `onShow` 遇到场景 1103 / 1104（我的小程序列表、下拉栏）、1257（电脑版我的小程序）、1023（安卓桌面图标）也记为已添加。本机记录 `sk-addtip`。
- 中文文案可在 `data/config.json` 的 `tips.addmine` 改（两行：标题、说明），不用重新上传；英文文案写在 addtip.js。

## 生成我的电影趣味图谱（长图）

- 「我的电影趣味图谱」页（「我的」菜单与影片页趣味弹层底部的青色胶囊入口；网页 `#taste-map` 的 `makeTasteReport`，小程序 `pages/taste-map` 的 `makeReport`）有「生成我的趣味图谱」按钮：至少 3 部影片两项趣味都打过分才可用。长图标题「{持有人}的电影趣味图谱」，依次为：专属称号 + 趣味代码胶囊 + 金句 + 标签、趣味四维度条形图、人格解读（隐藏技能 / 观影雷区 / 灵魂搭子 / 下一步）、四象限图、四项统计、数据解读、代表作、虚线提醒框（图谱会随每年观影变化，含生成日期与影片数）、页脚「扫码生成你的电影趣味图谱」（`shared/recap.js` 的 `footer` 支持 `footHead` / `footLine` 覆盖文案）。
- 命名与分析在本机按规则 + 模板组合即时生成，不调用 AI、不上传数据：`shared/taste-report.js`（小程序副本由 `node tools/build-fallback.js` 复制）。参考 MBTI / 性格色彩的四维度写法：有趣门槛 H 易燃 / C 挑剔、耐闷力 P 耐心 / R 节奏、两极度 X 两极 / B 平衡、评价方式 F 感受 / J 鉴赏，组成 16 种趣味人格（四个家族：沉浸系 / 心跳系 / 静观系 / 锋利系），每种有名称、金句、3 个标签、隐藏技能、观影雷区、下一步，灵魂搭子为前两维互补的类型。专属称号＝形容词（有趣/无聊均分 16 格 × 6）+ 偏好（类型 / 地区 / 年代）+ 人格名，约 5.8 万种；数据解读每段多种句式并代入数字与片名。同样的评分得到同样的结果。测试 `tools/check-taste-report.js`（随 check-companion 运行）。
- 年份与版图（2026-11-10）：生成按钮左侧有「观影年份」单选（全部年份 / 各年份，按观影日期；网页 scope `tyear` / `tasteYear`，小程序 `picker` / `setYear`）。选了年份时标题为「{持有人}的2026电影趣味图谱」，若上一年也有 ≥3 部，人格解读首行显示「变化轨迹」（上一年代码 → 今年代码）。统计下方新增片单版图：最常看的导演（≥2 部）、年代跨度、国家和地区数，并写入数据解读；导演 / 年代 / 国家直接读影片资料，片库扩大后自动丰富，不需要每年更新词库。四维度计算中每部影片权重相同，四象限同一位置的多部影片各自计入（圆点大小只是显示）。
- 算法 v2（2026-11-10）：① 权重——每部影片 1 份，重看过的每多看一次 +0.5、最多 2 份（`validRows` 的 `w`），均值、起伏、相关都按权重算；四象限圆圈面积按「该位置权重 ÷ 最大一组」等比缩放，图上金色十字是加权重心。② 倾向强度按样本量收缩（`conf = W/(W+4)`），几部电影不会给出 99% 的结论；页眉显示画像清晰度（预告片 / 标清 / 高清 / 2K / 4K / IMAX，对应 <10 / 10 / 30 / 100 / 300 / 1000 部）。③ 评价方式 F/J 改为看星级（折半）与有趣度的差距，先扣掉整体偏严或偏松的习惯。④ 称号用稳定种子（最早看的三部），多打一部同档评分不会换形容词；偏好新增国家与「某导演派」，随片库自动增长。⑤ 内容：每型两句金句、家族色彩（松石绿 / 琥珀橙 / 深海蓝 / 酒红）、近邻人格（最弱一维 <56% 时提示差几个点会变成哪一型）、按数据生成的第三个标签（重看党 / 阅片过百 / 某导演常客 / 环球观众 / 穿越年代 / 某类型胃）、「最常给出的评价」。
- 专题图谱（2026-11-10）：生成按钮上方是与片目、海报墙同款的两栏筛选条「专题 | 年份」（下方小字说明二选一，再下面是整行「生成我的趣味图谱」按钮）；「专题」单选，只列出有趣味评分的专题；与年份二选一（选一个会清掉另一个；网页 `tasteProg` / scope `tprog` / `tasteScope()`，小程序 `setProg` / `scope()`）。`analyze` 收到 `programme`（专题名）+ `inProg`（判断影片归属，用 `shared/library.js` 的 `inProgramme`，含跨专题场次）时只算该专题，标题为「{持有人}的2026金鸡影展趣味图谱」，人格解读首行「平时的你」对比全部影片的人格，提醒框换成专题版。专题内同样至少 3 部。
- 小程序界面不出现 AI 相关字样（2026-12-11）：趣味图谱页的评语卡叫「我的影展人格解读」，没选专题时提示可在上方「专题」里选一个影展专题；分享图由 `shared/taste-portrait.js` 的 `drawCard(c, p, {plain: true})` 画，标题写「影展人格解读」，注脚写「基于个人观影记录生成」，不写模型名。票根详情页的「AI 识票」叫「增强识票」。网站界面暂时保留原来的叫法；使用指南（`data/guide.json`）两边共用，按小程序的叫法写。新加给用户看的文字（按钮、提示、说明、报错）也照此处理。

## 购票码按专题自动隐藏（2026-11-18）

- 影片页的购票码（影片自带的 + 所属各专题的）按专题分开判断：专题已结束或影片已下映不显示；影展专题里本片在该专题还有未散场的场次，或该专题还没录入本片场次（场次待公布），才显示；该专题的场次全部放完就隐藏，之后补了加场会自动重新出现。院线专题不录全部场次，看本片任一场未散场或尚无场次。
- 跨影展影片只剩一张购票码时，仍在「BOOK YOUR SEAT」后标出影展名。网站 `ticketLive(f, p)` / `ticketHTML`，小程序 `pages/film` 的 `tkLive`。

## 已下映影片（`ended`）

- **院线片自动下映（2026-11-23）**：出现在院线专题（`kind: "院线"`）里的影片——本籍或经 `members` / `sections` 挂进来的都算——`release` 里的上映日期已过、又没有待映场次时，自动按 `ended: true` 处理（另带 `endedAuto: 1`），不用再手写：录入过的场次已全部放完就马上算；一场都没录过的，上映满 30 天才算。没写「YYYY年M月D日」的不处理，之后补了新场次会自动回到即将放映。网站 `js/core.js` 的 `autoEnded`（`loadData` 里标记），小程序 `utils/util.js` 的 `markAutoEnded`（`app.js` 每次换数据时调用，复制影片对象后标记）；天数常量 `RUN_DAYS`，两端一致。
- **院线专题里的已结束（2026-11-24）**：挂进院线专题的影展影片，上映日已过、院线专题里没有待映场次时，即使影展还有未放映的场次，也在院线专题页和片目的院线分组里归入「已结束」，同时不显示院线购票码（标记 `cinEnded: 1`，不是全局 `ended`）。影片页、影展专题照常显示影展场次。院线专题以外一场都没录过的影片仍按上面 30 天的规则。网站 `js/core.js` 的 `cinemaEnded` / `endedIn`，小程序 `utils/util.js` 的 `markAutoEnded`（同一处计算）/ `endedIn`。补录院线场次后会自动回到即将放映。
- 影片对象可加 `"ended": true`：表示本片院线放映已结束，但网站没有录入具体场次。专题页放入「已结束」，片目放入「已放映」，影片页显示「已下映」，不编造场次。`release` 须写成「YYYY年M月D日 …」以便排序。网站 `progFilmGroups` / `isLiveIn` 与小程序 `pages/programme`、`pages/films`、`pages/film` 同步实现。

## 首页默认城市、影片页顺序与「我的」分组（2026-11-16）

- 首页仍以甘特图（时间轴）为默认视图。**2026-12-01 起排片页默认显示全部城市**，不再自动只看所在城市，也没有「默认只看所在城市 · 杭州　看全部城市 ›」提示；点了「定位」后，定位城市的影院排在甘特图最左、场次排在前面（`venueRank` / 小程序 `utils/util.js` 的 `index`），片目与专题页同样把定位城市的专题排前（`localProg`）。没有定位时影院按「杭州 → 目录顺序」排列。
- 手动选择城市（含「全部城市」）记在本机：网站 `sparrow-city-pref`，小程序 `sk-city-pref`，下次打开沿用。「重置筛选」清除该记录并回到默认城市。
- 网站 `cityDefault`（只读取手动选择）/ `cityManual`，小程序 `pages/schedule` 同名方法。
- 影片页侧栏顺序：放映场次 → 购票 → 我的观影 → 各家评分与外链 → 内容提示 → 映后 → 伴手礼 → 影片信息（网站 `detail`，小程序 `pages/film/film.wxml`）。小程序影片页宽 ≥600px（横屏手机、折叠屏、iPad）同样分两栏（2026-12-09）：`.wrap.fd-body` 里 `.fd-side`（以上各块与收录短片）和 `.fd-main`（介绍长文、看完再看、上下篇），两栏都随页面滚动、不吸顶（手机横屏只有约 280px 高）；竖屏这两层没有样式。给影片页加新板块时放进对应的一栏。
- 「我的」页分三段：观影护照卡（默认展开）→「我的电影」（个人排片、观影结算、趣味图谱、海报墙、导出与分享）→「设置与帮助」（云端同步、外观、添加到手机、小程序、使用指南、反馈、友情链接）。小程序没有「导出与分享」「添加到手机」「小程序」三行。

## 精简启动数据与影片详情按需加载（2026-11-16，网站）

- 部署时 `node tools/build-lite.js` 生成两个文件（已在 `.gitignore`，不要提交）：`data/version.json`（catalog 与各专题文件内容的哈希）和 `data/lite.json`（全部专题的影片与场次，去掉只在影片详情页显示的长文字段）。
- 网页启动只读 `version.json` + `catalog.json` + `cities.json` + `lite.json`；每分钟的自动更新只读 `version.json`，版本没变就不下载任何数据。
- 长文字段（`syn`、`bio`、`st`、`parts`、`contentReview`、`contentNote`、`editorial`、`highlights`）在打开影片页时由 `ensureFull` 读取该片所在的 `data/programmes/<专题id>.json` 补全；补全前影片页先显示场次、评分等，介绍区显示「影片介绍加载中…」。
- 精简数据里的影片带 `_lite` 标记。**在影片详情页以外的地方不要读上面这些长文字段**；确实需要时先 `await ensureFull(f)`。新增只在详情页用的长字段时，同时加进 `tools/build-lite.js` 的 `DETAIL` 和 `index.html` 的 `LITE_DETAIL`。
- 没有这两个文件（本地直接预览、未跑脚本）或读取失败时，网页自动退回原来的整份加载。数据文件的编辑方式、小程序 getData 云函数读取的文件都没有变化。

## 片目渐进渲染（2026-11-16）

- 网站片目页不再一次画出全部影片卡片：每个列表先画前 12 张（`FL_FIRST`），滚动到附近再每次补 24 张（`FL_STEP`，`IntersectionObserver`，提前 1200px）；收起的专题、「本专题已放映」「往期专题」展开时才画。代码在 `lazyFlist` / `flGrow` / `flObserve`。
- 每个列表已画到多少张记在 `flShown`，从影片页返回片目时原样恢复，滚动位置不变；搜索词或筛选变化时清零。不支持 `IntersectionObserver` 的浏览器一次画完。
- 片目里新增列表时用 `lazyFlist(key, [[影片, 下一场或null], …], 是否默认可见)`，不要直接拼 `.flist`。
- 小程序片目页横屏（2026-12-09）：每个影片列表包在 `.flist` 里，宽 ≥600px（横屏手机、折叠屏、iPad）两列、≥1100px 三列，与网站 `.flist` 一致；竖屏仍是单列。
- 小程序片目页（2026-12-06 起）：每个专题列表先给 48 部，列表末尾的「继续显示（N）」进入视野（`createIntersectionObserver`）或被点击时再加 48 部（`windowRows` / `moreRows` / `watchMore`）；进行中 / 即将开始的专题全部显示，搜索时命中的往期专题每次 6 个。不要再改回「上一页 / 下一页」翻页（用户选定与网站一致的滚动加载）。
- 大片库性能（2026-12-06）：网站 `nextShow` 用按影片分组的场次表（`showsByFilm`），`progShows` 用按专题分组的场次表，`shared/tz.js` 的 `zonedMs` 按参数缓存；7,200 部影片时片目从约 2.9 秒降到约 0.3 秒（桌面）。新写的逐部影片逻辑请用这些表，不要在循环里 `SH.filter` / `SH.find`。
- 小程序片目页：收起的专题、「本专题已放映」「往期专题」不再把影片行放进 `setData`，完整行留在 `this._rows`，展开时再补（`toggleSec` / `toggleGone`；往期专题只发选中书脊的片单，搜索或「我的」筛选时才整份列出）；「本专题已放映」的数量用 `goneN`。展开中的专题仍一次给全。

## 网站代码文件（2026-11-18 起按功能拆分）

- 主样式在根目录 `app.css`；主脚本按功能拆在 `js/` 下，`index.html` 里 `<!-- app-js:start -->` 到 `<!-- app-js:end -->` 之间按顺序逐个加载：

  | 文件 | 内容 |
  |---|---|
  | `js/i18n.js` | 中英文切换、界面词典、带数字的英文句式 `PATS` |
  | `js/core.js` | 数据全局变量（`F` / `SH` / `VN` / `PG`）、城市筛选、专题状态、海报与缩略图（`pst` / `pimg`）、转义与格式化、品牌 |
  | `js/schedule.js` | 排片首页：甘特图、日期条、筛选弹层、列表视图、今日我的排片 |
  | `js/films.js` | 片目：筛选、分组折叠、渐进渲染 |
  | `js/film-detail.js` | 影片详情页：荣誉、外链、评分、放映场次与筛选、购票码 |
  | `js/programmes.js` | 专题页、影展活动、关于 |
  | `js/plan-store.js` | 个人排片的本机存储（`style-kaleidoscope-plan-v1`） |
  | `js/stats.js` | 匿名使用统计与 `#stats` |
  | `js/plan.js` | 个人排片：场次变更提醒、专题筛选、冲突与间隔、日程行 |
  | `js/install.js` | 添加到手机 |
  | `js/passport.js` | 观影护照：看过 / 想看 / 评分 / 观影日记 / 印章 / 翻页 / 成长 |
  | `js/sync.js` | 云端同步、扫码连接、趣味评分社区、档案备份 |
  | `js/my.js` | 「我的」页：观影结算、反馈、外观、菜单、趣味图谱、海报墙 |
  | `js/share-export.js` | 个人排片页、分享链接与对排片、导出长图 / 日历 / 分享海报 |
  | `js/router.js` | 路由、数据加载与自动更新、定位、启动（必须最后加载） |

- 这些都是普通脚本（不是 ES module），共用全局作用域，和拆分前的单文件一样；拆分只是按原顺序切开，没有改写或调换代码。**顶层立即执行的代码不能调用排在后面文件里才定义的函数**（单文件里函数声明会提升，拆开后不会）；放在事件回调、`boot()` 里调用不受影响。新功能放进对应文件，跨端共用的纯逻辑继续放 `shared/`。
- 部署时 `node tools/build-assets.js` 按同样顺序把 `js/*.js` 合并成一个 `app.js`（生成物，已在 `.gitignore`，不要提交），并把 `index.html` 的这一段换成 `<script src="app.js?v=内容哈希">`；`app.css` 也加哈希。service worker 对带哈希的文件缓存优先，本地预览逐个加载 `js/*.js` 时网络优先，所以改脚本**不需要**升级 `sw.js` 的缓存名。部署时 `build-assets.js` 还会把代码哈希写进 `sw.js` 的 `BUILD`：代码一变 `sw.js` 就变，已装到桌面的 App（iOS 常从后台恢复、不重新打开页面）会装上新 service worker，并在页面切到后台时（或后台冻结没刷成、下次切回前台时）自动刷新（`js/install.js` 的 `controllerchange` + `visibilitychange`），不会一直跑旧代码（2026-11-26：桌面 App 里影院地图修复不生效就是这个原因）。**不要改回新 service worker 一接管就 `location.reload()`**：用户刚打开或正在点的时候会突然整页重载、再等一遍「正在载入排片」（2026-11-30 修复）。
- 检查脚本需要「整页源码」时用 `require('./web-source').read()`（把 `app.css` 和全部 `js/*.js` 按原位置内嵌回 `index.html`），只要主脚本用 `appJS()`。新写检查脚本时不要直接读某一个 js 文件找函数。
- 本文档其他小节里说的「`index.html` / `app.js` 里的某函数」，现在在对应的 `js/*.js` 里（可用编辑器全局搜索函数名）。

## 想看（2026-11-16）

- 影片页「我的观影」在未看过时有两个按钮：「☆ 想看」和「＋ 看过 · 盖章」。盖章后自动不再算想看（记录保留，取消盖章后恢复）。
- 存储：网站 localStorage `sparrow-want-v1`，小程序 storage `sk-want-v1`，格式 `{影片id:{t}|{del:1,t}}`。随个人档案云端同步：`shared/psync.js` 的 `want` 字段，逐项取较新者。**`psync` 与 `plan` 云函数里的 `psync.js` 副本需要重新部署**，否则小程序同步时会丢掉这个字段（逐项合并不会删除别处的记录，但想看在小程序和网站之间不会互通）。
- 新场次：想看的影片出现本机没见过的待映场次时，片目卡片标「新场次」，「我的 → 想看清单」显示「N 部有新场次」。已见过的场次键只存在本机（网站 `sparrow-want-seen-v1`，小程序 `sk-want-seen-v1`）；标想看和打开影片页时更新。
- 入口：片目「我的」筛选新增「想看」（`shared/library.js` 的 `status().wanted` / `category === 'want'`）；「我的 → 我的电影」新增「想看清单」，点开即片目按想看筛选。网站 `isWant` / `setWant` / `wantNew` / `wantStats`，小程序 `utils/want.js`。

## 场次变更提醒（2026-11-16）

- 背景：场次键由日期、时间、影院、影厅组成，排片数据里改了时间或影厅，旧键就找不到了。原来网站在读取个人排片时会把这类键静默丢掉，小程序则一直留着但不显示，用户都不知道。
- 现在两端都在本机记下每个已选场次的影片与原定时间（网站 `sparrow-plan-memo-v1`，小程序 `sk-plan-memo-v1`，`{场次键:{f,d,t,v,h,at}}`），加入场次和取到新数据时更新；数据里已不存在的键保留原记录。
- 已选但最新排片里找不到、原定开场在 6 小时内或之后的场次，在个人排片页顶部列为「N 场排片有变动」：同一部影片还有别的待映场次时，按「同一天 > 同影院 > 时间最接近」给出两场一键替换；没有就提示「暂时没有其他待映场次」。「知道了」移除提醒。「我的 → 个人排片」那一行也显示「N 场排片有变动 · …」。
- 网站：读取时把这类键移到 `sparrow-plan-gone-v1`（原定时间过去一天或键重新出现时自动清除），代码 `planTrack` / `planGoneHTML` / `planAlts`。小程序：键仍留在 `sk-plan-v1` 里，「知道了」即移出个人排片，代码 `utils/planchange.js`（`app.js` 在排片变化和取到云端数据时调用 `track`）。
- 已经开场的场次从数据里删掉不会提醒。只有本机记过的场次才能识别：从另一台设备同步过来、本机从没见过的场次改了时间，不会提醒。
- 维护数据时，**改已公布场次的时间或影厅时保留第 6 位场次编号**，提醒和自动迁移会自动出现（见文末「稳定场次编号与场次变更记录」）；本节的本机记忆办法只在变更记录里查不到时兜底。

## 整理排片（2026-12-02，网站与小程序）

- 个人排片页原来的「清空排片 / 清空」改为「整理排片」：只作用于当前筛选的专题（筛选「全部专题」时作用于全部，并顺带清掉排片数据里已找不到的旧场次键）。两个动作：「移出已散场的 N 场」「移出这个范围的全部 N 场 / 清空全部 N 场」；完成后 6 秒内可撤销（网站轻提示带「撤销」按钮：`toast(文字, 毫秒, {label, fn})`；小程序页面底部 `.undo-bar`）。
- **小程序宽屏 / 折叠屏（2026-12-09）**：宽 ≥600px（横屏手机、折叠屏内屏、iPad）时，个人排片 `pages/plan` 分两栏：`.pl-body.two` 里 `.pl-side`（变动提醒、统计、专题、工具、整理提醒、冲突）和 `.pl-main`（已散场折叠、按天日程、说明），没有排片时不分栏；朋友分享的排片 `pages/share` 左栏横幅与对排片（接龙时为成员与加入）、右栏场次（`.sh-body` / `.sh-side` / `.sh-main`）；档案详情 `archive-detail` 左栏扉页、对照与操作按钮、右栏按天日程（`.ad-body` / `.ad-side` / `.ad-foot` / `.ad-main`）；活动页 `.ev-g` 卡片两列（≥1100px 三列）；使用指南每章条目两列。都不吸顶，竖屏这些容器没有样式。给这些页面加新板块时放进对应的一栏。
- 网站 `js/plan.js` 的 `tidyOpen` / `tidyKeys` / `tidyRun`（沿用 `.ts-sheet` 弹层）；小程序 `pages/plan` 的 `clear`（`wx.showActionSheet`）/ `tidyRun` / `tidyUndo`，`utils/plan.js` 新增 `removeMany`。移出的场次照常取消开场提醒；撤销只把场次加回排片，已取消的订阅提醒需要在个人排片页重新开启。测试 `tools/check-plan-tidy.js`（随 check-companion 运行）。
- 整理面板现在默认「收进档案」，直接删除收在「更多」里，见下一节「排片档案馆」。

## 排片档案馆（2026-12-02，网站与小程序）

- **当前排片不变**：`style-kaleidoscope-plan-v1` / `sk-plan-v1` 的格式、场次键、分享链接都没动。档案另存：网站 `sparrow-plan-archive-v1`，小程序 `sk-plan-archive-v1`；整理提醒的「稍后」记在 `sparrow-plan-tidy-dismiss-v1` / `sk-plan-tidy-dismiss-v1`（不同步）。
- **数据**：`{档案id: {kind:'archive'|'snapshot', title, note, progs, range, films:{影片id:[片名,版本,片长]}, snap:{场次键:[影片id,年份,影院id,影厅id]}, out:{场次键:时间}, skip:{场次键:1}, stats, at, t} | {del:1,t}}`。档案 id 独立（`a` + 时间 + 随机），同一专题可以有多份；院线按月归档也不会互相覆盖。快照只存影片 id、年份、影院与影厅 id，片名 / 版本按影片存一份，影院影厅名称运行时查目录。看过与否不存，每次从观影护照算（同一场次键，或同一天看过这部影片）。
- **同步与防回流**：个人档案新增 `arch`（`shared/psync.js` 的 `cleanArch` / `mergeArch`，逐个档案取较新）。个人排片仍是整份取较新，所以旧设备后来改过排片时它那份会胜出；**合并后的排片会去掉所有档案 `out` 里的场次键**（`filterPicks`），客户端应用云端档案时也先合并档案、再过滤一次（旧版 `psync` 云函数不认识 `arch`，会把它丢掉）。在本机把档案里的场次重新加进排片（排片表、影片页、恢复）时，`saveSelection` / 小程序 `plan.save` 会把它从 `out` 里去掉（`release`），不然下次同步又会被过滤掉。**`psync` 与 `plan` 云函数需要重新部署**（带上新的 `psync.js`）。
- **规则**：`shared/plan-archive.js`（网站 `window.SparrowArchive`；小程序 `utils/plan-archive.js` 由 `node tools/build-fallback.js` 复制）：`make`（快照 + 统计：场次、天数、影院、时长、单日最多、最短转场、最晚散场、按天热力条）、`list` / `byYear`、`rowsOf` / `tally`、`planRestore`（可加回 / 已改期换新场次 / 已在排片 / 已散场 / 已取消）、`release`、`reminders`（影展全部散场；院线 / 常设专题上个月已散场 ≥5 场；「稍后」3 天内不再出现，同一提醒最多两次）、`SNAP_MAX`（同一专题 5 份快照，满了替换最早的一份）。
- **网站**（`js/archive.js`）：个人排片顶部整理提醒（`archRemindHTML`），已散场场次收成一行（`archPlanRowsHTML`，按专题各有「收进档案」），整理面板（`tidyOpen`：范围、档名、备注、预览、未开场提示、顺便盖章、收进档案、只存快照、更多 › 直接删除），档案书架 `#archive`（复用往期专题书脊 `progSpineHTML`，快照细一号）与详情 `#archive=<id>`（扉页、热力条、按天日程、盖章 / 放弃、没看的加入想看、恢复、改名与备注、删除可撤销）。「我的 › 个人排片」那一行带「档案 N 份」。档案馆入口是个人排片工具条里与「多人凑场」同款的方块「排片档案馆 (N)」（`archToolHTML`；小程序 `pages/plan` 工具条同款 `btn ghost`），排片清空后也出现在空状态里（2026-12-03 从页面底部移上来）。「整理排片」也从工具条最右边的灰色文字链改成同款方块，放在「排片档案馆」左边（网站 `secondary-button`，小程序 `btn ghost`，两个并排）。
- **小程序**：`utils/archstore.js`（存储、合并、release），`pages/plan`（折叠、提醒、整理菜单 + 归档/快照弹窗支持改档名、备注、顺便盖章与快照满 5 份确认；折叠状态下统计天数与生成长图仍含当前专题全部场次），`pages/my`「个人排片」副标题显示「档案 N 份」，分包 `packages/collect/archive`（支持删除后 6 秒撤销）与 `archive-detail`（单弹窗改名与备注，辅助 `packages/collect/utils/archview.js`）。两端均跳过 `ev:1` 活动场次的盖章/想看，联映按组成影片盖章，编号 `No.YYYY-NN` 只计正式归档。`app.json` 的 `preloadRule` 在打开个人排片时预下载分包。页面代码改动需在微信开发者工具上传新版本并提交审核。
- 测试 `tools/check-plan-archive.js`（随 check-companion 运行）：两个方向的合并、旧版云函数丢掉 `arch`、恢复后不再过滤、统计与热力条、提醒规则、恢复分类、3000 场体积预算（<400KB）、完整备份与清空云端、小程序书架 / 详情 / 同步应用、网站接线与 `?v=` 版本一致。

## 排片档案馆第二版（2026-12-03，网站与小程序）

- **理想排片 vs 最终排片对照**：`shared/plan-archive.js` 的 `compare(a, b)`（a 较早、b 较晚；`kept` / `added` / `dropped` / `swapped`，同一部影片换了场次算 `swapped`，不再算进新增和没保留）与 `partners(arch, id)`（档案找同专题快照，快照找同专题的档案与其他快照，最近的在前）。档案详情页顶部「对照」胶囊默认选最近一份，可切换或「不对照」（网站 `archCmpOf` / `archCmpHTML`，选择只记在内存 `archCmp`；小程序 `archive-detail` 的 `setCmp`）；日程里对应的场次标「新增」「换场」（或在快照里标「后来没留」「后来换场」）。
- **战报长图**：`shared/archive-poster.js`（`size(c, o)` / `draw(c, o, recap)`，宽 1080，页脚沿用 `shared/recap.js` 的 `footer`）：档名、档期、备注、四个数字、热力条、单日纪录、对照结果、按天日程（最多 `MAX_ROWS` 80 场，其余写「还有 N 场」）。网站按需加载（`LAZY_LIBS.archivePoster`，`archReport` / `archReportData`，`showImageSheet` 保存）；小程序副本在分包 `packages/collect/utils/archive-poster.js`（`node tools/build-fallback.js` 复制），详情页 `report()` 画在隐藏画布 `#arc-canvas`，页脚用小程序码。
- **分享这份档案**：沿用排片分享链接（网站 `#share=场次键`，小程序 `pages/share?k=场次键`，最多 150 场），改期的场次按变更记录换成新场次；对方看到只读日程，可以和自己的排片对照（`archShare` / `onShareAppMessage`）。
- **去年今日**：`yearAgo(arch, ctx)`：专题 id 去掉末尾年份相同即同一系列（`seriesOf`，如 `golden-horse-2025` → `golden-horse-2026`），下一届进行中或即将开始（不含院线和常设专题）、且有上一届的「收进档案」（快照不算）时，个人排片顶部出现一行「去年这一届你选了 N 场、看了 M 场」，「翻看去年」打开那份档案，「知道了」后不再出现（`y:<专题id>` 记在整理提醒的「稍后」存储里）。整理提醒优先，没有整理提醒时才显示（网站 `archYearAgoHTML`，小程序 `pages/plan` 的 `yago`）。**新建下一届影展专题时 id 沿用「系列名-年份」**，这个提醒才能对上。
- 测试在 `tools/check-plan-archive.js` 第 12 节。

## 开场提醒（2026-11-16）

- 小程序：影片页每场的「加入手机日历」和个人排片页的「批量导入日历」（`wx.addPhoneCalendar`，`alarmOffset: 3600`）本来就带开场前 1 小时提醒。
- 网站：导出页「日历」导出的 `.ics` 每场加了开场前 1 小时的 `VALARM`；影片页每个未放映场次新增「⏰ 提醒我」，下载只含这一场的日历文件（`remindOne` → `exportCalendar(list, name)`）。专题的订阅日历（`cal/*.ics`）不加提醒，避免订阅整个影展后每场都响。
- 小程序微信推送（订阅消息）见下一节「订阅消息提醒」。

## 订阅消息提醒（小程序，2026-11-18）

- 模板：小程序后台「电影上映提醒」（编号 23241，一次性订阅），模板 ID `0bOfTP5aSMTerLMnmJPTlYI9Tl36Dcm_6HbK-7H-B38`。字段：电影名称 `thing1`、上映时间 `time2`、放映地点 `thing5`、温馨提醒 `thing6`、观影须知 `thing8`；thing 最多 20 字，time 写「2026年11月20日 19:30」。云函数会按标题从后台模板列表取 ID（`getTemplateList`），手抄错一位也能自动纠正；换模板时改 `cloudfunctions/remind/index.js` 的 `TITLE` / `TMPL` 和 `miniprogram/utils/remind.js` 的 `TMPL`。
- 一次性订阅＝用户每点一次「允许」只能发一条，所以每个场次、每部想看影片各订阅一次：
  - 加入排片（影片页、排片页）时弹出订阅：开场前 1 小时内发「1 小时内开场，请提前取票入场」；在那之前场次键从排片里消失（改了时间或影厅）就改发「场次有变动，点此查看最新场次」。
  - 标想看时弹出订阅：这部影片出现订阅时没有的待映场次，发「你想看的影片有新场次了」（含最早一场的时间地点）。
  - 移出排片、清空排片、取消想看时撤销（不弹窗）。用户拒绝后 7 天内不再自动弹；个人排片页每场有「🔔 开启开场提醒」按钮可手动开启，已开启时点它可关闭。
- 云函数 `remind`：动作 `tmpl` / `add` / `cancel` / `list`，身份只认微信 openid；订阅记录在集合 `remind`（state：wait / sent / cancel / expired / fail）。定时触发每 10 分钟一次，读 getData 写好的 `cache` 排片缓存逐条判断，规则在 `cloudfunctions/remind/rules.js`，测试 `tools/check-remind.js`（随 check-companion 运行）。缓存超过 2 小时没更新时不判断「场次消失」，避免误发变更通知。开发版 / 体验版订阅的消息点开进入对应版本。
- 部署：在微信开发者工具里右键 `cloudfunctions/remind` →「上传并部署：云端安装依赖」（会带上 config.json 里的订阅消息接口权限和定时触发器）。云开发控制台对它点「默认测试」会跑一轮发送并打印「订阅提醒：待处理 N 已发送 M」。
- 网站没有微信推送；网站的提醒仍是导出日历里的开场前 1 小时提醒。

## 使用统计（2026-11-16）

- 匿名、按天汇总，用来知道多少人在用、哪些影片和功能被用得最多。只记「事件名 + 影片 / 专题 id 或页面名」：页面浏览 `pv`、影片页 `film`、专题页 `prog`、加入 / 移出排片 `plan_add` / `plan_remove`、想看 `want`、盖章 `watched`、分享 `share`、导出 `export`、开场提醒 `remind`、连接同步 `sync_link`、搜索 `search`（每次页面浏览最多记一次，不记搜索词）。不记个人档案、评分、同步码、微信用户标识或位置。
- 访客标识每天在本机重新随机生成（网站 `sparrow-stat-vid`，小程序 `sk-stat-vid`），只用来数当天的设备数，跨天无法关联。
- 后端：同一个 Supabase 项目的 `sparrow_stats` 架构（`backend/stats-v1.sql`，可重复执行）。表不对外开放，只能通过 `ss_hit`（写入，校验事件名和 id 格式，每次最多 60 条）和 `ss_summary`（最近 N 天汇总）两个函数访问。**上线前须在 Supabase SQL 编辑器执行一次 `backend/stats-v1.sql`**；没执行时客户端收到 404 会自动停止上报，不报错。
- 网站：事件先存内存，每 30 秒、页面切到后台或关闭时一次性发送（`stat` / `statFlush`）。浏览器开了「请勿追踪」或 GPC、在本机预览（localhost / file:）、网址带 `?now=` 时不上报。
- 小程序：`utils/stats.js`，满 40 条或小程序切到后台（`app.js` 的 `onHide`）时经 `psync` 云函数的 `stat` 动作转发给 `ss_hit`。只有正式版上报，开发版 / 体验版不上报。**`psync` 云函数需要重新部署**才有 `stat` 动作；没部署时本次启动内自动停止。
- 查看：网站隐藏页面 `#stats`（不在菜单里），显示最近 30 天的汇总、每日表格和各类排行。汇总是公开可读的匿名数字。
- 新增事件时，同时改 `backend/stats-v1.sql` 里 `ss_hit` 的允许列表并重新执行，否则新事件会被丢弃。

## 对排片（2026-11-18）

- 打开朋友分享的排片（网站 `#share=…`，小程序 `pages/share`）时，上方多一张「对排片」卡片，和自己的排片比较：同场（大数字）、同一部电影不同场次（显示我选的是哪场）、可以一起去（和我的排片不冲突，可直接加入）、时间冲突（与我的哪一场冲突）。只比较尚未散场的场次；冲突容忍 2 分钟以内的重叠。自己还没有排片时提示先去选场次。
- 规则在 `shared/overlap.js`（网站直接加载；小程序副本 `miniprogram/utils/overlap.js` 由 `node tools/build-fallback.js` 复制，不要直接改小程序那份），测试 `tools/check-overlap.js`（随 check-companion 运行）。网站 `overlapHTML` / `overlapRowHTML`。
- 分享链接里部分场次已改期或取消时，不再整页报「无法读取」：其余场次照常显示，并提示「TA 的 N 场已更新或取消，没有显示」（网站与小程序一致）。
- 卡片底部「把我的排片发给 TA」跳到导出与分享，对方打开后同样能看到对比。

## 海报缩略图（2026-11-18）

- 部署时 `.github/workflows/pages.yml` 安装 Pillow 并运行 `python tools/build-thumbs.py`，从 `posters/<名>.jpg` 生成 `posters/w360/<名>.webp`（列表 / 网格 / 海报墙）、`posters/w360/<名>.jpg`（小程序列表）和 `posters/w720/<名>.webp`（影片页大图）。产物不提交（已在 `.gitignore`），本地想预览可自己运行一次（需 `pip install pillow`）。2026-11-18 时 357 张海报：原图 19.5MB，w360 WebP 7MB（少 65%），最大的一张 992KB → 列表 24KB / 详情 149KB。
- `tools/build-lite.js` 在 `data/version.json` 里写 `th:1` 表示缩略图已生成；网站读到才改用缩略图（`THUMBS` / `pthumb(id, 360|720)` / `pimg()`），本地预览没有缩略图时照常用原图。所有缩略图 `<img>` 带 `data-full`，读不到时全局 `error` 监听自动换回原图。
- 长图导出、观影结算、分享海报等画布仍用原图，画质不变。新增显示海报的地方请用 `pimg(id, 360, 属性)`，不要直接拼 `pst(id)`。
- 小程序：`utils/util.js` 的 `thumb(f)` 把网站海报地址换成 `posters/w360/<名>.jpg`，用于片目、专题页、排片行、影片页上下篇和海报墙；安装包内的 300px 海报不换；影片页大图和画布用原图。海报墙缩略图读不到时先换回原图。

## 小程序首屏数据（getData v2，2026-11-18）

- 云函数单次返回上限约 1MB。旧格式首屏一次返回全部影片 + 剧情简介 + 导演介绍 + 英文层，325 部时已约 826KB，再加百余部就会失败。
- 新版小程序调用 `getData` 时传 `{v:2, lang}`：
  - 首屏只含进行中 / 即将开始 / 常设专题的影片与场次（2026-11-22 起离线兜底改为只含常设专题，两者不再是同一规则），不带任何长文字段；全部影院与专题目录照常返回；`past` 列出其余专题 id。
  - `lang:'zh'` 时不返回英文层（约 200KB）；切到英文时 `app.js` 的 `switchLang` 再按 `lang:'en'` 取一次，期间用安装包里的英文兜底。
  - `{v:2, prog:id}` 返回一个往期专题的影片与场次；`app.js` 的 `applyV2` / `loadPast` 先用本机缓存里的往期数据，再在后台两个一组补齐，补齐后才写本机缓存，然后照旧分段取长文（`{v:2, part:i}`）。
  - 不带 `v` 的旧版小程序仍拿到原格式，不受影响。
  - `{v:2, film:id}` 返回单部影片的长文（2026-11-27）：影片页打开时如果这部片还没有简介等长文，`app.js` 的 `ensureDetail` 单独取一次再合并，不用等全部分段。长文分段（`loadDetail`）与往期专题同时取，按 id 合并到当前影片对象，失败的分段重试一次。以前长文要等往期专题全部补齐后才开始分段取，且失败不重试，刚打开或某段失败时影片页的剧情简介、导演介绍、创作背景会整块空白。测试 `tools/check-mp-detail.js`（随 check-companion 运行）。
- 体积（2026-11-18）：首屏 中文 826KB → 407KB、英文 608KB；金马、金鸡结束后 中文约 130KB。首屏大小只跟当期专题有关，不随片库变大。
- `tools/check-getdata.js`（随 check-companion 和部署检查运行）用当前网站数据模拟 v2 首屏、每个往期专题包和每段长文，任何一包超过 900KB 就报错；也检查首屏不带长文、中文不带英文层、首屏 + 往期 = 全部影片与场次。报错时说明当期专题太大，需要继续拆分（例如把当期专题也按专题分包）。
- 2026-12-17：首屏只带进行中、常设和 21 天内开始的专题（getData 的 `SOON_DAYS`）；更晚开始的专题和往期一样列在 `past`，小程序先沿用本机缓存、再在后台用 `{v:2, prog}` 补齐。导入圣丹斯 2027 全部 590 场后旧版英文首屏到过 1012KB，改后 英文 852KB / 中文 600KB。改了这条规则要重新部署一次 `getData` 云函数，小程序不用重新上传。
- 改动后需在开发者工具重新部署 `getData` 云函数，并上传小程序新版本。

## 小程序 v3 影片长文取不到（2026-12-08 修复）

- 现象：小程序点进影片，剧情简介、导演介绍、创作背景经常整块空白，网站正常。原因：v3 分页数据（`data/scale/<版本>/`）每次部署只保留当前版本（`tools/build-scale.js` 先整目录删除），版本号随数据变化，一天会变很多次；小程序开着期间网站一部署，它手里的旧版本号就取不到任何影片长文（`{v:3,kind:'film'}` 404）。
- 现在：`getData` 的 `scale.js` 在旧版本取不到时改读当前清单的版本再取（影片文件名与版本无关），返回的 `version` 是实际用到的版本；小程序 `app.js` 的 `ensureDetail` 在 v3 失败时退回 `{v:2, film}`（读云端缓存），并在后台重新读清单换成新版本（一分钟内最多一次）。测试在 `tools/check-scale.js`、`tools/check-mp-detail.js`。
- 服务端兜底只需重新部署 `getData` 云函数即可生效；客户端兜底需上传小程序新版本。

## 稳定场次编号与场次变更记录（2026-11-18）

- **场次编号 `sid`**：场次行第 6 位，`[日期, 时间, 影片id, 影院id, 影厅id, sid]`。第一次补上后固定不变：**改已有场次的时间 / 影厅 / 影院时只改前 5 位，编号不要动**；新增场次可以先只写前 5 位，运行 `node tools/assign-sids.js` 补编号（只在缺编号的行插入一行，不重排文件）。`check-companion`（含部署检查）会运行 `assign-sids.js --check`：缺编号或编号重复就报错。
- **变更记录**：部署时 `node tools/build-changes.js`（工作流 checkout 用 `fetch-depth: 0`）按 git 历史逐版比对编号，生成 `data/changes.json`（不提交，已在 `.gitignore`）：
  - `moves`：`{旧场次键: {to: 现在的场次键 | null(取消), f: 影片id, sid, was: {d,t,v,h}, reused?}}`；同一场改了多次时，所有旧键都直接指向最新的。
  - `items`：每场变动的 from / to / 变动类型（date、time、venue、hall、cancel）/ 时间，窗口 120 天。
  - 同一提交里同专题同影片「删一场、加一场」视为改期（照顾直接删了重写的情况）。读不到 git 历史时输出空记录，不影响部署。
- **网站**（`js/core.js` 的 `MOVES` / `resolveKey`，`js/plan.js` 的 `planTrack` / `planMovedHTML`）：启动时读 `data/changes.json`。个人排片里的旧场次：改期 → 自动换成新场次（写回 `style-kaleidoscope-plan-v1` 并更新同步时间），个人排片页顶部「N 场排片已按最新排片更新」，旧时间划掉、新时间加粗，「知道了」后不再显示（`sparrow-plan-moved-v1`）；取消 → 进原有「有变动」列表，标「已取消」并给同片其他场次。分享链接、观影记录关联的场次也按记录对上新场次。记录里没有的变动仍走原来的本机记忆办法。
- **小程序**：`getData` 从网站读 `data/changes.json`，以 `changes` 字段随首屏返回；`utils/planchange.js` 的 `track` 先按记录迁移（`plan.migrate`，会随同步更新到其他设备），已迁移的写入 `sk-plan-moved-v1`，个人排片页顶部显示；往期专题后台补齐后会再核对一次。分享页按记录换成新场次（`PC.resolve`）。
- **订阅提醒**：`remind` 云函数发现订阅的场次改期时，按新时间、新地点发「场次已改期，请按新时间入场」；取消时发「场次已取消」。记录里没有的才发笼统的「场次有变动」。
- 改动后需重新部署 `getData`、`remind` 云函数，并上传小程序新版本。


## 护照翻页卷曲（2026-11-18）

- 护照内页翻页像翻纸一样：页角跟着手指卷起，折痕处有高光和阴影，下面露出下一页；只在护照书页范围内显示。横向拖动超过一点才开始翻，竖向滑动照常滚动页面，轻点不翻页（留给印章跳转）；松手过半或快速甩动就翻过去，否则弹回。按钮翻页沿一条略抬起的弧线自动翻。
- 单页（手机竖屏）：背面是纸（网站透出一点正面），往回翻时上一页从左边卷回来。双页（宽屏 / 折叠屏展开 / 手机横屏）：右页翻向左边，背面就是下一跨页的左页；往回翻时左页从左外角卷向右边，背面是上一跨页的右页——两面都是真实印章。
- 折痕几何共用 `shared/curl.js`（只用 ES5）：网站直接加载（`window.SparrowCurl`，`js/passport.js` 的 `ppCurlStart` / `ppCurlRender` / `ppCurlTo`）；小程序由 `node tools/build-fallback.js` 生成 `miniprogram/utils/curl.wxs`，`pages/my/curl-ctl.wxs` 在渲染层跟手计算、每帧 `setStyle`，翻完调页面的 `cuDone` 换页（页码与 `cuCfg` 同一次 setData），按钮用 `cuCmd` 触发。测试 `tools/check-curl.js`（随 check-companion 运行）。
- 小程序护照不再用 swiper：单页只渲染上一页 / 当前页 / 下一页，双页渲染前后两跨页共 6 页（`fp-any` 模板）。书页位置由 `cuMeasure` 量取（页面坐标），改动护照上方布局不需要额外处理。
- 翻页过程中整页印章已经可见，翻完不重放盖章动画（网站 `.fp-still`）。
- 网站流畅度（2026-11-18）：折起的纸放在沿折痕旋转的 `overflow:hidden` 容器里（`.fc-cw` / `.fc-ci`，用 `fold()` 返回的 `cl`），每帧只改 transform；当前页不旋转、仍用 clip-path（印章保持清晰，与静止时逐像素一致）；光影元素按实际宽度 `w` 绘制。翻页层里的书页克隆要 `box-sizing:border-box`，否则单页模式会比书页宽、印章跑出边界。4 倍降速下桌面双页从中位 50ms/帧降到 16.7ms。小程序不受影响。

## 产业放映 / 内部放映（2026-11-18）

- 不对外展映、不对外售票的场次（如吴天明青年电影展「产业放映 · 首作之上」），照常录入场次，并在该影片 `screeningNotes["日期-时间-影院id-厅id"]` 写「产业放映 · 不对外展映 · 不对外售票」（英文在 `en.json` 对应键写 Industry screening · not open to the public · no public tickets）。只用现有的场次备注显示，不增加单独的页面板块，因此不需要重新上传小程序。

## 我的典藏票根册（2026-11-21 重做，按上千张设计；2026-11-22 由「我的票根收藏册」改名）

- **数据**：票根是某一次观影的「皮肤」。键 `影片id|观影日期`（同一天第二次看加 `|2`），本机只存用户改过的字段：款式 `l`（`palette.finish.texture.motif`）、座位 `st`、裁切 `c`、票面图 `a`、开场 `tm`、影院 `vn`、影厅 `hl`、城市 `cy`、版本 `fm`，删除留 `{del:1,t}`。片名、日期、影院、专题由观影记录（`shared/growth.js` 的 `views`）与片库实时推出，片库改字后票根自动更新。没有观影记录的手工票根用同样的键。5000 张一键生成约 200KB，全部换过款式、填了座位约 460KB，低于小程序单项 1MB 上限。
- **存储**：网站 `sparrow-tickets-v2`（`js/tickets.js`），小程序 `sk-tickets-v2`（`utils/ticketstore.js`）。旧版整条记录 `sparrow-tickets-v1` / `sk-tickets-v1` 第一次打开时自动迁移（`shared/tickets.js` 的 `migrateV1`，同影片同一天关联到观影记录，款式与座位保留），旧键不删除。
- **同步与备份**：个人档案多了 `tix` 字段（`shared/psync.js` 的 `cleanTix` / `mergeTix`，逐张取较新者），完整备份一并带上。客户端应用云端档案时**合并**票根而不是覆盖，所以旧版 `psync` 云函数（不认识 `tix`）不会清空本机票根；但要让小程序票根真正同步，**`psync` 与 `plan` 云函数需要重新部署**。
- **浏览**：按年 → 月连续滚动（月份标题吸顶）、年份胶囊、搜索（片名 / 导演 / 影院 / 专题）、分面筛选（专题 / 城市 / 影院 / 放映版本，同一分面内为「或」，计数随其他条件变化）、四档密度（大图 / 中图 / 小图 / 书脊；书脊不画图）。网站把月份区块设 `content-visibility:auto`，票面在接近屏幕时（IntersectionObserver，提前 700px）才画，画好后存成图片（最多缓存 900 张）。小程序先给 48 张，触底每次再补 48 张（只把新增的写进 setData），票面由页面里一块隐藏画布逐张画成临时图片。
- **待制作**：观影记录里还没做成票根的每一次观影，「已收藏 N 张 · 待制作 M 场」，可逐张制作或「一键生成全部」（只存 `{t}`，使用专题默认款式）。移出票根后，这次观影回到待制作。
- **导出**：当前结果 / 年度票根墙 / 专题票根墙 / 精选票根墙（自己挑，最多 24 张）。12 张以内是原来的大票根墙（PNG）；更多时是密排拼图（`wallLayout` 6–12 列，JPEG，网站宽 2160、小程序宽 1440），每张图最多 180 张（`MOSAIC_MAX`），超出时选择导出第几张图。画布尺寸都在 iOS 约 1670 万像素上限以内。
- 测试 `tools/check-tickets.js`（随 check-companion 运行）：键、推导、差异存储、迁移、筛选、同步合并、备份、5000 张规模与画布尺寸。
- **票根详情页（小程序，2026-11-21）**：独立页面 `pages/ticket-edit`（`?key=票根键` 或 `?film=影片id`），从收藏册 `navigateTo` 进入，返回手势、页面滚动都是原生的；不要再用 `page-container` 拦截返回（它会锁住页面滚动）。预览先在隐藏画布 `#te-worker` 上画正反面并 `canvasToTempFilePath` 成图片（与收藏册缩略图同一条路），用 `<image>` 显示，倾斜与翻面用 CSS 3D（`rotateX/rotateY`，翻面时到 90° 换面再无动画跳到 -90°），高光是一层随手指移动的渐变。不要把离屏画布 `drawImage` 到页面画布：部分手机上会静默失败或画花。**2026-11-22 起改为 360° 转动**：左右随便转、上下最多倾斜 65°，松手按甩动速度带一点惯性（最多多转一圈）再慢慢转回最近的正面或背面，轻点翻面；高光按角度移动，只在拖动时出现；两面贴在 3px 厚的「纸」上，长边侧面是纸色窄条（`edgeOf`，撕线缺口处断开）。小程序由 `ticket-edit/turn.wxs` 在视图层跟手（不经过 setData），页面用 `turnReq` 请求转到某一面、`turned` 收结果；网页是 `js/tickets.js` 的 `ticketTurner`，两边参数一致（`REST_X/REST_Y/DEG_X/DEG_Y/TILT`），改一边要同步另一边。**工艺反光（2026-11-22）**：转动时在「工艺遮罩」里叠随角度变化的反光——`shared/tickets.js` 的 `foilMask` 用 Proxy 把票根再画一遍，只留烫印渐变画的部分（框线、纹章、专题胶囊）和压凸片名，涂白、其余透明；网页 `ticketFxMask` 转成 `.ticket-fx` 的 mask-image，小程序 `fxMask` 转成 data URI 给 `.te-fx`。效果按工艺分（`fxOf`）：镭射 holo 彩虹流动、全息纹理 cast（衍射环）、水晶 crystal、金属 sweep 光带扫过、闪粉 glitter、亮釉 gloss、立体光油 sense，哑光 none；位置与强度表网页 `ticketFxStyle`、小程序 `turn.wxs` 的 `fxStyle` 必须一致（`check-ticket-preview` 会比对）。参考视高迪（Scodix）数字增效新增 4 种工艺 `cast` / `crystal` / `glitter` / `sense`，其中全息纹理、水晶、闪粉在票面（含导出图）也画静态纹理（`foilTexture`）。整面白色高光减半。

**工艺组合（2026-11-22）**：每张票根 = 底箔（finish）+ 工艺组合 `look.craft`。编码 `<烫印增效>-<海报增效><开关>`，如 `gs-uBv`：烫印增效 0–2 种（`s` 立体光油、`g` 金葱闪粉、`c` 水晶幻彩、`h` 全息纹理），海报画面增效 1 种（2026-11-22 起全部为隐形工艺：`u` 隐形高光UV、`r` 隐形轮廓光油、`o` 隐形全息水印（片名斜向平铺）、`k` 隐形珠光、`b` 隐形扭索纹（防伪玫瑰曲线）、`d` 亮哑对比纹（细密亮油网点）、`w` 隐形镭射彩虹（整幅流过彩虹）、`p` 隐形像素镭射（细方格光栅）、`q` 隐形同心波纹、`m` 隐形莫尔纹、`l` 隐形光栅变色、`i` 隐形星芒（最亮处的十字星芒）、`n` 隐形猫眼光（随角度滑动的细亮带）、`0` 无（盲盒默认不再抽到）；静止时海报完全不变，只在详情页转动时以低强度若隐若现，票面与导出图不画），开关 `B` 盲文凸点（背面「SPARROW」）、`v` 日期可变数据烫印。默认按票根键稳定随机（`craftFor`），「随机换一款」一起换；只有改过才存进票根的 `x` 字段（`shared/psync.js` 校验，**`psync` 与 `plan` 云函数要重新部署**，否则小程序同步时这一项会丢、回到默认组合）。海报增效的遮罩从海报本身取样或按片名 / 纹样生成（`artMaskCanvas`），只给详情页转动时的反光层用（`artMask`，反光表里的 `a-*` 项，强度 0.55–0.85，hard-light 混合（亮部、暗部都看得出；2026-11-22 两次调强））。背面同一个字母对应另一种隐形底纹（`backMask`，铺满背面边框以内）：`u` 放射纹、`r` 环形扭索、`o` 专题水印、`k` 星尘、`b` 扭索底纹、`d` 亮哑网点底纹、`w` 镭射彩虹、`p` 像素镭射、`q` 同心波纹、`m` 莫尔纹、`l` 光栅变色、`i` 星芒、`n` 猫眼光；同样静止不显示、转动时浮现，详情页背面因此最多三层反光（底箔、烫印增效、底纹）。详情页每面最多三层反光：底箔、烫印增效、海报增效。纹理只在宽度 ≥ `CRAFT_MIN`（320）时画，收藏册格子不画。详情页工具条下方显示「工艺：…」（`craftLabel`）。

**背面原创文字徽记（2026-11-22）**：不使用任何影展官方 LOGO（商标与版权属于主办方）。背面纹章中心是我们自己设计的纪念章（`drawEmblem`）：专题名环绕（去掉年份与届数）、中间届数 / 年份 / 星，章形按专题固定为圆章、月桂章、八角章三种之一；全部用烫印渐变画，所以在工艺遮罩里、会跟着工艺反光。月桂枝是通用纹样。测试 `tools/check-ticket-preview.js`。WXSS 不支持通配符选择器，`tools/check-wxss.js` 会检查。
- **纸张（2026-11-21 重做）**：`shared/tickets.js` 的 `papers` 共 20 种（冷压水彩纸、丝光绢纸、亚麻纹、缎光珠光、楮皮和纸、精制牛皮卡、小羊皮纸、手抄棉浆纸、荔枝压纹、斜纹布面、罗纹压线、洒金宣纸、帘纹书纸、霜面珠光卡、云母银箔、生宣、水印波纹、丝绒雾面、毛毡纹水彩纸、半透描图纸）。每种由几层纸面工艺（`layers`：mottle / tooth / fibers / lines / weave / ribs / laid / cells / felt / flakes / moire / sheen）组成，只用暖白高光与暖灰阴影，**不要再用近黑色的点或线**（会显得脏）。贴片 160px、四边无缝。旧的 14 个键名保留，已保存的款式照常可用；新增纸张后加进各家族的 `texture` 列表即可参与随机。
- **片名压印（2026-11-21）**：正面片名由 `embossTitle` 绘制，做成实体票根的激凸压印（投影 + 下缘暗边 + 上缘高光 + 一圈细压边）。字面随工艺：镭射类是珍珠银底 + 淡幻彩 + 极细衍射纹（颜色先向银色靠拢，不要做成满字彩虹），金属类是烫金 / 烫银 / 烫铜，哑光与亮釉是同色压凸。
- **票面就地保存（2026-11-21）**：详情页裁切行末尾有「保存」，裁切或配图改动后亮起，保存后留在详情页（网页 `ticketSave(true)` / `ticketArtDirty`，小程序 `saveHere` / `artState`）。
- **票根底部专题标签（2026-11-21）**：正面撕线下方用烫印细框胶囊显示「专题 · 单元」（`record.programme` / `record.section`），下面是小号 SPARROW CINEMA；没有专题时保持原样。

## 外链海报（2026-11-21）

- 影片 `poster` 最好用站内文件 `posters/<名>.jpg`。填外站地址（https://…）时，画布（票根、长图、分享海报）和小程序都读不到这张图（外站没有跨域许可，小程序也不能从非合法域名下载）。
- 部署时 `python tools/localize-posters.py`（`pages.yml` 里，在 build-extras / build-thumbs 之前）会把外链海报下载成 `posters/x-<影片id>.jpg`（最宽 900px），并改写部署目录里对应专题文件的 `poster`，仓库不变；getData 读到的也是站内地址。下载失败的保留原地址并在 Actions 日志里给警告。想换图或某张一直下载失败时，可以把图片手动提交为 `posters/x-<影片id>.jpg`，脚本会直接使用。
- **上下波浪齿（2026-11-21）**：`teeth` 用余弦波贝塞尔近似，17 个齿、深 8（原 31 个、深 5 的细锯齿），更大更圆润。
- **2026-11-22 起改为每次观影一张票根**（下面这条是旧规则，`build` / `reconcile` 已改）：每一次观影都显示为一张票根，没做的观影进待制作，`row.nth` 是第几次观影；不对应观影记录的票根挪到这部电影最近一次还没有票根的观影上。
- **一部电影一张票根（2026-11-21，已被上一条取代）**：收藏册与观影护照对齐，按影片计数。`build` 每部电影只显示一张（同一部电影多张已收藏的旧票根只显示最近保存的一张，`hidden` 计数，存储不删）；待制作按影片，用最近一次观影。`reconcile` 把不对应观影记录的票根（改过观影日期、旧版迁移、移出护照前做的）挪到这部电影最近一次观影的键上（原键留删除标记，随同步传开；用户后来亲手移出的不挪回）。网页 `ticketAll`、小程序 `ticketstore.build` 每次推导前先调用。给还没盖章的电影做票根时保存即同时盖章（观影日期＝票根日期），网页 `ticketSave`、小程序 `ticket-edit` 的 `store`；以前做过、现在没对上观影记录的票根会被接着编辑（`draft`）。
- **票面字体（2026-11-21）**：与网站一致——片名 Noto Serif SC 900、正文 Noto Sans SC、日期时间 IBM Plex Mono、英文片名 Barlow 600 加字距。网页画之前用 `ticketFonts` 等字体载入（按字分片，最多 2.5 秒）；小程序没有这些网络字体，退回系统宋体 / 苹方（iOS 宋体有 Black 粗细）。
- **手绘风格新增「童趣蜡笔」「卡通漫画」（2026-11-21）**：`shared/ticket-sketch.js`。童趣蜡笔＝大块饱和平涂 + 粗毛糙黑线 + 斜向蜡笔露白 + 填色略错位（画面偏抽象，取样 ≤160px）；卡通漫画＝在接近原尺寸（≤380px）上做 3 次双边滤波磨平 → 明暗压成 4 档并提饱和 → XDoG 勾黑线，人物轮廓可辨，大图约 0.1 秒。其余风格取样不变。小程序副本由 `node tools/build-fallback.js` 复制。
- **手绘风格调整（2026-11-21）**：顺序为 蜡笔乱涂、童趣蜡笔、彩色涂鸦、淡彩水彩、波普网点、孟菲斯涂鸦。去掉木刻版画、蓝墨速写、卡通漫画，旧选择（收藏册默认与按影片覆盖）按 `ALIAS` 换成蜡笔乱涂 / 淡彩水彩 / 波普网点。波普网点＝六十年代波普漫画：粗黑线、红黄蓝粉绿按色相归类、亮色块用 45° 本戴网点印在白底上、最多一块黑；孟菲斯涂鸦＝八十年代孟菲斯设计：糖果色块各叠一种花纹（波浪线、圆点阵、锯齿条纹、彩纸屑、网格），最暗块用深靛蓝配亮色花纹，粗黑描边带错位投影。
- **手绘风格新增印刷网点三款（2026-11-22）**：`shared/ticket-sketch.js` 的 `drawHalftone`。「四色网点」青 / 品红 / 黄 / 黑四块版按 15° / 75° / 0° / 45° 排网点、叠印在白纸上，版间错开一点（套印不准），黑版只压最暗处，单版浓度封顶以留出纸白；「报纸网点」单块黑版 45° 网点印在泛黄新闻纸上。网站与小程序共用同一份文件。后来去掉「孔版双色」（旧选择换成四色网点）；「3D 光栅」立体感不够，换成「老电视」（显像管弧面桶形变形、圆角暗边、红蓝错位、扫描线、RGB 荧光条、一道滚动亮带和雪花，旧选择自动换过来）和「CCD 复古」（早年卡片机 / 初代手机直出：画面偏软、高光过曝、暗部偏青亮部偏暖、颗粒和彩色噪点、暗角；起初右下角有橙色日期戳，后来去掉）。之后新增「胶片放映」：老放映机投到幕布上的一帧——中心亮四周暗的光斑、褪色偏琥珀、粗颗粒、竖向划痕和灰尘点、片门轻微晃动、帧窗圆角暗边、一侧漏光（划痕和灰尘按海报固定，不会每次变）。（曾加过「70mm 胶片」，后来去掉，旧选择换成胶片放映。）「VHS 录像带」：电视台老录像带翻录的画面——色度糊开并向右错位、亮度锐化白边、行抖动、底部跟踪不良的噪声带、隔行扫描纹、偏洋红褪色，左上角屏显「PLAY ▶」、右下角「SP」。手机上「我的观影护照」这一行的点击改为脚本立即切换并在 350ms 内去重，点按元素统一加 touch-action:manipulation，快速连点不再被吞掉。默认风格后来改为「老电视」，排序依次为 老电视、胶片放映、VHS 录像带，其后是报纸网点等：没选过风格的票根用第一款，自己选过的保持不变。
- **票根背面隐形纹样疏朗化（2026-11-22）**：背面还印有文字，纹样太密显得乱。`paintPattern` 新增 `gap` 间距倍数，背面传 1.8（海报仍是 1）；水波光、等高线在背面只画一组；扭索底纹减到 14 圈，像素镭射改为整齐方格从一角渐隐，亮哑网点、同心波纹、莫尔纹、光栅、整面文字的间距都放宽。
- **手绘风格随云端同步（2026-11-21）**：个人档案新增 `art` 字段 `{d:{s,t}, f:{影片id:{s,t}|{del:1,t}}}`（`shared/psync.js` 的 `cleanArt` / `mergeArt`，逐项取较新；备份恢复与清空一并处理）。本机仍存在 `sparrow-ticket-art-style`（收藏册默认）和 `sparrow-ticket-art-style-by-film`（按影片），修改时间另存 `sparrow-ticket-art-meta`；改风格后调用 `shared/ticket-sketch.js` 的 `markArt`（网页 `ticketMarkArt`，小程序再 `Tix.nudge()` 触发同步），同步时 `artSnapshot` / `applyArt` 读写（清除单片风格留删除标记，云端旧风格名按 `ALIAS` 换算）。**`psync` 与 `plan` 云函数需要重新部署**才会保存这一项。

## 外链海报写在 `poster`，不要写 `posterUrl`（2026-11-21）

- 外站海报地址只填 `poster`。部署时 `tools/localize-posters.py` 会把整份专题文件里这串地址全部替换成相对路径 `posters/x-<id>.jpg`；如果同时手写了同值的 `posterUrl`，它也会变成相对路径，小程序会把它当成安装包里的文件，海报全部空白（海南岛国际电影节首映单元就是这样）。
- `posterUrl` 只用于指向本站的地址（例如 `https://sparrowcinema.org/posters/<名>.jpg?v=37` 让微信刷新缓存；旧地址 `https://sparrowcinema.github.io/SparrowTribe/…` 仍被接受，getData 会换成新域名）。`check-content.js` 会拦下其他写法；getData 与 `build-fallback.js` 也会忽略非本站的 `posterUrl`，按 `poster` 推出站内地址（兜底数据里的外链海报直接指向 `posters/x-<id>.jpg`）。

## 票根盲盒（2026-11-22）

- 去掉「随机换一款」：每张票根的款式由票根键（影片 id + 观影日期）稳定决定，同一张永远开出同一个样子；同一部电影换一天再看是新的盲盒。已经手动换过款式的票根保留原样；这种票根详情页才出现「恢复盲盒款」（回到盲盒原本开出的样子）。新建票根也不再用 `Math.random`，走同一套规则。
- 搭配规则（`shared/tickets.js`）：配色按专题固定（专题识别感），底箔只从和配色冷暖相配的里面抽（`TONE` / `TONE_FINISH` / `matchFinish`）；专题指定的底箔、纸张只占四成；闪粉 / 水晶 / 全息纹理这类显眼增效一张最多一种，底箔本身显眼就不再加（`makeCraft`）；海报与背面的隐形工艺每张都有。
- 拆盲盒：每张票根第一次在本机打开时先停在背面，0.75 秒后自动翻到正面，工艺层整片流过一遍光（CSS 动画 `ticketReveal` / `teReveal`）（票根页不显示工艺文字，2026-11-22 起）。拆过的票根键存在本机（网页 `sparrow-ticket-revealed`，小程序 `sk-ticket-revealed`，各最多 6000 个，不同步）。小程序由 `turn.wxs` 的 `snap` 请求无动画停到背面。

- **海报 / 背面隐形工艺扩充（2026-11-22）**：再加 12 种纹样（`PATTERNS` / `paintPattern`，海报与背面共用）：`a` 菱格纹、`c` 祥云纹、`e` 回纹、`f` 胶片齿孔、`g` 烟花、`h` 蜂巢纹、`j` 水波光、`s` 放映光束、`t` 斜纹光栅、`x` 等高线、`y` 邮戳、`z` 胶片帧，共 25 种。工艺编码加一个可选的背面字母（`-<海报><背面>`），海报和背面各自独立抽，25 × 25 种隐形组合；旧编码没有背面字母时背面跟海报。同一专题 1000 张票根里几乎没有完全相同的（测试要求 ≥ 950 种外观）。
- **小程序票根册保存回来停在原处（2026-11-22）**：`refreshAlbum` 调 `paint('keep')`——分组、张数、顺序都没变时只 setData 改过的那几张，不整列重建（整列重建会让图片重新加载、页面暂时变矮，`pageScrollTo` 被压到上面）；结构变了才整列重建，并在 0 / 120 / 450ms 三次校正滚动位置。

## 典藏编号（2026-11-22）

- 每张典藏票根背面（纪念章与专题名之间）烫一串编号，如 `No. SP26-7KQ4M-9XDQ3-AB2CD`：`SP` + 观影年份后两位，后面 15 位＝14 位编码（70 位，MurmurHash3 三个种子拼成）+ 1 位校验（改一位、相邻两位对调都能发现）。70 位约 10²¹ 种：一万人各一千张（一千万张）实测 0 重号，十万人各一千张（一亿张）全站出现任何一对重号的概率约百万分之四（最初的 45 位版本在一千万张时约 75% 会出现重号，合并前已加长）。字母表同同步码，没有 I、O、0、1。用烫印渐变画，在工艺遮罩里，转动时跟着反光。待制作的观影没有编号。
- 编码由票根键 + 第一次保存时间（毫秒）算出（`shared/tickets.js` 的 `serialOf`），所以同一张票根在网站、小程序、换手机后都一样，两个人同一天看同一部片也不一样，不需要服务器发号。第一次编辑保存时写进票根的 `n` 字段冻结（`entryFrom`），之后修改时间变了也不变；`reconcile` 挪到另一次观影时带着走；没存过 `n` 的旧票根按当前保存时间推出。
- 票根册搜索可以搜编号（带不带 `SP26-`、横线都行）。
- `shared/psync.js` 的 `cleanTixEntry` 保留 `n`：**`psync` 与 `plan` 云函数需要重新部署**，否则小程序同步时云端会丢掉 `n`，编辑过的票根在其他设备上编号可能不一致。
- 测试在 `tools/check-tickets.js`：5000 张互不重复、稳定、校验位、编辑 / 同步 / 挪动后不变、按编号搜索。

## 发行序号（2026-11-22）

- 每张典藏票根除了典藏编号，还有一个「本片第几张典藏」的发行序号：背面撕线下方大号烫印 `№ 0042`，下面一行「本片第 42 张典藏」。还没领到号时显示灰色「№ ---- / 待发号 · 联网后自动烫印」。封版前只显示本片第几张；封版后显示总数（见文末「典藏玩法」）。
- 发号在 Supabase（同一个项目）：`backend/tickets-issue-v1.sql` 建 `sparrow_issue` 架构（`counters` 按影片计数、`issued` 记「典藏编号 → 影片 → 序号 → 时间」，表不对外开放）和函数 `public.tk_issue(items)`：一次最多 50 张，校验编号格式和校验位，同一个典藏编号永远返回同一个号，并发时后到的号作废、返回先到的号；票根移出后号作废不回收。不保存同步码、微信身份或任何个人档案内容。**上线前须在 Supabase SQL 编辑器执行一次 `backend/tickets-issue-v1.sql`**（可重复执行）；没执行时客户端拿到 404，本次打开内不再重试，票根照常显示「待发号」。
- 客户端：`shared/tickets.js` 的 `pendingIssue`（还没领号的票根，每次 50 张）/ `applyIssue`（写回 `q`，同时冻结典藏编号 `n`，修改时间 +1 以便同步传开）。网站 `js/tickets.js` 的 `ticketIssueSoon` / `ticketIssueRun` 直接调 `sbRpc('tk_issue')`；小程序 `utils/ticketstore.js` 的 `issueSoon` / `issueRun` 经 `psync` 云函数的 `issue` 动作转发。票根存储写入后 2 秒、打开票根册时自动领号，一轮最多 20 次（1000 张）。
- 序号存在票根的 `q` 字段，随个人档案同步（`shared/psync.js` 的 `cleanTixEntry` 保留 `q`）。别的设备如果在领号前编辑过这张票根，`q` 丢了也没关系：典藏编号不变，再领一次还是同一个号。
- **`psync` 云函数需要重新部署**（新增 `issue` 动作，并带上保留 `n` / `q` 的 `psync.js`），`plan` 云函数里的 `psync.js` 也要重新部署。
- 测试：`tools/check-tickets.js`（模拟发号：按影片从 1 开始、重复领号同一个号、领号后编号不变、同步与编辑保留 `q`、每次最多 50 张）。SQL 在本地 Postgres 16 上执行过两遍，并用 anon 角色调用验证了发号、幂等、坏编号跳过、表不可直接读取。

## 导出这张票根：正反面合成图与烫印反光（2026-11-22）

- 票根详情页「导出」一键生成**正反面合成图**；保存菜单里有「也导出正面」「也导出背面」（网页 `ticketExport(button,true,mode)` + `showImageSheet` 的 `opt.extra`；小程序 `exportSingle` → `exportAs('both')`，保存动作表多两项 → `exportAs('front' / 'back')`）。2026-11-22 起不再先弹选项。
- 正反面合成是「片名海报」版式（`shared/tickets.js` 的 `drawShowcase`）：4:5，网页 2160 × 2700、小程序 1440 × 1800，JPEG。底色取票根配色，铺一层很淡的模糊海报（缩小再放大，不用 `filter`，小程序和 Safari 都能画）和按宽度缩放的大号片名水印；两面并排，直接画在导出画布上（不经过离屏画布中转）；撕线缺口处重画底图，不让阴影在缺口里积成黑点。下方左边片名 / 英文名 / 专题 · 日期时间 · 城市影院，右边 `№0042`、「本片第 42 张典藏」、典藏编号；还没发号时显示「№---- / 发行序号待发放」。
- 背面和合成图导出前，已收藏但还没领到号的票根先领一次号（网页 `ticketIssueRun`，小程序 `Tix.issueNow`）。
- 烫印反光（`bakeSheen`）：导出时固定一个角度，只在工艺遮罩范围（烫印框线、纪念章、片名压印、编号与序号）叠一道反光：金属类是斜向亮带，镭射 / 全息纹理 / 水晶是彩虹光，闪粉 / 亮釉 / 立体光油是柔光，哑光不加。单面导出和合成图都有；收藏册缩略图不画（宽度 < `CRAFT_MIN`）。
- 测试：`tools/check-tickets.js`（假画布跑 `drawShowcase`，检查序号、编号、待发号文字和 4:5 比例），`tools/check-ticket-preview.js`（小程序 `exportAs('front')` 和 `exportAs('both')`）。

## 发行序号不会因旧版代码重复领号（2026-11-22 修复）

- 线上出现过：网页领号后，旧版同步代码（部署前的 `psync` 云函数 / 旧版小程序）不认识 `n` / `q`，把它们清掉但保留了领号时改过的修改时间；新代码按丢了编号的票根重新推算出另一个编号，又领了一个号，结果显示「本片第 2 张」（看过两次的显示第 3、4 张）。
- 现在：① `applyIssue` 写回 `n` / `q` 时**不改修改时间**，就算被旧代码清掉，按「票根键 + 保存时间」推算出的还是同一个编号，再领还是同一个号；② `shared/psync.js` 的 `mergeTix` 合并时，较新的一份缺 `n` / `q`、另一份（都不是删除标记）有，就补回来（`q` 只在编号一致时补），序号靠这个传到别的设备。测试在 `tools/check-tickets.js`（重放了这次的情况）。
- 改动后 `psync` 与 `plan` 云函数需要重新部署（带上新的 `psync.js`）。

## 典藏玩法：封版编号、场次限定、隐藏款、影展限定、验真、全收集金章（2026-11-22）

六种玩法都画在票根上（背面撕线下方改版：左边发行序号与本场序号，右边验真二维码，底部日期城市 / 盲文 / SPARROW CINEMA），正反面合成图也带上。数据与票面在 `shared/tickets.js`，测试 `tools/check-ticket-collect.js`（随 check-companion 运行）。

- **后端**：`backend/tickets-collect-v1.sql`（在 `tickets-issue-v1.sql` 之上执行，可重复执行）。`tk_issue` 多收一个场次编号 `h`，另发「本场第几张」（`sno`，每张票根只绑定第一次领号时的场次）；新增 `tk_edition`（某片在封版时间之前共发出几张，封版时间没到的不返回）和 `tk_verify`（按典藏编号查影片、序号、场次、发行时间，不含个人信息）。**上线前须在 Supabase 执行一次这个文件**；没执行时客户端照旧领号，场次记为 `sh:"-"`，封版总数和验真页暂不可用，不报错。
- **封版编号**：一部影片最后一场散场、所属专题全部结束后再过 14 天封版（`editionClose`，向后取整到北京时间零点，网站和小程序算出同一个时间）；常设专题的影片永不封版。封版后向 `tk_edition` 取总数写进票根 `o`，背面显示 `№ 0007 / 0063`「本片第 7 张 · 共 63 张 · 已封版」；封版后才领号的显示「封版后典藏」。小程序只在片库完整时判断（`app.globalData.full`：本机缓存或往期专题补齐后）。
- **场次限定**：票根关联了场次（观影记录里的场次，编号用场次第 6 位 `sid`）时显示「本场第 3 张」，后面跟场次标签：映后场 / 产业放映场 / 本展首映场（按 `screeningNotes` 与影展里本片最早一场判断；网站 `ticketShowTag`，小程序 `ticketstore.js` 的 `showTag`）。存在票根的 `sh`（场次编号）/ `sq`（本场序号）。
- **隐藏款**：按典藏编号抽，约 1/400，同一张票根永远一样。底箔换成「孤品流光箔」（`finishes.unique`，不在款式选项和盲盒里，保存时不存进款式），正面海报左上角「隐藏款 · 1/1」，背面纪念章外一圈由编号生成的星图，第一次拆开时提示「开出隐藏款 · 1/1 孤品」。
- **影展限定**：观影日期在影展专题（`kind` 为「影展专题」）的起止日期内才有：正面海报右下角烫金「限定」章，背面撒一层金箔碎，表头写「影展限定」。补做票根只看观影日期，不看制作日期。
- **验真**：背面二维码打开 `#verify=<典藏编号>`（网站 `verifyPage`，`js/tickets.js`），显示影片、发行序号（封版后带总数）、场次与本场序号、发行时间；本机有这张票根时提供「打开票根册」。合成图里另放一个大二维码（小程序 1440 宽、压到 1080 宽仍可扫）。二维码矩阵：网站用 `vendor/qrcode.js`，小程序用分包 `packages/collect/utils/qrcode.js`（由 `node tools/build-fallback.js` 从 vendor 生成），经 `setQR` 交给 `shared/tickets.js`。领到序号之前不画二维码。
- **全收集金章**：收藏册里集齐一个影展专题全部影片（≥3 部）＝「全满贯」，集齐所在单元（≥2 部）＝「单元满贯」；纪念章改烫金并加星环，下方写「集齐 N 部」。院线、常设专题不参加（`decorate`，网站 `ticketSets`，小程序 `setsOf`）。
- **同步**：`shared/psync.js` 保留 `sh` / `sq` / `o`，合并时较新一份缺这些字段就从编号相同的另一份补回。**`psync` 与 `plan` 云函数需要重新部署**（`psync` 还新增 `edition` 动作、`issue` 动作转发场次编号）。
- 小程序页面代码改动需在微信开发者工具上传新版本并提交审核。

## 小程序「一直在同步」修复（2026-11-22）

- 原因：社区趣味评分每投一票前都先同步一次档案（`beforeVote` → `syncBeforeVote`），而「已排队的评分」只记在内存里，小程序每次启动都把全部公开评分重新排队——N 部公开评分＝每次启动连续 N 次档案同步。
- 现在：`shared/taste-client.js` 一批投票只在开头同步一次（同一同步码）；已排队的评分签名存在本机（小程序 `sk-taste-observed-v1`，网站 `sparrow-taste-observed-v1`），重启不再重复排队。实测 30 部公开评分：同步 30 次 → 2 次。
- 兜底：小程序 `utils/sync.js` 在云端合并结果和本机不一致时最多自动补同步 2 次（`ECHO_MAX`），本机真有新改动才重置。旧版 `psync` 云函数会清掉新字段（如票根场次序号、封版总数），以后再加字段也不会转圈。
- 测试 `tools/check-sync-quiet.js`（随 check-companion 运行）。
- 票根背面撕线下方整体上移：最后一行「SPARROW CINEMA」在 y=820（有盲文时 825），不再压到 836 / 842 的内框线。

## 现场认证（2026-11-22）

放映现场扫签到码：观影护照盖章 + 这一场的典藏票根 + 发号（含本场第几张）+ 记下现场认证时间。票根背面撕线下方第二行以「现场认证」开头，表头写「现场认证」（隐藏款优先），验真页显示签到时间。

- **后端**：`backend/tickets-checkin-v1.sql`（在 `tickets-issue-v1.sql`、`tickets-collect-v1.sql` 之上执行，可重复执行）。签到码＝服务器密钥（`sparrow_issue.secrets`，执行时随机生成）对「影片|场次|时间窗」的 HMAC，取 12 位十六进制；时间窗 2 分钟，前后各容忍一个窗口。`tk_checkin_code(pin, f, h)` 给主办方取当前签到码（主办密钥只存 SHA-256，在 `sparrow_issue.hosts`，密钥不对等 1 秒再返回 null）；`tk_checkin(item)` 校验签到码 → 发号 → 记入 `sparrow_issue.checkins`（同一张票根重复签到返回同一结果）；`tk_verify` 多返回 `ci`。新增 / 更换主办密钥：`insert into sparrow_issue.hosts(label, key_hash) values ('名字', encode(extensions.digest('新密钥','sha256'),'hex'));`，停用就删掉那一行。
- **主办方（网站）**：网站隐藏页 `#checkin-host`（不在菜单里）：输入主办密钥（只存本次会话 `sessionStorage`）、选前后 14 小时内的场次，显示签到二维码与已签到人数，每分钟刷新。投到放映厅大屏或放在入口。
- **主办方（小程序 · 2026-11-27 动态小程序码）**：分包页 `/packages/collect/checkin-host/checkin-host`（隐藏入口：在「我的」页连续轻点右上角「观影护照」徽章 5 次，或打开 `pages/checkin/checkin?host=1`）。输入主办密钥、选场次后经 `psync` 的 `checkinCode` 动作取服务器签名，再调 `wxacode` 云函数（`page: 'pages/checkin/checkin', ephemeral: true`，直接返回 base64 不落云存储）展示每分钟刷新的动态**微信小程序码**（支持全屏投屏与屏幕常亮）。`scene` 编码 `c~<sid>~<w_base36>~<k12>`（≤32 字符，由 `shared/tickets.js` 的 `checkinScene` / `checkinSceneParse` 生成与解析）。
- **观众（微信直接扫码进小程序）**：用微信「扫一扫」扫主办方小程序码，直接打开主包页 `pages/checkin/checkin`；冷启动等待场次数据就绪后自动执行 `ticketstore.checkin` 完成盖章 + 典藏票根 + 发号 + 现场认证（免去网页再同步小程序的步骤）。典藏票根册右上「现场签到」（`tickets.js` 的 `scanCheckin`）同样兼容扫小程序码和网页二维码。**`psync` 与 `wxacode` 云函数均需重新部署，小程序需重新上传发布。**
- **观众（网站）**：用手机相机或微信扫码打开 `#checkin=影片~场次~时间窗~签到码`（`checkinPage`），点「签到 · 盖章 · 领取典藏票根」。先在本机记好观影与票根（离线也不丢），再向服务器认证；过期 / 无效时提示扫最新的码。
- **共用逻辑**：`shared/tickets.js` 的 `checkinURL` / `checkinParse` / `checkinScene` / `checkinSceneParse` / `checkinPlan`（同一天同一场已记过就沿用，同日无场次的补场次，否则新增一次观影；同日第二场票根键带 `|2`）/ `applyCheckin`。票根字段 `ci`（签到时间毫秒），`shared/psync.js` 保留并在合并时补回。测试 `tools/check-checkin.js`（随 check-companion 运行）。

## 映后嘉宾签名（2026-11-23）

映后活动结束后，嘉宾在主办方的手机 / 平板上手写签名；只有在这一场**现场认证**过的典藏票根才有：正面海报下半部分出现金色油漆笔签名（暗影 + 暖金底色 + 烫印高光，按笔速粗细变化，转动时反光；右下角留给影展限定章），背面单元名下写「映后签名 · 导演 某某」，合成图徽记与验真页也显示。

- **后端**：`backend/tickets-autograph-v1.sql`（在 issue / collect / checkin 三个文件之上执行，可重复执行）。表 `sparrow_issue.autographs`（影片、场次、第几位 0–3、姓名、身份、笔画），笔画 `[[x,y,…],…]` 为 0–1000 × 0–500 的整数，最多 80 笔、4000 点（`strokes_ok` 校验）。`tk_autograph_put(pin,f,h,i,nm,rl,st)`（st 为 null 即删除）/ `tk_autograph_list(pin,f,h)` 需要主办密钥；`tk_autograph(items)` 按典藏编号查签到记录，只给现场认证过的票根返回 `[{s, g:[{name,role,st}]}]`。只保存嘉宾姓名、身份和笔画。
- **主办方**：`#checkin-host` 选好场次后，下方「映后嘉宾签名」：填姓名、身份，嘉宾在签名板上签（2:1，`touch-action:none`），保存；已有签名可预览、删除，每场最多 4 位。同一场同一密钥不重复重画（`ciAgShown`），避免清掉正在填的姓名。
- **观众**：网站 `ticketAutographRun`（发号、封版之后）/ 小程序 `ticketstore.js` 的 `autographRun`（经 `psync` 云函数的 `autograph` 动作）。缓存按「影片|场次」存在本机（网站 `sparrow-autograph-v1`，小程序 `sk-autograph-v1`），**不随档案同步**，每台设备凭典藏编号自取。规则在 `shared/tickets.js`：`pendingAutograph`（没取过；空的 6 小时后、签到 30 天内再取，主办方可能事后补传；有签名的 3 天复查）/ `applyAutograph` / `attachAutographs`；票面 `drawAutographs` / `guestLine`。**`psync` 云函数需要重新部署**。
- 收藏册与详情页的缩略图缓存键加上 `collectSig`（发号、封版、本场序号、现场认证、满贯、隐藏款、限定、签名），这些变化后缩略图会重画（之前不会）。
- 测试 `tools/check-autograph.js`（随 check-companion 运行）。

## 上传签名照片（2026-11-23）

- 主办页 `#checkin-host` 的「映后嘉宾签名」里，签名板下方有「上传签名照片」：嘉宾在纸上签好后拍照或选图，网页在本机把签名描成和手签同样格式的笔画（0–1000 × 0–500，最多 80 笔、4000 点），显示在签名板上预览；「深浅」滑块调识别阈值（往左只留深色笔画，往右连浅色也收进来），也可以再在板上补几笔，最后照常「保存签名」（`tk_autograph_put`）。**照片本身不上传**，只保存描出的笔画；后端、小程序都没有改动。
- 描摹代码 `shared/autograph-trace.js`（`window.SparrowTrace.trace(imageData, shift)`）：灰度 → 大津法阈值（深底浅字自动反转、明暗差太小判为没有墨迹）→ 去小噪点 → 按墨迹范围采样到约 480 格 → Zhang-Suen 细化 → 沿骨架走成折线（去掉贴着长笔画的毛刺）→ 简化 + 等距重采样（票面按段长决定粗细，等距才均匀）。图片先缩到最长边 1400px。测试 `tools/check-autograph-trace.js`（随 check-companion 运行）。
- 页面提示：只上传嘉宾本人为这一场签的签名，并事先告知会用于观众的电子票根。白纸、深色笔、光线均匀时效果最好。

## 使用指南单独一页（2026-11-23）

- 「我的 › 观影护照使用指南」不再在菜单里展开，改为打开单独一页：网站 `#guide`（`js/my.js` 的 `guidePage`），小程序分包页 `/packages/collect/guide/guide`。顶部是章节胶囊，点了跳到对应章节；共 9 章（开始使用、排片与日程、专题片目与影片页、观影护照、趣味评分与图谱、典藏票根、分享与导出、数据与同步、帮助与反馈）。
- **内容在 `data/guide.json`（2026-11-24 起）**，网站与小程序共用：`chapters` 每章 `{id, t, items:[[标题, 说明, 只在哪端显示]]}`，第三项 `'web'` / `'mp'` 表示只在网站 / 小程序显示（如「添加到手机」只在网站，「微信自动同步」只在小程序）。规则在 `shared/guide.js`（`chaptersFor` / `newsFor` / `latest`）。
- **改手册不用重新上传小程序**：网站打开 `#guide` 时读 `data/guide.json`；小程序由 `getData` 云函数随首屏带回 `guide` 字段（`app.setGuide`，存本机 `sk-guide-v1`）。都取不到时用分包 `packages/collect/utils/guide.js` 末尾的兜底（`node tools/build-fallback.js` 从 `data/guide.json` 生成）。首次启用要重新部署一次 `getData` 云函数、上传一次小程序，之后只改网站即可。
- **最近更新**：`news` 数组 `[{d:'YYYY-MM-DD', t:标题, s:说明, only?:'web'|'mp'}]`，新的写在最前面。使用指南顶部显示 45 天内最多 5 条；「我的 › 观影护照使用指南」在有没看过的更新时显示「新」，打开指南后消失（看过的日期存本机：网站 `sparrow-guide-seen`，小程序 `sk-guide-seen`）。
- 英文：整句说明放 `data/i18n/en.json` 的 `ui`，短标题（≤12 字）放 `exact`（只整句匹配，避免「筛选」「评分」这类短词替换掉别处文字的一部分）。**改了指南中文，要同步改英文键**，否则英文版会显示中文。
- **每次上线新功能**：在 `data/guide.json` 的 `news` 最前面加一条（日期、标题、一两句用法），并在对应章节补或改一条说明；在 `en.json` 补英文。说明只写确实存在的功能，两端不一致的用 `only` / 第三项区分。

## 票根册查找：首页搜索、典藏筛选、从影片页直达（2026-11-23）

- **首页搜索框**：票根册标题下、筛选条上方，与片目同款（网站 `#ticket-find`，沿用 `.fsearch`；小程序 `.library-search.tk-find`）。可搜片名、导演、影院、专题、编号。筛选弹层里不再有搜索框，「筛选」格子也不再显示搜索词，只显示「已选 N 项」。网站搜索框放在 `#ticket-list` 外面，重画列表时不丢输入焦点。
- **典藏筛选**：筛选弹层最下面一组「典藏」：现场认证、嘉宾签名、已封版、隐藏款、影展限定、满贯。规则在 `shared/tickets.js` 的 `BADGES` / `badgeKeys`（一张票根可以有几项），`filterTickets` 的 `q.badge`（组内为「或」、与其他分面为「且」），`facetCounts` 返回 `badge: [{value, label, count}]`，按固定顺序、只列有票根的项。嘉宾签名每台设备凭编号自取，刚换设备时要等签名取回后才算得进去。
- **从影片页直达**：点「已盖章」弹出的菜单多一项「查看典藏票根」（网站 `data-st="tickets"` → `ticketOpenFilm`，小程序 film `stampMenu` → `/packages/collect/tickets/tickets?film=<id>`），打开票根册只看这部电影（`q.film`），每次观影一张，标签显示「《片名》 ×」；此时「待制作」和「一键生成」也只算这部。网站从「我的」菜单再进票根册时自动去掉只看这部（`ticketFilmJump`）。
- 测试 `tools/check-ticket-find.js`（筛选规则）和 `tools/check-ticket-find-mp.js`（小程序票根册页面，单独进程运行，避免往票根存储里写的数据影响后面的测试），都随 check-companion 运行。

## 我的海报（2026-11-23）

- 影片资料里有 2 张以上的图（`poster` / `posterUrl` / `stills`；本站同一张图的两种地址只算一张）时，影片页大海报角上显示「可换 N」，点开选一张（网站 `openMyPoster`，小程序 film `ppOpen`）。只改本人看到的：影片页大海报、海报墙、观影结算长图、典藏票根默认票面图（票根单独选过票面图的保持原样）。片目、排片表、专题页、分享海报仍用官方海报。
- 存储：网站 `sparrow-poster-pick-v1`（`js/core.js` 的 `filmArtwork` / `artKey` / `myPosterOf` / `setMyPoster` / `pimgMine`），小程序 `sk-poster-pick-v1`（`utils/myposter.js`），格式 `{影片id:{u,t}|{del:1,t}}`，选回官方海报写删除标记。两端用同一个比对键（本站地址去掉站点前缀和 `?v=`），所以网站选的在小程序也认。
- 同步：个人档案 `pp` 字段（`shared/psync.js` 的 `cleanPP` / `mergePP`，逐项取较新；备份恢复与清空云端一并处理）。客户端应用云端档案时合并而不是覆盖。**`psync` 与 `plan` 云函数需要重新部署**，否则小程序同步时会丢掉这一项。
- 换图需要给影片补其他海报（`stills` 数组，元素为图片地址或 `{url, label}`）。
- **海报名称（2026-11-24）**：都是官方海报，不用「备用」之类的词，按海报上的字标注：带 IMAX 的写「IMAX海报」，带 Dolby 的写「杜比海报」，此外如「插画海报」「人物海报」「重映海报」「英文海报」。主海报的名称写在影片 `posterLabel`（不写显示「主海报」），其他写在 `stills` 每项的 `label`（不写显示「海报 N」）。新名称请在 `data/i18n/en.json` 的 `exact` 补英文。网站 `filmArtItems` / `filmArtLabel`，小程序 `utils/myposter.js` 的 `items` / `label`。


## 加载与容错（2026-11-25 网站健检）

- **数据请求可缓存**：`data/` 下的 JSON（catalog、cities、lite、version、专题文件、`data/i18n/en.json`）用 `fetch(…,{cache:"no-cache"})`：每次都向服务器确认，没变时服务器回 304、不重新下载。不要改回 `no-store`（英文词典 1.2MB、lite.json 570KB 会在每次打开时整份重下）。service worker 的网络优先请求同样用 `no-cache`。
- **网络字体不阻挡首屏**：Google Fonts 样式表用 `media="print" onload="this.media='all'"` 加载；中国大陆连不上时先显示系统字体。
- **按需加载的共用脚本**：`shared/taste-report.js`（趣味图谱）、`shared/share-poster.js`（分享海报）、`shared/ticket-ocr.js`（识票）、`shared/autograph-trace.js`（签名描摹）不在 `index.html` 里加载，用 `js/core.js` 的 `loadLib(名字)` 在进入功能时加载（名字表 `LAZY_LIBS`）。以后新增只在个别页面用到的大文件，也加进这张表；首屏或同步就会用到的（如 `tickets.js`、`ticket-sketch.js`、`recap.js`、`growth.js`）不要改成按需。
- **链接失效**：`#film-<id>` / `#prog-<id>` 找不到时显示「找不到这部影片 / 这个专题」（`notFoundPage`），不再悄悄跳到片目或排片。站点根目录 `404.html` 处理 GitHub Pages 找不到的文件（已下架影片的独立页、旧分享页），并给出「在网站里查找这部影片」的链接。
- **页面标题**：每个页面的主标题用 `<h1 class="sec">`（样式与原来的 `h2.sec` 相同），一页只放一个 `h1`。
- **外链海报容错**：`tools/localize-posters.py` 从外站下载失败时，先从线上 `https://sparrowcinema.org/posters/x-<id>.jpg` 取回上次部署的同一张。
- **启动数据并行下载（2026-11-30）**：`loadData` 首次启动时 `version.json`、`catalog.json`、`cities.json`、`lite.json`、`changes.json` 同时请求（`prefetch`），不再一个接一个等往返；后台自动更新仍先只读 `version.json`，版本变了再同时取其余文件。实测服务器每个请求慢 3 秒时，首次打开从约 18 秒降到约 6 秒。
- **网络慢时先用缓存（2026-11-30，`sw.js`）**：页面和 `data/` 下的 JSON 仍是网络优先，但页面超过 `SLOW_NAV_MS`（2 秒）、数据超过 `SLOW_DATA_MS`（1.5 秒）还没回来且有上次缓存时，先用缓存画出页面；网络请求在后台继续完成并更新缓存，`boot()` 8 秒后再核对一次版本（`refreshProgrammeData`），有新排片自动更新。实测服务器慢 3 秒时，回访打开从约 18 秒降到约 4 秒。部署后带哈希的 `app.js` / `app.css` 仍是缓存优先，不受影响。
- **PR 检查**：`.github/workflows/pr-checks.yml` 在 PR 上运行与部署相同的四个检查脚本和 JS 语法检查，合并前就能看到是否会让部署失败。

## 液态玻璃（2026-12-06，网站与小程序）

- 网站底部导航（`.tabbar`）是悬浮的玻璃胶囊：`backdrop-filter` 毛玻璃 + 半透明底色 + 内侧高光描边，当前页下面有一块玻璃滑块（`.tabbar .in::before`，用 `:has(.tab:nth-child(N)[aria-current="page"])` 设 `--lg-i` 定位，切换时带回弹）。样式在 `app.css` 末尾「底栏液态玻璃」一节，浅色 / 暗色各一套。不支持毛玻璃或系统开启「降低透明度」时改用实底。
- 胶囊最宽 420px，所有屏宽都一样（覆盖了前面各断点里 `.tabbar .in` 的 max-width）；离底部 `max(8px, 安全区 - 12px)`，总高度仍在 `.app` 底部留白（72px + 安全区）以内。新增贴底的浮动元素时注意别被胶囊挡住。
- **小程序底栏改为自定义组件**：`app.json` 的 `tabBar` 加了 `"custom": true`（`list` 仍保留给 `switchTab`），底栏是 `miniprogram/custom-tab-bar/`，样式与网站一致（组件样式隔离，颜色与 `--r` 自带默认值，暗色与缩放经 `utils/cfg.js` 的 `bind` 传入 `ps`）。按当前路由点亮标签，再点当前标签回到顶部；切语言照旧 `reLaunch` 重建。原生标签栏接口（`setTabBarItem` / `setTabBarStyle`）不再调用，`app.chrome()` 留空。
- 自定义底栏浮在页面之上，四个标签页的 wxss 里设 `page{--tabh:…}` 给它留位置（`.wrap` 底部留白与「回到顶部」都加上 `--tabh`）。页面里的弹层盖不住底栏：标签页在 `onLoad` 里用 `utils/tabbar.js` 的 `watch(this, [字段])`，这些字段为真时底栏收起（排片、片目的 `selectorType`，「我的」的 `rcOpen`）。**给标签页新增弹层时，把它的开关字段加进 `watch`**。测试 `tools/check-tabbar-mp.js`（随 check-companion 运行）。
- **其他浮层同款玻璃**（两端变量同名：浅玻璃 `--glass` / `--glass-rim` / `--glass-hi` / `--glass-shade`，深玻璃 `--glass-ink` / `--glass-ink-rim`；网站在 `app.css` 末尾，小程序浅色在 `app.wxss` 末尾、暗色在 `cfg.js` 的 `DARK`）：回到顶部按钮、撤销条（网站 `#toast`，小程序 `.undo-bar`）、典藏票根册的多选导出条（网站 `.ticket-pickbar`，小程序 `.tk-pickbar`）、影片页海报区「分享影片 / 分享海报」（网站 `.fd-act`，小程序 `.hact`）、分享进入时的「主页」提示（小程序 `.home-tip`）、典藏票根册的月份吸顶标题（网站 `.ticket-month-h`，小程序 `.tk-mh`）；只有网站有的：顶栏 `.topbar`（含刘海区 `body::before`，底色 80% 比其他玻璃更实，返回按钮要清楚）、影片页章节条 `.fd-jump`、影院地图上的「街道 / 插画」切换与缩放按钮 `.vm-seg` / `.vm-zbtns`、展开影院的吸顶标题 `.vm-open`、同步提醒卡 `#safe-nudge`（小程序导航栏是原生的、地图是原生组件、同步走微信自动同步，没有对应）。新做浮在内容上的按钮或栏，直接用这几个变量。
- **小程序第三批（2026-12-07）**：弹层面板用更实的「厚玻璃」`--glass-thick`（浅 88% / 暗 90%，只透出一点模糊底色，字照样清楚）：各页筛选弹层 `.selector-panel`、影片页 `.sel-panel`、档案详情 `.ad-modal`、「我的」结算 `.rc-panel`、影片页底部弹层 `.ts-sheet`；对应遮罩加 3px 轻模糊（影片页 `page-container` 写在 `overlay-style`）。分段切换（排片「时间轴 / 清单」`.view-switch`、海报墙「网格 / 放映」`.pw-view-seg`）改成玻璃胶囊，选中项是和底栏同款的玻璃透镜（变量 `--glass-lens` / `--glass-lens-lo` / `--glass-lens-acc`）。海报上的小标签（影片页「可换 N」`.pp-badge`、海报墙票根数 `.wall-tix`）用深玻璃。都写在 `app.wxss` 末尾，用 `page .类名` 提高优先级盖过页面里的实底；暗色值在 `cfg.js` 的 `DARK`。
- **小程序第四批（2026-12-07）**：分段切换统一成玻璃胶囊 + 一块连续滑动的玻璃透镜（和底栏一样，不再逐项换背景）：WXML 容器加 `glass-seg` 类和 `style="--n:项数;--k:选中序号"`，第一个子元素是 `<view class="seg-lens" />`（`--k` 为 -1 时加 `off`）；容器是等宽网格（`grid-auto-columns:1fr`），透镜按 `--k` 平移。用在排片「时间轴 / 清单」`.view-switch` 与密度 `.dens`、中 / EN `.lang`、护照 `.fp-tabs`、外观 `.th-seg`、影院排序 `.vn-sort`、趣味四象限 `.taste-switch`（透镜加 `teal`）、海报墙 `.pw-view-seg`、影片页「我的评价」档位 `.mr-tier-seg`（透镜加 `tier t1/t2/t3`，保留档位本色，序号是 `mine.wantK`）。结算年份 `.rc-seg` 可横向滚动、不等宽，保留逐项透镜。影片页头图标签 `.unit` / `.tg` 加模糊与高光；海报墙放映环 `.pr-btn` / `.pr-zoom`、票根详情 `.te-style`、护照翻页 `.fp-nav .nb` 用浅玻璃。页面 wxss 里的实底选中样式（如 `schedule.wxss` 的 `.view-switch>view.on`）和 app.wxss 同权重时页面后加载会赢，所以 app.wxss 要多写一层选择器；新加玻璃前先比一下权重。「主页」提示的箭头不单独模糊，用 clip-path 只留上半个三角。
- **底栏点亮哪一个由页面决定（2026-12-07 修复）**：四个标签页各有一个底栏实例。每个标签页 `onShow` 第一行调 `utils/tabbar.js` 的 `TB.select(this, 序号)`（0 排片、1 专题、2 片目、3 我的），无动画地点亮自己的标签；只有在本页底栏上点别的标签（`go`）时透镜才滑动。**底栏不要再按 `getCurrentPages()` 猜路由，也不要做跨页滑动**：切页瞬间拿到的常常还是上一页，曾导致点了「专题」却亮在「片目」、透镜抖动乱跳或消失（#839 的 `globalData.tabSel` 跨页滑动已去掉）。新增标签页时同样在 `onShow` 里调 `TB.select`。底栏另记 `own`（本页标签）与 `selected`（透镜位置）：再点 `own` 才回到顶部；`switchTab` 还没回调时（`_going`）再点不算回到顶部；切页失败在 `fail` 里把透镜放回 `own`。
- **快速切换不卡、不闪另一种语言（2026-12-07）**：① 底栏文字在 `attached` 里 `setData`，透镜由 `TB.select` 每次 `setData`。**不要在 `created` 里直接改 `this.data`**：渲染层收不到，#846 这样做后真机底栏只剩一条空胶囊（#847 改回，`check-tabbar-mp` 现在按渲染层实际收到的数据断言）；② 标签页 `build()` 开头 `TB.mark(this)`，`onShow` 里只在 `TB.stale(this)` 时重建（没建过、超过 60 秒，或云端同步 `utils/sync.js` 的 `apply` 调了 `TB.touch()`）：排片、看过、想看、档案、数据变化都有 `onChange` 订阅即时重建，切回来不用整页再算（以前每次切标签都整页重建，首次进入还建两遍，「我的」每次还遍历全部场次、写两次本机存储），**给标签页加新的数据来源时，记得订阅它的变化或在改动后 `TB.touch()`**；③ 导航栏标题只在 `onLoad` 设一次，page json 的标题与之一致（「我的」是「我的观影护照」）；④ 中 / EN 胶囊的透镜等 `onLoad` 写进 `i` 后才出现（`wx:if="{{i}}"`），英文版不再先亮「中」再滑到 EN。测试在 `tools/check-tabbar-mp.js`。
- **暗色下底栏不闪白（2026-12-14）**：新标签页的底栏第一帧拿不到 `setData` 的数据，以前先按默认浅色玻璃画一帧、再由 `cfg.bind` 换成暗色，暗色下每个标签第一次打开时底栏闪一下白。现在 `attached` 的第一次 `setData` 就带上 `cfg.view()` 的外观（`dk`、`ps`）和对应颜色的图标；`ps` 还是空的那一帧整条底栏 `visibility: hidden`（`.tb.pre`），不画浅色。改底栏时别把外观拆回后面的 `setData`（`check-tabbar-mp` 会拦）。
- **整页暗色不闪白（2026-12-14）**：原生窗口底色、导航栏、下拉露出的底色按 `theme.json` 跟手机系统走，小程序里「外观」选了暗色而手机是浅色时，以前新页面第一帧按浅色画（暗色变量要等 onLoad 的 setData），原生底色要等 onShow 调接口才换，打开页面和第一次切到某个标签时整页闪一下白。现在 `app.js` 的 Page 包装在注册时调 `utils/cfg.js` 的 `reg`，把暗色变量 `ps` 和底色 `pmBg` / `pmBgt` 并进页面初始数据（换外观时 `refresh` 一并更新），每个页面的 `page-meta` 写 `background-color` / `background-color-top` / `background-color-bottom` / `root-background-color="{{pmBg}}"` 与 `background-text-style="{{pmBgt}}"`，原生栏在 onLoad 就重设。**新增页面时照抄这一行 page-meta，页面自己的 data 里不要写 `ps: ''`**（会盖掉第一帧的暗色）。初始数据里还有 `dk`（2026-12-17）：四个标签页顶部的麻雀标志按它选深色版，以前第一帧没有 `dk`，每个标签第一次打开时标志先画浅色版再换。页面切换动画开始、页面还没画出来的那一瞬间，微信仍按系统外观显示原生底色，这一点小程序改不了。测试 `tools/check-page-theme-mp.js`（随 check-companion 运行）。
- **收尾（2026-12-07）**：「我的 › 护照 › 成长」的子标签 `.gt`（等级 / 足迹 / 纪念章）也换成 `glass-seg`。必看 / 可看 / 随缘透镜改用 `--tier1/2/3`（浅色 `#8e2a22` / `#7d5a12` / `#2c6f6a`，暗色在 `cfg.js` 的 `DARK`），高光只留上缘，白字对比度都 ≥ 5.4:1（WCAG AA，`check-tabbar-mp` 会算）。**玻璃范围到此为止，不再扩大**。
- **专题页「按口味选片」（2026-12-11，用户要求，玻璃范围的唯一一次扩大）**：小程序 `pages/programme/programme.wxss` 的 `.mood-chips .chip` 改成玻璃胶囊：未选用 `--glass` 底 + `--glass-rim` 描边 + `--glass-hi` 上缘高光 + 柔和投影，选中用 `--tier1` 酒红底 + 上缘高光（白字对比度浅色 8.1:1、暗色 6.1:1），按下缩到 0.96。不加 `backdrop-filter`：按钮下面只有平的页面底色，模糊看不出区别，横向滚动里十个按钮各自模糊会让安卓滑动变卡。全局 `.chip`、网站 `.fchip` 不变。
- **专题、片目、我的的吸顶玻璃标题栏（2026-12-14，用户要求的第二次扩大）**：这三页 `navigationStyle: "custom"`，标题栏是自绘组件 `miniprogram/components/glass-nav/`（`<glass-nav title="{{L.t(i,'专题')}}" on="{{gnOn}}" />`，放在 `.brandbar` 前面）。页面顶部时透明、和页面同色；`onPageScroll` 里 `utils/glassnav.js` 的 `GN.scroll(this, e)` 在滚过 8px 时把 `gnOn` 设为真（只在变化时 setData），玻璃层用透明度淡入：`--glass-thick` 底 + 14px 模糊，底边多出 16px 并用 `mask-image` 渐隐，没有分隔线和投影；浅色 / 暗色跟着「外观」（暗色值在 `cfg.js` 的 `DARK`）。高度＝状态栏 + 与胶囊上下对齐的标题栏（`GN.geo()` / `GN.height()`），标题左右留出胶囊宽度；组件下面有同高的占位，内容不会被盖住。层级 40，低于片目筛选（1000）和「我的」结算弹层（50）。按选择器滚动的 `pageScrollTo` 要把 `offsetTop` 减去 `GN.height()`（「我的」跳到护照印章那一处已改）。状态栏文字颜色仍由 `cfg.chrome()` 的 `setNavigationBarColor` 设置。测试 `tools/check-glass-nav-mp.js`（随 check-companion 运行）。其他页面仍用原生标题栏；以后要给别的页面加，照这三页接上组件和 `GN.scroll`。
- **回弹反馈（2026-12-07）**：按下底栏标签时图标缩到 0.88（`hover-class`，不拦点击），松手按回弹曲线弹回；每次页面显示（`TB.select`），透镜在本页标签原地淡入、从 0.9 回弹到 1（约 320ms）。透镜分两层：外层 `.tb-lens` 只管 `translateX` 位置，里层 `.tb-lg` 画玻璃并做缩放动画；`pop` 在 1 / 2 之间轮换（两个同样的关键帧换名字才会重播）。只用本实例自己的状态，**不记跨页位置、不从上一页滑过来**。开了「减少动态效果」时没有这些动画。
- **放大镜透镜已撤回（2026-12-09）**：曾试过在底栏透镜里放标签副本模拟凸透镜放大 + 边缘彩虹（小程序 #860 / #861、网站 #864），用户对比支付宝录屏后不满意，两端都改回原来的玻璃滑块（保留 #862 / #865 图标切页动效）。支付宝那种透镜会真实折射、扭曲下面的页面内容，小程序没有位移滤镜、网页也没有通用办法，用副本叠放做不出同样效果，**不要再尝试**。
- **小程序分层图标（2026-12-09）**：小程序底栏图标不再用 `images/tab/*.png`（这些图只留给 `app.json` 的 `tabBar.list`），改为按网站 `index.html` 底栏 SVG 拆成几层（`custom-tab-bar/icons.js`，每层一张 24 × 24 的 SVG data URI，浅色 / 暗色、选中 / 未选中各一套），`index.wxss` 按层做和网站 `app.css`「底栏四格图标切换动效」一样的关键帧（`tl-<层名>`，a1/a2 切入、n1/n2 重复点击）。网站描线效果的换法：胶片缠绕是 r=6.5 圆上的一段弧随层转动，出片丝带和片目高光用 `clip-path` 露出。单位：网站整个图标（`<svg>`）上的 px 是 CSS px（图标 22px）→ 这里 ×46/22 `--r`；图标里各层（`<g>`）上的 px 是画布单位 → ×46/24 `--r`。**改网站底栏图标或动效时同步改这两处**，`check-tabbar-mp` 会比对路径和每个有动效的部件。按下缩小留在外层 `.tb-ic`，动效放在里层 `.tb-ib`，免得动画的 `both` 停留值盖掉按下效果。
- **降级**：不支持 `backdrop-filter` 时，底栏胶囊、回到顶部、票根导出条与月份标题、分段切换退回 `var(--surface)` 实底，撤销条、「主页」提示、海报角标退回 96% 深色（`@supports not`）；`@media (prefers-reduced-motion: reduce)` 时透镜不做回弹动画（微信没有读取该设置的接口，只在支持这条媒体查询的系统上生效）。
- **网页端液态玻璃 2.0（2026-12-07）**：`app.css` 末尾统一厚玻璃弹层、分段切换、年份多选、放映环及票根工具，`js/glass.js` 按现有选中语义与真实按钮宽高绘制单块透镜；同一路由重绘可重播滑动，新路由直接定位，原按钮与业务状态不变。字号、布局、护照纸页与甘特表头均保留；浏览器支持的降低透明度与减少动态效果分别降级。`tools/check-glass-web.js` 检查重绘和选择语义（随 check-companion 执行）。控件外框尺寸与原来一致（实测手机 / 桌面、浅色 / 暗色），玻璃不让页面变高。透镜是 `::before`，组内按钮必须 `position:relative;z-index:1`（新增分段控件要加进那条规则，否则文字被透镜盖住发白）；选择器列表里的 `:not()` 写成 `:where(:not(...))`，不然 `:is()` 会抬高权重，盖掉四象限青色、档位色等单独设置。
- 不做玻璃的：列表、表单、卡片等大段阅读的地方，以及甘特图吸顶表头（透出下面的色块会干扰影院名）。
- 小程序页面代码改动需在微信开发者工具上传新版本并提交审核；上传前在真机上看一下底栏、切换标签和打开筛选弹层时底栏收起。

## 小程序私密笔记与键盘（2026-12-11）

- 影片页私密笔记弹层在 `page-container` 里，属于固定定位，微信自带的「输入框上推」对它不起作用，iOS 键盘上方的「完成」条也不算在键盘高度里，会压住输入框。所以 `nt-ta` 设 `adjust-position="{{false}}"`、`show-confirm-bar="{{false}}"`，由 `film.js` 的 `ntKbH` 按 `bindkeyboardheightchange` 给的键盘高度给弹层加底部留白（`.ts-sheet.nt-kb`），收起键盘或关闭弹层时归零。网站的同类问题已在 #882（2026-12-10）用 `visualViewport` 修好。

## 私密笔记图片（2026-12-12）

- 小程序影片页私密笔记可加最多 6 张图片（`miniprogram/utils/note-imgs.js`）。图片用 `wx.compressImage` 压到宽约 1280、质量 80，点「保存」时才复制到 `USER_DATA_PATH/note-img/`，路径记在 `sk-note-img-v1`（按影片 id）。
- 图片**只存本机**：不进 `Notes.forCloud()`、不进 psync 档案、不进备份 JSON 和 Letterboxd 导出。不要把图片或路径塞进 `sk-notes-v1` 的笔记条目，否则会被同步和导出带走。
- 文字为空、只有图片也算一条笔记：影片页那一行显示「N 张图片」，删除笔记会连图片一起删。
- 网站的私密笔记暂不支持图片。

## 推文链接（2026-11-30，网站工具页）

- 网站 `#links`（不在导航里，直接打开 `https://sparrowcinema.org/#links`）：按专题列出每个专题和每部影片的「小程序路径」（`pages/programme/programme?id=…` / `pages/film/film?id=…`，公众号插入小程序时填页面路径）和「网页链接」（`/?go=prog-…` / `/?go=film-…`，有些 App 会去掉 `#` 后面的部分，`?go=` 由 `index.html` 换回 `#…`），点按钮即复制。可搜片名、导演或专题。代码 `js/programmes.js` 的 `linksPage`，样式 `.plk-*`（注意 `.lk-*` 是顶栏品牌标志在用的类名）。

## 小程序购票码：长按识别与点击跳转（2026-12-05）

- **长按识别**：购票码改走网站在线图（不再打进安装包）后，影片页 `image` 的 `show-menu-by-longpress` 在真机上认不出图里的小程序码（长按识别要先把图下载到本机，而小程序后台没有配置 `sparrowcinema.org` 为 downloadFile 合法域名）。现在 `miniprogram/utils/tkimg.js` 经 `getData` 云函数的 `{tk:'tickets/xxx.png'}` 动作取回图片（只允许网站 `tickets/` 下的 png / jpg，≤600KB，base64 返回），写进本机用户目录 `tk-<文件名>`，`image` 改用本地文件；本地文件保留 3 天，过期后先显示旧文件并在后台重取，取不到时仍用在线图。**`getData` 云函数需要重新部署**，小程序页面需上传新版本。
- **点击跳转**：影片可写 `ticketShortLink`（目标小程序「··· → 复制链接」得到的 `#小程序://…`）或 `ticketAppId` + `ticketPath`，可选 `ticketJumpLabel`（按钮文字，默认「去购票」）；`tickets[]` 的条目和专题同名字段同样有效。专题可写 `filmTicketShortLink`：本专题影片自带的购票码没配跳转时都用它（院线新片的码都是麻雀映画小程序，2026-12-05 用户确认），影片自己配的优先。配了跳转时点购票码或下面的按钮直接 `wx.navigateToMiniProgram`，提示为「点击跳转购票 · 也可长按识别小程序码」；没配时点击放大（`previewImage`，预览里同样可以长按识别），微信码提示「长按识别小程序码购票 · 点击放大」，其他平台照旧「XX扫码购票」。网站不在微信里，购票卡片不变。
- **专题页「购票直达」（2026-12-05）**：专题填了 `filmTicketShortLink`（目前是 2026、2027 院线新片）且未结束时，专题页多一个整行「购票直达」按钮（可用 `filmTicketJumpLabel` 改文字，`filmTicketApp` 改小程序名，默认「麻雀映画」）。小程序 `pages/programme` 的 `buyDirect` 直接 `wx.navigateToMiniProgram`，跳转失败（非用户取消）时复制短链并提示发到微信聊天里点开。网站打不开 `#小程序://` 短链：`js/programmes.js` 的 `buyDirectHTML` / `bdOpen` 弹层说明并提供「复制小程序链接」；专题另填 `filmTicketCode`（小程序码图片路径）时弹层里一并显示可扫码。不要给其他专题填 `filmTicketShortLink`，除非它们影片的购票码同样都是这一个小程序。网站英文版里要原样保留中文的文字用 `data-notr` 包住（`js/i18n.js` 跳过）。测试 `tools/check-buy-direct.js`（随 check-companion 运行）。

## 电影口味对比与刚散场顺手盖章（2026-12-07，网站与小程序同步）

- **共用逻辑**：`shared/taste-compare.js`（小程序副本 `miniprogram/utils/taste-compare.js` 由 `node tools/build-fallback.js` 复制，不要直接改小程序那份）。
- **口味对比（`#taste-compare` / 小程序轻量分包 `packages/share/taste-compare`）**：
  - 零账号、纯本机比对。采用 v2 紧凑文本编码（兼容 v1 JSON），最多收入 50 部优先精选的看过片目（评分与趣味分优先、其次最近看过）和 15 部想看（必看优先），保留真实看过总数，不含私密笔记、票根座位与同步码；默认匿名，不自动带入护照持有人姓名。
  - 新朋友或尚无交集时展开「10 秒极速勾片」，已看过的影片只展示「已在护照」状态、不在对比页提供一键移出（避免误删印章与评分）；新勾入的旧片按上映年份补记（`YYYY-01-01`），不污染当年观影结算。
  - 小程序端放在独立轻量分包 `packages/share`（不占主包配额、冷启动仅十余 KB），接上 `CFG.bind`/`CFG.chrome` 深色模式与 `--fr`/`--r` 字号缩放，海报统一走 `U.thumb(f)`，且 `onShareAppMessage` 在对比页保持标题与分享数据归属一致。
- **排片首页刚散场提醒**：`SparrowTasteCompare.recentEnded` 筛选个人排片中过去 4 小时内刚散场且尚未盖章、未忽略（`sparrow-post-dismiss-v1` / `sk-post-dismiss-v1`）的场次，点「盖章打分」幂等盖章并立即收起提示；小程序首页通过 `W.onChange` 实时刷新。
- **验证脚本**：`node tools/check-taste-compare.js`。

## Lottie 小动画（2026-12-11）

- **三段动画，网站与小程序共用**：`data/lottie/stamp.json`（盖章：印章落下压实、墨点四溅）、`reveal.json`（揭晓票根：金色光环与星芒散开）、`reel.json`（空状态：胶片盘慢转，可循环）。由 `tools/make-lottie.js` 自绘生成（纯矢量，无图片、文字和表达式，三个合计约 27KB），麻雀观影护照自有，没有第三方授权问题。改动画就改这个脚本后运行 `node tools/make-lottie.js`，再运行 `node tools/build-fallback.js`。
- **颜色**：动画里用占位色写死（纯红 = 墨色 `--accent`，纯绿 = 金色 `--gold`，纯蓝 = 灰字色 `--muted`），播放前由 `shared/lottie-fx.js` 的 `tint` 换成当前浅色 / 暗色主题的颜色；不是占位色的颜色原样保留。所以也可以直接换成别处做的 Lottie（如 LottieFiles 上**可免费商用**的动画）：同名替换 JSON 即可，但必须是纯矢量（带图片素材的小程序画布播不了，`tools/build-lottie.js` 会拒收）。缩到看不见时用 1% 而不是 0（缩放为 0 的矩阵不可逆，有的画布会整帧画不出来）。
- **在哪里播**：影片页「看过 · 盖章」和第一次打分自动盖章（网站 `js/passport.js`，小程序 `pages/film`）、现场签到成功（网站 `checkinPage`，小程序 `pages/checkin`，重复签到不播）、新票根第一次翻面揭晓（网站 `ticketRunReveal`，小程序 `ticket-edit`，隐藏款整段用金色）、票根册和海报墙空状态（海报墙只在没按专题筛选时）。
- **网站**：`js/fx.js`。播放库 `vendor/lottie/lottie_light.min.js`（lottie-web 5.13 的 SVG 精简版，MIT）和动画 JSON 都是第一次要播时才加载。`fxPlayAt(名, 元素, {k, min, max, pal})` 在元素中心叠一层播一次（不挡点击、播完移除，元素不在屏幕上就不播）；空状态写 `<div class="fx-loop" data-fx-loop="reel" aria-hidden="true">`，出现在页面上自动播、划出屏幕暂停、被移除时销毁，换主题时按新颜色重画。系统开了「减少动态效果」：一次性动画不播，空状态只显示静止的一帧。
- **小程序**：`utils/fx.js`（主包）。播放库 `packages/collect/utils/lottie.js`（lottie-miniprogram 1.0.12，MIT）和内置动画 `fx-data.js`（build-fallback 从 `data/lottie` 生成）都在 collect 分包，经 `fx-pack.js` 用 `require.async` 按需加载，不占主包。页面要放 `<canvas wx:if="{{lfx.on}}" type="2d" id="fx-cv" class="fx-cv" …>`（一次性）或 `<canvas type="2d" id="fx-loop" class="fx-loop">`（循环），调 `Fx.play(this, 名, {at: 选择器})` / `Fx.loop(this, 'reel')`；页面 `onHide` 调 `Fx.stop(this)`、`onUnload` 调 `Fx.leave(this)`。播放库的 `lottie.setup` 是全局的，同一时间只能播一段，新动画开始前会停掉旧的。
- **换动画不用重新上传小程序**：部署时 `tools/build-scale.js` 经 `tools/build-lottie.js` 的 `withLottie` 把 `data/lottie/*.json` 放进 v3 目录元数据里的云端配置（`config.lottie`），小程序 `utils/cfg.js` 的 `fxData` 读到完整动画就用它，否则用分包内置版本。只放进 v3 数据，网站上的 `data/config.json` 不变：旧版小程序走的老接口首屏已接近云函数 1MB 返回上限。`node tools/build-lottie.js` 单独检查动画文件（完整、无图片、合计 ≤120KB）。
