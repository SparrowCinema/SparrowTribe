/* 由 tools/build-fallback.js 从 shared/plan-archive.js 复制，请改 shared/plan-archive.js 后重新运行。 */
/* 麻雀观影护照 · 排片档案馆（2026-12-02，网站与小程序共用）
   网站直接加载（window.SparrowArchive）；小程序副本 miniprogram/utils/plan-archive.js 由 node tools/build-fallback.js 复制，不要直接改那份。
   当前排片（style-kaleidoscope-plan-v1 / sk-plan-v1）格式不变；档案另存（网站 sparrow-plan-archive-v1，小程序 sk-plan-archive-v1），
   随个人档案同步（shared/psync.js 的 arch 字段，逐个档案取较新，合并后的当前排片去掉档案里 out 的场次键）。
   - 收进档案（kind:'archive'）：保存场次快照，再把这些场次移出当前排片（out 记录移出时间）。
   - 存快照（kind:'snapshot'）：只保存此刻的日程，当前排片不变；同一个专题最多 SNAP_MAX 份。
   场次快照只存 [影片id, 年份, 影院id, 影厅id]，片名 / 版本 / 片长按影片存一份（films），影院、影厅名称运行时查目录；
   查不到时用场次键里的日期时间和快照里的片名显示。看过与否不存，每次从观影护照算。 */
(function (root) {
  'use strict';
  var S = typeof module !== 'undefined' && module.exports ? require('./psync.js') : root.SparrowSync;
  var SNAP_MAX = 5, REMIND_GAP = 3 * 864e5, REMIND_MAX = 2, MONTH_MIN = 5, KEEP_UNDO = 6000;

  function newId(now, rnd) {
    var r = '', a = 'abcdefghijklmnopqrstuvwxyz0123456789';
    for (var i = 0; i < 4; i++) r += a[Math.floor((rnd ? rnd() : Math.random()) * 36) % 36];
    return 'a' + Math.floor(now).toString(36) + r;
  }
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  // 场次键「M/D-HH:MM-影院-影厅」+ 年份 → 'YYYY-MM-DD'
  function isoOf(key, year) { var m = /^(\d{1,2})\/(\d{1,2})-/.exec(key || ''); return m && year ? year + '-' + pad(+m[1]) + '-' + pad(+m[2]) : ''; }
  function timeOf(key) { var m = /^\d{1,2}\/\d{1,2}-(\d{1,2}:\d{2})/.exec(key || ''); return m ? m[1] : ''; }
  var toMin = function (t) { var p = String(t || '0:0').split(':'); return (+p[0]) * 60 + (+p[1] || 0); };

  /* 统计（收进档案时算一次并冻结）。rows：[{key, f, iso, t, min, v, city}]，按开场时间排好 */
  function statsOf(rows) {
    var days = {}, venues = {}, cities = {}, min = 0, gap = -1, late = -1;
    rows.forEach(function (r) {
      (days[r.iso] = days[r.iso] || []).push(r); venues[r.v] = 1; if (r.city) cities[r.city] = 1; min += r.min || 0;
      var end = toMin(r.t) + (r.min || 0); if (end > late) late = end;
    });
    var isos = Object.keys(days).sort(), maxDay = 0;
    isos.forEach(function (d) {
      var list = days[d].slice().sort(function (a, b) { return toMin(a.t) - toMin(b.t); }); maxDay = Math.max(maxDay, list.length);
      for (var i = 1; i < list.length; i++) { var g = toMin(list[i].t) - (toMin(list[i - 1].t) + (list[i - 1].min || 0)); if (g >= 0 && (gap < 0 || g < gap)) gap = g; }
    });
    var heat = [];
    if (isos.length) {
      var a = Date.parse(isos[0] + 'T00:00:00Z'), b = Date.parse(isos[isos.length - 1] + 'T00:00:00Z');
      for (var x = a; x <= b && heat.length < 62; x += 864e5) { var d = new Date(x).toISOString().slice(0, 10); heat.push(days[d] ? days[d].length : 0); }
    }
    var o = { n: rows.length, days: isos.length, venues: Object.keys(venues).length, cities: Object.keys(cities).length, min: min, maxDay: maxDay, gap: gap, heat: heat };
    if (late >= 0) o.late = pad(Math.floor(late / 60) % 24) + ':' + pad(late % 60);
    return { stats: o, range: isos.length ? [isos[0], isos[isos.length - 1]] : ['', ''] };
  }

  /* 新建档案。rows：同上，另带 cn（片名）/ ed（版本）/ y（年份）/ h（影厅id） */
  function make(o) {
    var rows = (o.rows || []).filter(function (r) { return r && r.key && r.f; }), films = {}, snap = {}, out = {};
    rows.forEach(function (r) {
      if (!films[r.f]) films[r.f] = [r.cn || '', r.ed || '', r.min || 0];
      snap[r.key] = [r.f, r.y || 0, r.v || '', r.h || ''];
      if (o.kind !== 'snapshot') out[r.key] = o.now;
    });
    var st = statsOf(rows);
    return S.cleanArchEntry({ kind: o.kind === 'snapshot' ? 'snapshot' : 'archive', title: o.title || '', note: o.note || '', progs: o.progs || [], range: st.range, films: films, snap: snap, out: out, skip: {}, stats: st.stats, at: o.now, t: o.now });
  }

  function live(arch) { return Object.keys(arch || {}).filter(function (id) { var e = arch[id]; return e && !e.del; }).map(function (id) { return Object.assign({ id: id }, arch[id]); }); }
  // 档案书架顺序：按档期结束日期由近到远，同一天快照排在归档后面
  function list(arch) {
    return live(arch).sort(function (a, b) { var x = a.range[1] || '', y = b.range[1] || ''; return x !== y ? (x < y ? 1 : -1) : a.kind !== b.kind ? (a.kind === 'archive' ? -1 : 1) : b.at - a.at; });
  }
  function byYear(arch) {
    var g = {}; list(arch).forEach(function (e) { var y = (e.range[1] || e.range[0] || '').slice(0, 4) || '—'; (g[y] = g[y] || []).push(e); });
    return Object.keys(g).sort().reverse().map(function (y) { return { year: y, items: g[y] }; });
  }
  function snapshotsFor(arch, pid) { return live(arch).filter(function (e) { return e.kind === 'snapshot' && e.progs[0] === pid; }).sort(function (a, b) { return a.at - b.at; }); }

  /* 档案里每一场的显示行。ctx：{watchedOn(影片id, iso) → 评分对象|null, venueName(v,h) → {v,h}, resolve(key) → 新键|null(取消)|undefined(没有变动)} */
  function rowsOf(e, ctx) {
    ctx = ctx || {};
    return Object.keys(e.snap).map(function (k) {
      var x = e.snap[k], f = e.films[x[0]] || ['', '', 0], iso = isoOf(k, x[1]), w = ctx.watchedOn ? ctx.watchedOn(x[0], iso) : null;
      var mv = ctx.resolve ? ctx.resolve(k) : undefined;
      return { key: k, f: x[0], cn: f[0], ed: f[1], min: f[2], iso: iso, t: timeOf(k), v: x[2], h: x[3], watched: w || null, skip: !!e.skip[k], out: !!e.out[k], moved: mv === undefined ? '' : mv === null ? 'cancel' : (mv !== k ? 'moved' : '') };
    }).sort(function (a, b) { return a.iso !== b.iso ? (a.iso < b.iso ? -1 : 1) : toMin(a.t) - toMin(b.t); });
  }
  // 封面数字：选了 N · 看过 M（以观影护照为准）；散场了但护照里没有＝待核对
  function tally(e, ctx) {
    var rows = rowsOf(e, ctx), seen = 0, check = 0, films = {};
    rows.forEach(function (r) { if (r.watched) seen++; else if (!r.skip && (!ctx || !ctx.isPastRow || ctx.isPastRow(r))) check++; if (!r.watched) films[r.f] = 1; });
    return { n: rows.length, seen: seen, check: check, missed: Object.keys(films).filter(function (f) { return !rows.some(function (r) { return r.f === f && r.watched; }); }) };
  }

  /* 恢复到当前排片：先分类再执行。ctx：{exists(key), resolve(key), isPast(key)} */
  function planRestore(e, keys, ctx) {
    var res = { ok: [], moved: [], gone: [], past: [], have: [] };
    (keys || Object.keys(e.snap)).forEach(function (k) {
      var mv = ctx.resolve ? ctx.resolve(k) : undefined, to = mv === undefined ? k : mv;
      if (to === null || !ctx.exists(to)) { res.gone.push(k); return; }
      if (ctx.picked && ctx.picked(to)) { res.have.push(k); return; }
      if (ctx.isPast && ctx.isPast(to)) { res.past.push(k); return; }
      if (to !== k) res.moved.push([k, to]); else res.ok.push(k);
    });
    return res;
  }
  // 把场次从档案的 out 里去掉（恢复或在本机重新加入排片），返回改过的档案 id
  function release(arch, keys, now) {
    var set = {}, changed = []; (keys || []).forEach(function (k) { set[k] = 1; });
    Object.keys(arch || {}).forEach(function (id) {
      var e = arch[id]; if (!e || e.del || !e.out) return; var hit = false;
      Object.keys(e.out).forEach(function (k) { if (set[k]) { delete e.out[k]; hit = true; } });
      if (hit) { e.t = now; changed.push(id); }
    });
    return changed;
  }

  /* 整理提醒：影展全部散场 → 「收进档案」；院线 / 常设专题上个月已散场 ≥ MONTH_MIN 场 → 月初提醒一次。
     ctx：{rows（当前排片的场次，带 key/p/iso/past）, progs:{id:{name, kind, ongoing}}, isDone(pid), nowISO, dismissed:{提醒id:{t,c}}, now} */
  function reminders(ctx) {
    var out = [], dis = ctx.dismissed || {}, now = ctx.now || 0, month = (ctx.nowISO || '').slice(0, 7);
    var hidden = function (id) { var d = dis[id]; return d && (d.c >= REMIND_MAX || now - d.t < REMIND_GAP); };
    var byP = {};
    (ctx.rows || []).forEach(function (r) { if (r.past) (byP[r.p] = byP[r.p] || []).push(r); });
    Object.keys(byP).forEach(function (pid) {
      var p = ctx.progs[pid] || {};
      if (p.kind === '院线' || p.ongoing) {
        var m = {}; byP[pid].forEach(function (r) { var mm = (r.iso || '').slice(0, 7); if (mm && mm < month) (m[mm] = m[mm] || []).push(r.key); });
        Object.keys(m).forEach(function (mm) { var id = 'm:' + pid + ':' + mm; if (m[mm].length >= MONTH_MIN && !hidden(id)) out.push({ id: id, kind: 'month', pid: pid, month: mm, name: p.name || pid, keys: m[mm] }); });
      } else if (ctx.isDone(pid)) {
        var id = 'p:' + pid; if (!hidden(id)) out.push({ id: id, kind: 'fest', pid: pid, name: p.name || pid, keys: byP[pid].map(function (r) { return r.key; }) });
      }
    });
    return out;
  }
  function dismiss(dis, id, now) { var d = dis[id] || { t: 0, c: 0 }; dis[id] = { t: now, c: (d.c || 0) + 1 }; return dis; }

  /* 第二版（2026-12-03）：理想排片 vs 最终排片对照。a＝较早的一份（通常是快照），b＝较晚的一份（通常是收进档案的那份）。
     kept 两份都有；added 只在 b；dropped 只在 a；swapped 同一部影片换了场次 [[a 的场次, b 的场次]]（不再算进 added / dropped） */
  function compare(a, b) {
    var A = Object.keys((a && a.snap) || {}), B = Object.keys((b && b.snap) || {}), inA = {}, inB = {};
    A.forEach(function (k) { inA[k] = 1; }); B.forEach(function (k) { inB[k] = 1; });
    var kept = B.filter(function (k) { return inA[k]; }), added = B.filter(function (k) { return !inA[k]; }), dropped = A.filter(function (k) { return !inB[k]; }), swapped = [];
    var filmA = function (k) { return a.snap[k][0]; }, filmB = function (k) { return b.snap[k][0]; };
    dropped.slice().forEach(function (k) {
      var f = filmA(k), j = -1;
      for (var i = 0; i < added.length; i++) if (filmB(added[i]) === f) { j = i; break; }
      if (j >= 0) { swapped.push([k, added[j]]); added.splice(j, 1); dropped.splice(dropped.indexOf(k), 1); }
    });
    return { kept: kept, added: added, dropped: dropped, swapped: swapped, a: A.length, b: B.length };
  }
  // 同一份档案可以对照的另一份：档案找同专题的快照（最近的在前），快照找同专题的档案与其他快照
  function partners(arch, id) {
    var e = arch && arch[id]; if (!e || e.del) return [];
    var pid = e.progs[0] || '';
    return live(arch).filter(function (x) { return x.id !== id && (x.progs[0] || '') === pid && (e.kind === 'archive' ? x.kind === 'snapshot' : true); })
      .sort(function (x, y) { return y.at - x.at; });
  }
  /* 「去年今日」：同一个影展的下一届开幕前后，提醒去年那一届的档案。专题 id 去掉末尾年份后相同即同一系列（golden-horse-2025 → golden-horse-2026）。
     ctx：{progs:{id:{name,start,end}}, active:[进行中 / 即将开始的专题 id], dismissed, now}；只提醒一次（点「知道了」后不再出现） */
  function seriesOf(pid) { var m = /^(.*?)[-_]?((?:19|20)\d{2})$/.exec(pid || ''); return m ? { s: m[1], y: +m[2] } : null; }
  function yearAgo(arch, ctx) {
    var out = [], dis = ctx.dismissed || {}, list = live(arch).filter(function (e) { return e.kind === 'archive'; });
    (ctx.active || []).forEach(function (pid) {
      var cur = seriesOf(pid); if (!cur || (dis['y:' + pid] && dis['y:' + pid].c >= 1)) return;
      var best = null;
      list.forEach(function (e) { e.progs.forEach(function (p) { var o = seriesOf(p); if (o && o.s === cur.s && o.y < cur.y && (!best || o.y > best.y || (o.y === best.y && e.at > best.e.at))) best = { e: e, y: o.y, pid: p }; }); });
      if (best) out.push({ id: 'y:' + pid, pid: pid, name: (ctx.progs[pid] || {}).name || pid, last: best.e, year: best.y });
    });
    return out;
  }

  // 默认档名
  function defaultTitle(o, en) {
    if (o.month) { var y = o.month.slice(0, 4), m = +o.month.slice(5, 7); return en ? (o.name ? o.name + ' · ' : '') + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1] + ' ' + y : y + '年' + m + '月' + (o.name ? ' · ' + o.name : ''); }
    var n = o.name || (en ? 'My plan' : '我的排片');
    if (o.kind === 'snapshot') return en ? n + ' · snapshot' : n + ' · 快照';
    return en ? 'My ' + n : '我的' + n;
  }

  var api = { SNAP_MAX: SNAP_MAX, KEEP_UNDO: KEEP_UNDO, MONTH_MIN: MONTH_MIN, newId: newId, isoOf: isoOf, timeOf: timeOf, statsOf: statsOf, make: make, list: list, byYear: byYear, snapshotsFor: snapshotsFor, rowsOf: rowsOf, tally: tally, planRestore: planRestore, release: release, reminders: reminders, dismiss: dismiss, defaultTitle: defaultTitle, compare: compare, partners: partners, seriesOf: seriesOf, yearAgo: yearAgo, clean: S.cleanArch, merge: S.mergeArch, out: S.archOut, filterPicks: S.filterPicks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SparrowArchive = api;
})(typeof window !== 'undefined' ? window : this);
