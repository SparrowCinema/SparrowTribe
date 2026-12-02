// 个人排片长图：转场提醒与长影院/影厅名多行折行，不截断、不重叠，画布高度与绘制一致（网站与小程序同步）。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const poster = require('../miniprogram/utils/poster.js');

function makeCtx() {
  const texts = [];
  const rects = [];
  const ctx = {
    font: '400 22px sans-serif',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    textBaseline: 'alphabetic',
    textAlign: 'left',
    measureText(s) {
      const m = /(\d+(?:\.\d+)?)px/.exec(this.font);
      const sz = m ? parseFloat(m[1]) : 22;
      let w = 0;
      for (const ch of String(s)) {
        w += /[ -~]/.test(ch) ? sz * 0.56 : sz;
      }
      return { width: w };
    },
    fillText(text, x, y) { texts.push({ text: String(text), x, y, font: this.font, fillStyle: this.fillStyle }); },
    fillRect(x, y, w, h) { rects.push({ x, y, w, h, fillStyle: this.fillStyle }); },
    beginPath() {}, moveTo() {}, lineTo() {}, arcTo() {}, arc() {}, closePath() {},
    fill() {}, stroke() {}, save() {}, restore() {}, clip() {}, drawImage() {}
  };
  return { ctx, texts, rects };
}

// 1. wrapSegLines 基本与边界用例（小程序 poster.js）
{
  const { ctx } = makeCtx();
  ctx.font = '400 22px sans-serif';
  const gapW = poster.D.W - 2 * poster.D.P - 220; // 732px

  const shortGap = '同影院 · 间隔 1 小时 10 分';
  assert.deepStrictEqual(poster.wrapSegLines(ctx, shortGap, gapW), [shortGap]);

  const tightSanya = '转场可能来不及 · 转场 → 三亚 · 星悦夏日站 · 打车约 17 分钟 · 骑行约 25 分钟（约 4.5km） · 间隔 18 分钟';
  const ls1 = poster.wrapSegLines(ctx, tightSanya, gapW);
  assert(ls1.length >= 2, '长转场提醒应折成多行');
  assert(!ls1.some(l => l.includes('…')), '转场提醒不应出现省略号截断');
  assert.equal(ls1.join(' · '), tightSanya, '折行拼接后应保留全部转场文字');
  assert(ls1.every(l => ctx.measureText(l).width <= gapW), '每一行宽度不应超出可用宽度');
  assert(ls1.some(l => l.includes('转场 → 三亚 · 星悦夏日站')), '城市与目标影院名应保持在一起');

  const normalSanya = '转场 → 三亚 · 博纳三亚大悦城 · 打车约 17 分钟 · 骑行约 25 分钟（约 4.5km） · 间隔 56 分钟';
  const ls2 = poster.wrapSegLines(ctx, normalSanya, gapW);
  assert(ls2.length >= 2, '跨影院双交通方式提示应完整折行');
  assert.equal(ls2.join(' · '), normalSanya);
  assert(ls2.every(l => ctx.measureText(l).width <= gapW));

  const qaTight = '若留步映后（约 30 分钟）转场来不及 · 转场 → 三亚 · 博纳三亚大悦城 · 打车约 17 分钟 · 骑行约 25 分钟（约 4.5km） · 间隔 40 分钟';
  const ls3 = poster.wrapSegLines(ctx, qaTight, gapW);
  assert(ls3.length >= 2);
  assert.equal(ls3.join(' · '), qaTight);
  assert(ls3.every(l => ctx.measureText(l).width <= gapW));

  const enTight = 'Transfer may be too tight · To Sanya · Bona Joy City · taxi ~17 min · bike ~25 min (~4.5 km) · gap 18 min (+ ~30 min Q&A)';
  const ls4 = poster.wrapSegLines(ctx, enTight, gapW);
  assert(ls4.length >= 2);
  assert.equal(ls4.join(' · '), enTight);
  assert(ls4.every(l => ctx.measureText(l).width <= gapW));

  // 超长单段（无 · 分隔）也应回退到按字/词折行而不溢出
  const singleLong = '同影院含映后交流以及主创对谈活动预计持续约四十五分钟请提前确认下一场开场时间以免错过入场';
  const ls5 = poster.wrapSegLines(ctx, singleLong, gapW);
  assert(ls5.length >= 2);
  assert.equal(ls5.join(''), singleLong);
  assert(ls5.every(l => ctx.measureText(l).width <= gapW));

  // 影院 + 影厅名折行完整显示
  ctx.font = '500 24px sans-serif';
  const iw2 = poster.D.W - poster.D.P - 24 - (poster.D.P + 232 + 104 + 24); // 568px
  const longVenue = '博纳国际影城三亚大悦城店 · 1号 BONA ONE杜比全景声巨幕厅';
  const vls = poster.wrapSegLines(ctx, longVenue, iw2);
  assert.deepStrictEqual(vls, ['博纳国际影城三亚大悦城店', '1号 BONA ONE杜比全景声巨幕厅']);
}

// 2. heightOf 与 draw 一致，且多行转场与长影厅不会与下一张卡片重叠
{
  const { ctx, texts, rects } = makeCtx();
  const baseDays = [{
    d: '12/04', wk: '周五', cnt: '4 场', range: '11:00 – 19:32',
    items: [
      { id: 'f1', t: '11:00', end: '12:20', cn: '头对头', dir: '加西德·戈尔马卡尼', min: 80, venue: '博纳国际影城三亚大悦城店', hall: '1号 BONA ONE杜比全景声巨幕厅', color: '#5d6b2e' },
      { id: 'f2', t: '13:30', end: '15:12', cn: '优秀卒子', dir: '史蒂芬·布塞', min: 102, venue: '博纳国际影城三亚大悦城店', hall: '1号 BONA ONE杜比全景声巨幕厅', color: '#2f6f6c',
        gap: { cls: 'ok', txt: '同影院 · 间隔 1 小时 10 分' } },
      { id: 'f3', t: '15:30', end: '17:04', cn: '亚伯拉罕的女儿们', dir: '哈纳埃尔·埃勒·尤斯菲', min: 94, venue: 'Online 星悦电影汇（三亚夏日站）', hall: '6号厅', color: '#2f6f6c',
        gap: { cls: 'tight', txt: '⚠ 转场可能来不及 · 转场 → 三亚 · 星悦夏日站 · 打车约 17 分钟 · 骑行约 25 分钟（约 4.5km） · 间隔 18 分钟' } },
      { id: 'f4', t: '18:00', end: '19:32', cn: '我造了一枚火箭，想象着你的到来', dir: '雅娜伊娜·马尔克斯', min: 92, venue: '博纳国际影城三亚大悦城店', hall: '6号激光厅', color: '#8e2a22',
        gap: { cls: 'ok', txt: '转场 → 三亚 · 博纳三亚大悦城 · 打车约 17 分钟 · 骑行约 25 分钟（约 4.5km） · 间隔 56 分钟' } }
    ]
  }];

  const hd = poster.layout(ctx, { pgs: ['第八届海南岛国际电影节'], en: false });
  const hNoCtx = poster.heightOf(baseDays, hd.HEAD);
  const hWithCtx = poster.heightOf(baseDays, hd.HEAD, ctx);
  assert(hWithCtx > hNoCtx, '多行转场与长影厅应增加画布高度');

  poster.draw(ctx, { days: baseDays, head: hd, pgs: ['第八届海南岛国际电影节'], stats: { n: 4, d: 1, hm: '6h08' } });
  const bg = rects.find(r => r.x === 0 && r.y === 0 && r.w === poster.D.W);
  assert.equal(bg.h, hWithCtx, 'draw 绘制的总高度应与 heightOf(..., ctx) 完全一致');

  // 确认两条跨影院转场提醒的尾部（间隔 18 分钟 / 间隔 56 分钟）与完整影厅名均已绘制
  const joined = texts.map(t => t.text).join('\n');
  assert(joined.includes('间隔 18 分钟'), '紧转场提醒应完整绘制末尾的间隔时间');
  assert(joined.includes('间隔 56 分钟'), '普通跨影院转场提醒应完整绘制末尾的间隔时间');
  assert(joined.includes('1号 BONA ONE杜比全景声巨幕厅'), '长影厅名应完整绘制');
  assert(!joined.includes('骑行约…') && !joined.includes('约 4.…'), '转场提醒不应被省略号截断');

  // 验证每个绘制的文字都在画布高度之内
  assert(texts.every(t => t.y > 0 && t.y < hWithCtx), '所有文字应在画布边界内');
}

// 3. 网站 js/share-export.js 与小程序保持同样折行规则，且不截断转场提醒
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'js/share-export.js'), 'utf8');
  assert(src.includes('function wrapSegLines('), 'js/share-export.js 应定义 wrapSegLines');
  assert(!src.includes("gl[0]+(gl.length>1?'…':'')"), 'js/share-export.js 不应再把转场提醒截断为单行省略号');

  const sandbox = {
    CJK: /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/,
    tr: x => x
  };
  const m1 = src.match(/function wrapLines\([\s\S]*?\n/);
  const m2 = src.match(/function wrapSegLines\([\s\S]*?\n/);
  assert(m1 && m2, '应能提取网站 wrapLines / wrapSegLines');
  vm.runInNewContext(m1[0] + m2[0], sandbox);

  const { ctx } = makeCtx();
  ctx.font = '400 22px sans-serif';
  const gapW = 1080 - 128 - 220;
  const sample = '转场可能来不及 · 转场 → 三亚 · 星悦夏日站 · 打车约 17 分钟 · 骑行约 25 分钟（约 4.5km） · 间隔 18 分钟';
  assert.deepStrictEqual(
    Array.from(sandbox.wrapSegLines(ctx, sample, gapW)),
    poster.wrapSegLines(ctx, sample, gapW),
    '网站与小程序的转场折行结果应一致'
  );
}

// 4. 小程序 plan.js 调用 poster.heightOf 时传入 canvas context
{
  const planSrc = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/plan/plan.js'), 'utf8');
  assert(/poster\.heightOf\(days,\s*head\.HEAD,\s*c\)/.test(planSrc), 'miniprogram/pages/plan/plan.js 应把 canvas context 传给 poster.heightOf');
}

console.log('PASS: personal-plan PNG poster wraps transfer reminders and long venue/hall lines completely (web + mini-program).');
