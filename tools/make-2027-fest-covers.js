// 生成「2027年圣丹斯电影节」与「2027鹿特丹国际电影节」专题头图（1860×660，中/英两版）。
// 无额外 npm 依赖，直接调用系统 Chrome 无头截图并由 Python PIL 转高质量 JPEG。
// 用法：CHROME=/usr/bin/google-chrome node tools/make-2027-fest-covers.js
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
const chrome = process.env.CHROME || '/usr/bin/google-chrome';

const sundanceHTML = lang => `<!doctype html><meta charset=utf8><style>
*{box-sizing:border-box;margin:0}
body{width:1860px;height:660px;overflow:hidden;position:relative;font-family:"Noto Sans CJK SC","Noto Sans SC",sans-serif;
background:linear-gradient(135deg,#121824 0%,#1f2b3d 48%,#3b3340 78%,#6e4632 100%)}
.glow{position:absolute;right:-80px;top:-140px;width:900px;height:900px;border-radius:50%;
background:radial-gradient(circle,rgba(245,183,0,.38) 0%,rgba(232,126,53,.16) 42%,transparent 70%)}
.grain{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(255,255,255,.018) 0 2px,transparent 2px 4px)}
svg.mountains{position:absolute;right:0;bottom:0;width:1180px;height:560px;opacity:.95}
.txt{position:absolute;left:118px;top:82px;color:#fff;z-index:2}
.tag{display:inline-flex;align-items:center;gap:14px;font:700 28px/1 "DejaVu Sans Mono",monospace;letter-spacing:.18em;color:#f5c542;text-transform:uppercase}
.tag i{display:inline-block;width:36px;height:4px;background:#f5c542}
h1{font-family:"Noto Serif CJK SC","Noto Serif SC",serif;font-weight:900;font-size:${lang === 'zh' ? 124 : 90}px;line-height:1.08;margin-top:22px;color:#fffaf0;text-shadow:0 6px 28px rgba(0,0,0,.45);letter-spacing:${lang === 'zh' ? '.03em' : '-.01em'}}
.bar{width:132px;height:6px;background:linear-gradient(90deg,#f5c542,#e87a35);margin:24px 0 20px}
.en{font:600 28px/1.3 "DejaVu Sans Mono",monospace;letter-spacing:.12em;color:#f7d88b}
.meta{margin-top:34px;font-weight:700;font-size:38px;line-height:1.4;color:#fff5e1;text-shadow:0 2px 12px rgba(0,0,0,.4)}
.meta small{display:block;font-size:26px;font-weight:500;color:rgba(255,245,225,.82);margin-top:4px}
.badge{position:absolute;right:96px;top:76px;border:2px solid rgba(245,197,66,.55);border-radius:999px;padding:14px 30px;color:#f7d88b;font:700 24px/1 "DejaVu Sans Mono",monospace;letter-spacing:.14em;background:rgba(18,24,36,.48);z-index:3}
</style>
<div class="glow"></div><div class="grain"></div>
<svg class="mountains" viewBox="0 0 1180 560" fill="none">
  <circle cx="885" cy="175" r="88" fill="#f5c542" opacity="0.92"/>
  <circle cx="885" cy="175" r="145" fill="#f5c542" opacity="0.14"/>
  <polygon points="180,560 440,210 620,560" fill="#232d40" opacity="0.72"/>
  <polygon points="410,560 665,135 885,560" fill="#18202f" opacity="0.88"/>
  <polygon points="665,135 745,285 690,265 640,305 600,255" fill="#f5c542" opacity="0.22"/>
  <polygon points="690,560 955,195 1180,480 1180,560" fill="#101622"/>
  <polygon points="955,195 1030,300 975,285 935,320" fill="#e87a35" opacity="0.28"/>
  <rect x="0" y="546" width="1180" height="14" fill="#f5c542" opacity="0.75"/>
</svg>
<div class="badge">${lang === 'zh' ? 'BOULDER DEBUT · 2027' : 'BOULDER, COLORADO DEBUT'}</div>
<div class="txt">
  <div class="tag"><i></i>2027 SUNDANCE</div>
  <h1>${lang === 'zh' ? '圣丹斯电影节' : 'Sundance Film Festival'}</h1>
  <div class="bar"></div>
  <div class="en">${lang === 'zh' ? 'SUNDANCE FILM FESTIVAL · BOULDER, COLORADO' : 'IN-PERSON & ONLINE · INDEPENDENT CINEMA'}</div>
  <div class="meta">${lang === 'zh' ? '科罗拉多州博尔德 · 2027.01.21 – 01.31' : 'Boulder, Colorado · Jan 21 – 31, 2027'}<small>${lang === 'zh' ? '首届落地博尔德 · 线上放映 01.28 – 01.31' : 'Inaugural Boulder Edition · Online Jan 28 – 31'}</small></div>
</div>`;

const iffrHTML = lang => `<!doctype html><meta charset=utf8><style>
*{box-sizing:border-box;margin:0}
body{width:1860px;height:660px;overflow:hidden;position:relative;font-family:"Noto Sans CJK SC","Noto Sans SC",sans-serif;
background:linear-gradient(125deg,#0f1218 0%,#171b24 55%,#271812 100%)}
.accent{position:absolute;right:-60px;top:-60px;width:820px;height:780px;background:linear-gradient(150deg,#ff6a1a 0%,#ff3d2e 55%,#c41e3a 100%);transform:skewX(-14deg);opacity:.94}
.stripes{position:absolute;right:480px;top:0;width:240px;height:660px;transform:skewX(-14deg);
background:repeating-linear-gradient(90deg,rgba(255,106,26,.22) 0 18px,transparent 18px 42px)}
.grid{position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.06) 1px,transparent 1px);background-size:28px 28px}
.num{position:absolute;right:88px;bottom:48px;font:900 250px/0.85 "DejaVu Sans Mono",monospace;color:rgba(15,18,24,.22);letter-spacing:-.04em;z-index:2}
.tiger-tag{position:absolute;right:96px;top:76px;background:#0f1218;color:#ffb347;padding:16px 32px;font:700 26px/1 "DejaVu Sans Mono",monospace;letter-spacing:.16em;z-index:3}
.txt{position:absolute;left:118px;top:82px;color:#fff;z-index:3;max-width:1080px}
.tag{display:inline-flex;align-items:center;gap:14px;font:700 28px/1 "DejaVu Sans Mono",monospace;letter-spacing:.18em;color:#ff7b2c}
.tag i{display:inline-block;width:36px;height:4px;background:#ff7b2c}
h1{font-family:"Noto Serif CJK SC","Noto Serif SC",serif;font-weight:900;font-size:${lang === 'zh' ? 114 : 84}px;line-height:1.08;margin-top:22px;color:#ffffff;text-shadow:0 6px 28px rgba(0,0,0,.45);letter-spacing:${lang === 'zh' ? '.02em' : '-.01em'}}
.bar{width:132px;height:6px;background:#ff6a1a;margin:24px 0 20px}
.en{font:600 27px/1.3 "DejaVu Sans Mono",monospace;letter-spacing:.09em;color:#ffbe85}
.meta{margin-top:34px;font-weight:700;font-size:38px;line-height:1.4;color:#f5f7fa}
.meta small{display:block;font-size:26px;font-weight:500;color:rgba(245,247,250,.78);margin-top:4px}
</style>
<div class="grid"></div><div class="stripes"></div><div class="accent"></div>
<div class="num">56</div>
<div class="tiger-tag">IFFR · 56TH EDITION</div>
<div class="txt">
  <div class="tag"><i></i>2027 ROTTERDAM</div>
  <h1>${lang === 'zh' ? '鹿特丹国际电影节' : 'IFFR Rotterdam 2027'}</h1>
  <div class="bar"></div>
  <div class="en">INTERNATIONAL FILM FESTIVAL ROTTERDAM</div>
  <div class="meta">${lang === 'zh' ? '荷兰鹿特丹 · 2027.01.28 – 02.07' : 'Rotterdam, Netherlands · Jan 28 – Feb 7, 2027'}<small>${lang === 'zh' ? '第 56 届 · 完整片单 12.16 发布 · 排片 01.07 上线' : '56th Edition · Full Programme Dec 16 · Schedule Jan 7'}</small></div>
</div>`;

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sparrow-covers-'));
const specs = [
  ['sundance-2027', sundanceHTML],
  ['iffr-2027', iffrHTML]
];

for (const [id, fn] of specs) {
  for (const lang of ['zh', 'en']) {
    const htmlPath = path.join(tmpDir, `${id}-${lang}.html`);
    const pngPath = path.join(tmpDir, `${id}-${lang}.png`);
    const outPath = path.join(root, 'programmes', `${id}${lang === 'en' ? '-en' : ''}.jpg`);
    fs.writeFileSync(htmlPath, fn(lang), 'utf8');
    execFileSync(chrome, [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--hide-scrollbars',
      '--window-size=1860,660',
      `--screenshot=${pngPath}`,
      `file://${htmlPath}`
    ], { stdio: 'ignore' });
    execFileSync('python3', [
      '-c',
      `from PIL import Image; Image.open(${JSON.stringify(pngPath)}).convert('RGB').save(${JSON.stringify(outPath)}, 'JPEG', quality=90, optimize=True)`
    ]);
    console.log('wrote', outPath);
  }
}
fs.rmSync(tmpDir, { recursive: true, force: true });
