// 生成 2027 鹿特丹国际电影节（第56届）首批 10 部世界首映影片的 600×900 竖版影展海报卡。
// 官网剧照受 Cloudflare 保护无法直接拉取，先以荷兰现代主义/75B 风格影展海报卡呈现，后续可随时替换为官方正式海报。
// 用法：CHROME=/usr/bin/google-chrome node tools/make-iffr27-posters.js
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
const chrome = process.env.CHROME || '/usr/bin/google-chrome';

const FILMS = [
  { id: 'iffr27-in-the-name-of-galeela', cn: '以加利拉之名', en: 'IN THE NAME OF GALEELA', orig: 'علشان خاطر جليلة', dir: 'Mohamed El Zayat', c: 'EGYPT · 110\'', sec: 'BRIGHT FUTURE', bg: '#1e2a38', ac: '#f2a65a', ac2: '#e07a5f' },
  { id: 'iffr27-kids-go-free', cn: '儿童免票', en: 'KIDS GO FREE', orig: 'USA · TAIWAN · JAPAN', dir: 'Ben Hicks', c: 'USA / TW / JP · 95\'', sec: 'BRIGHT FUTURE', bg: '#1b2d2a', ac: '#81b29a', ac2: '#f2cc8f' },
  { id: 'iffr27-the-muglur', cn: '怪灵契约', en: 'THE MUGLUR', orig: 'EL MUGLUR', dir: 'Lucila Las Heras', c: 'MEXICO / ARGENTINA · 93\'', sec: 'BRIGHT FUTURE', bg: '#1e1624', ac: '#d96b43', ac2: '#e9c46a' },
  { id: 'iffr27-portrait-of-a-young-criminal', cn: '青年罪犯肖像', en: 'PORTRAIT OF A YOUNG CRIMINAL', orig: 'NEPAL · USA · B&W', dir: 'Parbat Chapagai', c: 'NEPAL / USA · 134\'', sec: 'BRIGHT FUTURE', bg: '#141416', ac: '#e5e5e5', ac2: '#ff5a36' },
  { id: 'iffr27-ali-and-bens-spicy-meats', cn: '阿里与本的香辣肉铺', en: "ALI AND BEN'S SPICY MEATS", orig: 'CURI MAKAN', dir: 'Feisal & Iskander Azizuddin', c: 'MALAYSIA · 72\'', sec: 'HARBOUR', bg: '#2b1216', ac: '#ff4d2e', ac2: '#ffbe0b' },
  { id: 'iffr27-karl-marx-luanda', cn: '卡尔·马克思，罗安达', en: 'KARL MARX, LUANDA', orig: 'ANGOLA · PORTUGAL', dir: 'Kiluanji Kia Henda', c: 'ANGOLA / PT · 75\'', sec: 'HARBOUR', bg: '#1a1c19', ac: '#e63946', ac2: '#ffb703' },
  { id: 'iffr27-the-lapse', cn: '空文', en: 'THE LAPSE', orig: '空文 · ESSAY FILM', dir: 'Rita Hui Nga Shu', c: 'TAIWAN / UK · 71\'', sec: 'HARBOUR', bg: '#131b26', ac: '#5fa8d3', ac2: '#e0e7ff' },
  { id: 'iffr27-tehran-obscure-atelier', cn: '德黑兰：欲望的幽暗画室', en: 'TEHRAN THE OBSCURE ATELIER OF DESIRE', orig: 'IRAN · DOCUMENTARY', dir: 'Ali Bakhtiari', c: 'IRAN · 85\'', sec: 'HARBOUR', bg: '#211a16', ac: '#d4a373', ac2: '#e76f51' },
  { id: 'iffr27-waiting-room', cn: '候诊室', en: 'WAITING ROOM', orig: 'LES TÉMOINS', dir: 'Omer Shamir', c: 'FRANCE · 76\'', sec: 'HARBOUR', bg: '#192128', ac: '#c9ada7', ac2: '#f2e9e4' },
  { id: 'iffr27-yiannis', cn: '扬尼斯', en: 'YIANNIS', orig: 'CYPRUS · GREECE', dir: 'Kyros Papavassiliou', c: 'CYPRUS / GR · 100\'', sec: 'HARBOUR', bg: '#152230', ac: '#4ea8de', ac2: '#f4a261' }
];

const htmlOf = (f, idx) => `<!doctype html><meta charset=utf8><style>
*{box-sizing:border-box;margin:0}
body{width:600px;height:900px;overflow:hidden;position:relative;background:${f.bg};color:#fff;font-family:"Noto Sans CJK SC","Noto Sans SC",sans-serif}
.art{position:absolute;inset:0;overflow:hidden}
.c1{position:absolute;right:-90px;top:90px;width:420px;height:420px;border-radius:50%;background:radial-gradient(circle,${f.ac}44 0%,transparent 70%)}
.c2{position:absolute;left:-110px;bottom:140px;width:360px;height:360px;border-radius:50%;background:radial-gradient(circle,${f.ac2}33 0%,transparent 70%)}
.slash{position:absolute;right:-40px;top:0;width:190px;height:900px;background:${f.ac};opacity:.16;transform:skewX(-12deg)}
.grid{position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.07) 1px,transparent 1px);background-size:24px 24px}
.frame{position:absolute;inset:28px;border:1.5px solid rgba(255,255,255,.16);display:flex;flex-direction:column;justify-content:space-between;padding:34px 36px}
.top{display:flex;justify-content:space-between;align-items:center;font:700 15px/1 "DejaVu Sans Mono",monospace;letter-spacing:.16em;color:${f.ac}}
.pill{border:1.5px solid ${f.ac};padding:7px 14px;border-radius:999px;font-size:13px}
.mid{margin-top:auto;margin-bottom:auto;padding:24px 0}
.orig{font:600 16px/1.4 "DejaVu Sans Mono",monospace;letter-spacing:.14em;color:${f.ac2};opacity:.92;margin-bottom:18px}
h1{font-family:"Noto Serif CJK SC","Noto Serif SC",serif;font-weight:900;font-size:${f.cn.length <= 4 ? 72 : f.cn.length <= 7 ? 56 : 44}px;line-height:1.15;color:#fff;letter-spacing:.03em;margin-bottom:20px}
.en{font:700 ${f.en.length > 26 ? 20 : 24}px/1.25 "DejaVu Sans Mono",monospace;letter-spacing:.06em;color:rgba(255,255,255,.88)}
.bar{width:84px;height:5px;background:${f.ac};margin:28px 0 22px}
.dir{font-size:21px;font-weight:600;color:rgba(255,255,255,.9)}
.bot{border-top:1px solid rgba(255,255,255,.18);padding-top:20px;display:flex;justify-content:space-between;align-items:flex-end;font:600 14px/1.5 "DejaVu Sans Mono",monospace;letter-spacing:.1em;color:rgba(255,255,255,.72)}
.bot strong{display:block;color:#fff;font-size:16px;letter-spacing:.14em}
.idx{font:900 44px/1 "DejaVu Sans Mono",monospace;color:${f.ac};opacity:.45}
</style>
<div class="art"><div class="grid"></div><div class="slash"></div><div class="c1"></div><div class="c2"></div></div>
<div class="frame">
  <div class="top"><span>IFFR 2027 · 56TH</span><span class="pill">${f.sec}</span></div>
  <div class="mid">
    <div class="orig">${f.orig}</div>
    <h1>${f.cn}</h1>
    <div class="en">${f.en}</div>
    <div class="bar"></div>
    <div class="dir">${f.dir}</div>
  </div>
  <div class="bot">
    <div><strong>WORLD PREMIERE</strong>${f.c}</div>
    <div class="idx">${String(idx + 1).padStart(2, '0')}</div>
  </div>
</div>`;

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sparrow-iffr27-'));
FILMS.forEach((f, idx) => {
  const htmlPath = path.join(tmpDir, `${f.id}.html`);
  const pngPath = path.join(tmpDir, `${f.id}.png`);
  const outPath = path.join(root, 'posters', `${f.id}.jpg`);
  fs.writeFileSync(htmlPath, htmlOf(f, idx), 'utf8');
  execFileSync(chrome, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--window-size=600,900', `--screenshot=${pngPath}`, `file://${htmlPath}`
  ], { stdio: 'ignore' });
  execFileSync('python3', [
    '-c',
    `from PIL import Image; Image.open(${JSON.stringify(pngPath)}).convert('RGB').save(${JSON.stringify(outPath)}, 'JPEG', quality=88, optimize=True)`
  ]);
  console.log('wrote', outPath);
});
fs.rmSync(tmpDir, { recursive: true, force: true });
