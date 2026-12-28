# 票根片名字体

`runzhijia-kangxi.ttf`：润植家康熙字典美化体（Regular，ver1.30），润植家艺术工作室出品，http://www.runzhijia.art 。
官方声明可免费个人与商业使用（来源：润植家艺术工作公众号）。

网站和小程序不直接加载这个 6MB 的原字体：`tools/build-title-font.py` 只取片名里用到的字，
生成 `fonts/ticket-title.woff2` / `fonts/ticket-title.woff`（几百 KB），部署时自动重新生成。

# 全站标题衬线与等宽数字字体（网站自托管子集）

- `fonts/display-serif.woff2`（`SparrowSerif`）：由系统 `Noto Serif CJK SC Bold`（SIL Open Font License 1.1）经 `tools/build-display-font.py` 按全站专题名、片名与界面标题子集化生成（约 589 KB），使中国大陆用户无需连接 Google Fonts 即可直接呈现统一的宋体标题质感。
- `fonts/mono-num.woff2` / `fonts/mono-num-bold.woff2`（`SparrowMono`）：由 `Liberation Mono`（SIL Open Font License 1.1）按 ASCII 与常用排版符号子集化生成（各约 5 KB），离线或网络受限时保证时间、日期与场次数字等宽对齐。

