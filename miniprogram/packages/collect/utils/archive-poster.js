/* 由 tools/build-fallback.js 从 shared/archive-poster.js 复制，请改 shared/archive-poster.js 后重新运行。 */
/* 麻雀观影护照 · 排片档案战报长图（2026-12-03，第二版）
 * 网站直接加载（window.SparrowArchivePoster）；小程序副本 miniprogram/packages/collect/utils/archive-poster.js 由 node tools/build-fallback.js 复制，不要直接改那份。
 * 只依赖 2d 画布接口。页脚沿用观影结算的 footer（shared/recap.js，调用时传进来）。
 *
 * size(c, o) → 画布高度；draw(c, o, recap)。o：
 *   title, range, note, kicker
 *   stats: [[值, 标签] × 4]，heat: [每天场次]，recs: '单日最多 4 场 · …'，cmp: '理想 18 场 → 最终 16 场 · …'（可选）
 *   days: [{ d:'11/6', wk:'周五', items:[{ t, title, ed, place, st:'seen'|'check'|'skip'|'plan', score }] }]
 *   页脚：qr / qrImg、marks、url、T、en（同 recap.footer）
 */
(function (root) {
  var SERIF = '"Noto Serif SC","Songti SC",serif', SANS = '"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif', MONO = '"IBM Plex Mono",Menlo,monospace';
  var C = { paper: '#efe6d4', card: '#f8f2e6', ink: '#2b2117', muted: '#7a6a55', line: '#d8cbb1', red: '#8e2a22', gold: '#b8924a' };
  var W = 1080, P = 64, ROW = 96, MAX_ROWS = 80, FOOT = 420, CJK = /[　-〿㐀-鿿＀-￯]/;

  function wrap(c, text, max) {
    text = String(text || ''); var out = [], line = '';
    if (!CJK.test(text) && /\s/.test(text)) { text.split(/\s+/).forEach(function (w) { var t = line ? line + ' ' + w : w; if (c.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; }); }
    else { for (var i = 0; i < text.length; i++) { var ch = text[i]; if (c.measureText(line + ch).width > max && line) { out.push(line); line = ch; } else line += ch; } }
    if (line) out.push(line); return out;
  }
  function clip(c, t, max) { var ls = wrap(c, t, max); return ls.length > 1 ? ls[0] + '…' : (ls[0] || ''); }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

  // 同一套排版：draw 为 false 时只算高度
  function layout(c, o, d, R) {
    var T = o.T || function (x) { return x; }, y = 0, rows = 0;
    if (d) { c.fillStyle = C.paper; c.fillRect(0, 0, W, c.canvas ? c.canvas.height : 99999); }
    // 页眉
    y = 96; if (d) { c.fillStyle = C.red; c.font = '600 22px ' + MONO; c.fillText(o.kicker || 'SPARROW FILM PASSPORT · PLAN ARCHIVE', P, y); }
    c.font = '900 60px ' + SERIF; var tl = wrap(c, o.title || '', W - 2 * P).slice(0, 2);
    tl.forEach(function (l) { y += 78; if (d) { c.fillStyle = C.ink; c.fillText(l, P, y); } });
    if (o.range) { y += 48; if (d) { c.fillStyle = C.muted; c.font = '400 26px ' + SANS; c.fillText(clip(c, o.range, W - 2 * P), P, y); } }
    if (o.note) { c.font = 'italic 400 28px ' + SERIF; var nl = wrap(c, '“' + o.note + '”', W - 2 * P).slice(0, 3); y += 20; nl.forEach(function (l) { y += 42; if (d) { c.fillStyle = C.ink; c.fillText(l, P, y); } }); }
    // 四个数字
    y += 40; var sw = (W - 2 * P - 3 * 16) / 4, sh = 150;
    (o.stats || []).slice(0, 4).forEach(function (s, i) {
      if (!d) return; var x = P + i * (sw + 16); c.fillStyle = C.card; rr(c, x, y, sw, sh, 18); c.fill();
      c.fillStyle = i === 1 ? C.red : C.ink; c.font = '700 56px ' + MONO; c.fillText(clip(c, String(s[0]), sw - 40), x + 24, y + 80);
      c.fillStyle = C.muted; c.font = '400 22px ' + SANS; c.fillText(clip(c, s[1], sw - 40), x + 24, y + 122);
    });
    y += sh;
    // 热力条
    var heat = o.heat || [];
    if (heat.length > 1) { y += 28; if (d) { var mx = Math.max.apply(null, heat.concat([1])), cw = (W - 2 * P) / heat.length; heat.forEach(function (v, i) { c.globalAlpha = 0.12 + (v / mx) * 0.88; c.fillStyle = C.red; rr(c, P + i * cw + 1, y, Math.max(2, cw - 3), 34, 4); c.fill(); }); c.globalAlpha = 1; } y += 34; }
    if (o.recs) { y += 44; if (d) { c.fillStyle = C.muted; c.font = '400 24px ' + SANS; c.fillText(clip(c, o.recs, W - 2 * P), P, y); } }
    if (o.cmp) { c.font = '600 24px ' + SANS; var cl = wrap(c, o.cmp, W - 2 * P - 48).slice(0, 2); y += 28; if (d) { c.fillStyle = C.card; rr(c, P, y, W - 2 * P, 32 + cl.length * 36, 14); c.fill(); c.fillStyle = C.red; cl.forEach(function (l, i) { c.fillText(l, P + 24, y + 44 + i * 36); }); } y += 32 + cl.length * 36; }
    // 按天
    y += 30;
    (o.days || []).forEach(function (day) {
      if (rows >= MAX_ROWS) return;
      y += 64; if (d) { c.fillStyle = C.red; c.font = '700 34px ' + MONO; c.fillText(day.d, P, y); var dw = c.measureText(day.d).width; c.fillStyle = C.ink; c.font = '600 24px ' + SANS; c.fillText(day.wk || '', P + dw + 16, y); c.fillStyle = C.muted; c.font = '400 22px ' + SANS; c.textAlign = 'right'; c.fillText(T(day.items.length + ' 场'), W - P, y); c.textAlign = 'left'; c.strokeStyle = C.line; c.lineWidth = 2; c.beginPath(); c.moveTo(P, y + 18); c.lineTo(W - P, y + 18); c.stroke(); }
      y += 18;
      day.items.forEach(function (it) {
        if (rows >= MAX_ROWS) return; rows++;
        if (d) {
          var top = y + 14; c.globalAlpha = it.st === 'skip' ? 0.45 : 1;
          c.fillStyle = C.ink; c.font = '700 28px ' + MONO; c.fillText(it.t || '', P, top + 34);
          var pill = it.st === 'seen' ? (T('看过') + (it.score ? ' ' + it.score : '')) : it.st === 'check' ? T('待核对') : it.st === 'skip' ? T('放弃') : '';
          c.font = '700 20px ' + SANS; var pw = pill ? c.measureText(pill).width + 28 : 0, tx = P + 120, tw = W - P - tx - (pw ? pw + 20 : 0);
          c.fillStyle = C.ink; c.font = '700 28px ' + SANS; var tt = clip(c, it.title + (it.ed ? '  ' + it.ed : ''), tw); c.fillText(tt, tx, top + 34);
          c.fillStyle = C.muted; c.font = '400 21px ' + SANS; c.fillText(clip(c, it.place || '', tw), tx, top + 68);
          if (it.st === 'skip') { c.strokeStyle = C.muted; c.lineWidth = 2; c.beginPath(); c.moveTo(tx, top + 25); c.lineTo(tx + Math.min(tw, c.measureText(tt).width + 40), top + 25); c.stroke(); }
          if (pill) { var px = W - P - pw; c.font = '700 20px ' + SANS; if (it.st === 'seen') { c.fillStyle = C.red; rr(c, px, top + 10, pw, 36, 18); c.fill(); c.fillStyle = '#fffaf0'; } else { c.strokeStyle = it.st === 'check' ? C.red : C.line; c.lineWidth = 2; if (it.st === 'check') c.setLineDash && c.setLineDash([6, 4]); rr(c, px, top + 10, pw, 36, 18); c.stroke(); c.setLineDash && c.setLineDash([]); c.fillStyle = it.st === 'check' ? C.red : C.muted; } c.fillText(pill, px + 14, top + 35); }
          c.globalAlpha = 1; c.strokeStyle = C.line; c.lineWidth = 1; c.setLineDash && c.setLineDash([4, 6]); c.beginPath(); c.moveTo(P, y + ROW); c.lineTo(W - P, y + ROW); c.stroke(); c.setLineDash && c.setLineDash([]);
        }
        y += ROW;
      });
    });
    var total = (o.days || []).reduce(function (n, day) { return n + day.items.length; }, 0);
    if (total > rows) { y += 56; if (d) { c.fillStyle = C.muted; c.font = '400 24px ' + SANS; c.textAlign = 'center'; c.fillText(T('还有 ' + (total - rows) + ' 场，完整日程见排片档案馆'), W / 2, y); c.textAlign = 'left'; } }
    y += 30;
    if (d && R && R.footer) R.footer(c, o, y, y + FOOT);
    return y + FOOT;
  }
  function size(c, o) { return Math.ceil(layout(c, o, false)); }
  function draw(c, o, R) { return layout(c, o, true, R); }
  var api = { W: W, MAX_ROWS: MAX_ROWS, size: size, draw: draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SparrowArchivePoster = api;
})(typeof window !== 'undefined' ? window : this);
