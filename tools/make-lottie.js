// 生成网站与小程序共用的 Lottie 小动画：data/lottie/stamp.json（盖章）、reveal.json（拆盲盒）、reel.json（空状态胶片盘）。
// 自绘矢量，不含图片、文字和表达式，三个文件一共十几 KB；麻雀观影护照自有，可自由使用。
// 颜色用占位色写死：纯红 = 墨色（--accent）、纯绿 = 金色（--gold）、纯蓝 = 灰字色（--muted），
// 播放前由 shared/lottie-fx.js 的 tint 换成当前浅色 / 暗色主题的颜色。以后想换成别处做的 Lottie，直接替换同名 JSON 即可（颜色不是占位色就原样播放）。
// 用法：node tools/make-lottie.js
const fs = require('fs'), path = require('path');
const out = path.join(__dirname, '..', 'data', 'lottie');
const INK = [1, 0, 0, 1], GOLD = [0, 1, 0, 1], MUTED = [0, 0, 1, 1];
const r2 = n => Math.round(n * 100) / 100;
// 缩到“看不见”时用 1% 而不是 0：缩放为 0 的矩阵不可逆，有的画布实现（如 cairo）会因此整帧画不出来
const Z = 1;

// —— 关键帧（旧版 s/e 格式，lottie-web 5.5（小程序版）到 5.13 都能播） ——
const EASE = { o: { x: [0.33], y: [0] }, i: { x: [0.2], y: [1] } }; // 缓出
const IN = { o: { x: [0.55], y: [0] }, i: { x: [0.8], y: [0.6] } };  // 加速落下
const LIN = { o: { x: [0], y: [0] }, i: { x: [1], y: [1] } };
const st = v => ({ a: 0, k: v });
// anim([[帧, 值, 缓动?], …])：值可以是数字或数组
function anim(keys) {
  const arr = v => (Array.isArray(v) ? v.map(r2) : [r2(v)]);
  return {
    a: 1,
    k: keys.map(([t, v, ez], i) => {
      if (i === keys.length - 1) return { t, s: arr(v) };
      const e = ez || EASE;
      return { t, s: arr(v), e: arr(keys[i + 1][1]), o: e.o, i: e.i };
    }),
  };
}
const tr = (o = {}) => ({ ty: 'tr', p: o.p || st([0, 0]), a: st([0, 0]), s: o.s || st([100, 100]), r: o.r || st(0), o: o.o || st(100), sk: st(0), sa: st(0) });
const ell = d => ({ ty: 'el', d: 1, p: st([0, 0]), s: st([d, d]) });
const rect = (w, h, rr) => ({ ty: 'rc', d: 1, p: st([0, 0]), s: st([w, h]), r: st(rr || 0) });
const fill = (c, o) => ({ ty: 'fl', c: st(c), o: o == null ? st(100) : (typeof o === 'number' ? st(o) : o), r: 1 });
const stroke = (c, w, o) => ({ ty: 'st', c: st(c), o: o == null ? st(100) : (typeof o === 'number' ? st(o) : o), w: typeof w === 'number' ? st(w) : w, lc: 2, lj: 2, ml: 4 });
const group = (nm, items, t) => ({ ty: 'gr', nm, it: items.concat([tr(t)]) });
// 闭合折线路径
const poly = pts => ({ ty: 'sh', d: 1, ks: st({ i: pts.map(() => [0, 0]), o: pts.map(() => [0, 0]), v: pts.map(p => p.map(r2)), c: true }) });
function star(n, R, r) { const pts = []; for (let k = 0; k < n * 2; k++) { const a = -Math.PI / 2 + k * Math.PI / n, rr = k % 2 ? r : R; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); } return poly(pts); }
// 四角星芒：直线顶点 + 向内收的曲线腰身
function sparkle(R) {
  const v = [[0, -R], [R, 0], [0, R], [-R, 0]], t = v.map(p => [r2(-p[0] * 0.55), r2(-p[1] * 0.55)]);
  return { ty: 'sh', d: 1, ks: st({ v, i: t, o: t, c: true }) };
}
function layer(ind, nm, shapes, ks, ip, op) {
  return { ddd: 0, ind, ty: 4, nm, sr: 1, ao: 0, ip, op, st: 0, bm: 0, shapes,
    ks: Object.assign({ o: st(100), r: st(0), p: st([0, 0, 0]), a: st([0, 0, 0]), s: st([100, 100, 100]) }, ks) };
}
const doc = (nm, w, h, op, layers) => ({ v: '5.5.7', fr: 30, ip: 0, op, w, h, nm, ddd: 0, assets: [], layers: layers.map((l, i) => Object.assign(l, { ind: i + 1 })) });
const pol = (a, rad) => [Math.cos(a) * rad, Math.sin(a) * rad];

// —— 1. 盖章（240×240，1.2 秒）：印章从上方落下压实，墨点四溅，停一下后淡出 ——
function makeStamp() {
  const W = 240, C = [W / 2, W / 2, 0], OP = 36, HIT = 7;
  const seal = layer(0, 'seal', [
    group('outer', [ell(150), stroke(INK, 7)]),
    group('inner', [ell(122), stroke(INK, 2.4)]),
    group('star', [star(5, 31, 12.5), fill(INK)]),
    group('dotL', [ell(7), fill(INK)], { p: st([-68, 0]) }),
    group('dotR', [ell(7), fill(INK)], { p: st([68, 0]) }),
  ], {
    p: st(C),
    s: anim([[0, [150, 150, 100], IN], [HIT, [92, 92, 100]], [HIT + 3, [104, 104, 100]], [HIT + 6, [100, 100, 100]]]),
    r: anim([[0, -16, IN], [HIT, -9]]),
    o: anim([[0, 0, LIN], [4, 100, LIN], [27, 100, LIN], [OP, 0]]),
  }, 0, OP);
  const N = 10, dots = [];
  for (let k = 0; k < N; k++) {
    const a = k / N * Math.PI * 2 + (k % 2 ? 0.18 : -0.1), d = k % 3 === 0 ? 13 : k % 3 === 1 ? 9 : 7, far = 104 + (k % 4) * 7;
    dots.push(group('d' + k, [ell(d), fill(INK)], {
      p: anim([[HIT, pol(a, 66)], [HIT + 12, pol(a, far)]]),
      s: anim([[HIT, [100, 100]], [HIT + 3, [115, 115]], [HIT + 13, [Z, Z]]]),
    }));
  }
  const splash = layer(0, 'splash', dots, { p: st(C), o: anim([[HIT - 1, 0, LIN], [HIT, 90, LIN], [HIT + 13, 90]]) }, HIT - 1, HIT + 14);
  const shadow = layer(0, 'press', [group('ring', [ell(150), fill(INK)])], {
    p: st(C), s: anim([[HIT, [70, 70, 100]], [HIT + 10, [128, 128, 100]]]), o: anim([[HIT, 22], [HIT + 10, 0]]),
  }, HIT, HIT + 11);
  return doc('sparrow-stamp', W, W, OP, [seal, splash, shadow]);
}

// —— 2. 拆盲盒（300×300，1.35 秒）：中心一闪，金色光环扩开，星芒和光点向外飞散 ——
function makeReveal() {
  const W = 300, C = [W / 2, W / 2, 0], OP = 40, L = [];
  L.push(layer(0, 'glint', [group('g', [sparkle(46), fill(GOLD)])], {
    p: st(C), s: anim([[0, [Z, Z, 100]], [6, [120, 120, 100]], [15, [Z, Z, 100]]]), r: anim([[0, 0, LIN], [15, 45]]),
  }, 0, 16));
  L.push(layer(0, 'ring', [group('r', [ell(100), stroke(GOLD, anim([[0, 9], [18, 1]]))])], {
    p: st(C), s: anim([[1, [25, 25, 100]], [18, [255, 255, 100]]]), o: anim([[1, 0, LIN], [4, 90], [18, 0]]),
  }, 1, 19));
  const sp = [];
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * Math.PI * 2 + 0.3, t0 = 2 + (k % 3), far = 112 + (k % 2) * 18, R = k % 2 ? 11 : 15;
    sp.push(group('s' + k, [sparkle(R), fill(k % 2 ? INK : GOLD)], {
      p: anim([[t0, pol(a, 22)], [t0 + 16, pol(a, far)]]),
      s: anim([[t0, [Z, Z]], [t0 + 6, [115, 115]], [t0 + 26, [Z, Z]]]),
      r: anim([[t0, 0, LIN], [t0 + 26, k % 2 ? -90 : 90]]),
    }));
  }
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * Math.PI * 2 + 0.72, t0 = 4 + (k % 2);
    sp.push(group('p' + k, [ell(k % 2 ? 5 : 7), fill(GOLD)], {
      p: anim([[t0, pol(a, 30)], [t0 + 18, pol(a, 84 + (k % 3) * 10)]]),
      s: anim([[t0, [100, 100]], [t0 + 22, [Z, Z]]]),
    }));
  }
  L.unshift(layer(0, 'sparks', sp, { p: st(C) }, 0, OP));
  return doc('sparrow-reveal', W, W, OP, L);
}

// —— 3. 空状态胶片盘（160×160，4 秒一圈，可循环）：胶片盘慢慢转（转 72° 正好回到原样），右上方一颗小星芒闪一下 ——
function makeReel() {
  const W = 160, OP = 120, holes = [];
  for (let k = 0; k < 5; k++) holes.push(group('h' + k, [ell(20), fill(MUTED)], { p: st(pol(-Math.PI / 2 + k * Math.PI * 2 / 5, 27)) }));
  const reel = layer(0, 'reel', [
    group('rim', [ell(94), stroke(MUTED, 5)]),
    group('holes', holes),
    group('hub', [ell(14), fill(INK)]),
  ], { p: st([74, 80, 0]), r: anim([[0, 0, LIN], [OP, 72]]) }, 0, OP);
  const strip = layer(0, 'strip', [
    group('band', [rect(46, 13, 2), fill(MUTED, 55)], { p: st([0, 0]) }),
    group('tail', [rect(14, 13, 2), fill(MUTED, 30)], { p: st([33, 0]) }),
  ], { p: st([100, 124, 0]), r: st(-8) }, 0, OP);
  const tw = layer(0, 'twinkle', [group('t', [sparkle(9), fill(INK)])], {
    p: st([128, 38, 0]),
    s: anim([[0, [Z, Z, 100], LIN], [60, [Z, Z, 100]], [76, [100, 100, 100]], [96, [Z, Z, 100], LIN], [OP, [Z, Z, 100]]]),
    r: anim([[60, 0, LIN], [96, 60]]),
  }, 0, OP);
  return doc('sparrow-reel', W, W, OP, [tw, strip, reel]);
}

fs.mkdirSync(out, { recursive: true });
const all = { stamp: makeStamp(), reveal: makeReveal(), reel: makeReel() };
for (const [k, v] of Object.entries(all)) {
  const s = JSON.stringify(v);
  fs.writeFileSync(path.join(out, k + '.json'), s + '\n');
  console.log('data/lottie/' + k + '.json', (s.length / 1024).toFixed(1) + ' KB');
}
