/* 由 tools/build-fallback.js 从 shared/psync.js 复制，请改 shared/psync.js 后重新运行。 */
/* 麻雀观影护照 · 个人档案云端同步（同步码，不用注册）
   网站（window.SparrowSync）、小程序（utils/psync.js）、psync 云函数共用同一份合并规则。
   档案 = { v:1, watched:{影片id:{d,r,k,t}|{del:1,t}}, holder:{n,t}, photo:{d,t}, picks:{k:[场次键],t}, want:{影片id:{t}|{del:1,t}},
          tix:{"影片id|观影日期[|第N次]":{t, 只存改过的字段}|{del:1,t}}（票根收藏册，2026-11-21）,
          art:{d:{s,t}, f:{影片id:{s,t}|{del:1,t}}}（票根手绘风格：收藏册默认 + 按影片单独选的，2026-11-21） }
   每一项都带更新时间 t，合并时同一项取较新的一份（删除用 {del:1,t} 留痕），所以不需要“上次同步的副本”，
   两台设备各自改了不同的片子会全部保留，改了同一部片子则以最后一次修改为准。 */
(function (root) {
  'use strict';
  var Taste=typeof module!=='undefined'&&module.exports?require('./taste.js'):root.SparrowTaste;
  var B32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  // rnd(n) 返回 n 个 0–255 的随机数；网站用 crypto.getRandomValues，云函数用 crypto.randomBytes
  function newCode(rnd) { var b = rnd(24), s = ''; for (var i = 0; i < b.length; i++) s += B32[b[i] % 32]; return 'SP-' + s.match(/.{4}/g).join('-'); }
  function normalize(input) {
    var raw = String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^SP/, '');
    return raw.length === 24 && /^[A-Z2-9]+$/.test(raw) ? 'SP-' + raw.match(/.{4}/g).join('-') : '';
  }
  var num = function (x) { return Number.isFinite(+x) ? +x : 0; };
  // 票根收藏册（2026-11-21）：票根是某一次观影的「皮肤」，只存用户改过的字段（款式 l、座位 st、裁切 c、票面图 a、手绘 sk、开场 tm、影院 vn、影厅 hl、城市 cy、版本 fm）和典藏编号 n。
  // 键 = 影片id|观影日期，同一天看第二次加 |2；没有观影记录的手工票根也用同样的键。shared/tickets.js 复用这里的清洗规则。
  var TIX_KEY = /^[\w-]{1,80}\|\d{4}-\d{2}-\d{2}(\|[2-9])?$/, TIX_LOOK = /^[a-z]{2,12}(\.[a-z]{2,12}){3}$/;
  var TIX_FIELDS = { tm: 5, vn: 160, hl: 80, cy: 60, st: 36, fm: 60, a: 400 };
  function cleanTixEntry(e) {
    if (!e || typeof e !== 'object') return null;
    var t = num(e.t); if (e.del) return { del: 1, t: t };
    var out = { t: t };
    Object.keys(TIX_FIELDS).forEach(function (k) { if (typeof e[k] === 'string' && e[k].trim()) out[k] = e[k].trim().slice(0, TIX_FIELDS[k]); });
    if (out.tm && !/^\d{2}:\d{2}$/.test(out.tm)) delete out.tm;
    if (out.a && !/^(https:\/\/|posters\/|images\/|\/images\/)/i.test(out.a)) delete out.a;
    if (typeof e.c === 'number' && isFinite(e.c)) { var c = Math.max(0, Math.min(100, Math.round(e.c))); if (c !== 50) out.c = c; }
    if (e.sk === 1) out.sk = 1;
    // 典藏编号（2026-11-22）：15 位，字母表同同步码（没有 I O 0 1），校验由 shared/tickets.js 负责
    if (typeof e.n === 'string' && /^[A-HJ-NP-Z2-9]{15}$/.test(e.n)) out.n = e.n;
    // 发行序号（2026-11-22）：本片第几张典藏，由 Supabase tk_issue 统一发号
    if (Number.isInteger(e.q) && e.q > 0 && e.q < 1e8) out.q = e.q;
    // 典藏玩法（2026-11-22）：sh＝绑定的场次编号（"-"＝后端还不支持场次），sq＝本场第几张，o＝封版总数（0 也有效）
    if (typeof e.sh === 'string' && /^(-|[A-Za-z0-9_:\/.-]{1,120})$/.test(e.sh)) out.sh = e.sh;
    if (Number.isInteger(e.sq) && e.sq > 0 && e.sq < 1e8) out.sq = e.sq;
    if (Number.isInteger(e.o) && e.o >= 0 && e.o < 1e8) out.o = e.o;
    // 现场认证时间（毫秒，服务器记录）
    if (Number.isInteger(e.ci) && e.ci > 1e12 && e.ci < 1e14) out.ci = e.ci;
    if (typeof e.l === 'string' && TIX_LOOK.test(e.l)) out.l = e.l;
    // 工艺组合（2026-11-22）：烫印增效-海报隐形工艺[背面隐形工艺][盲文][可变数据烫印]，见 shared/tickets.js 的 CRAFT_RE；只在改过时才存
    if (typeof e.x === 'string' && /^[sgch]{0,2}-[0urokbdwpqmlinacefghjstxyz][urokbdwpqmlinacefghjstxyz]?[Bv]{0,2}$/.test(e.x)) out.x = e.x;
    return out;
  }
  function cleanTix(raw) {
    var out = {}; if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).slice(0, 12000).forEach(function (k) { if (!TIX_KEY.test(k)) return; var e = cleanTixEntry(raw[k]); if (e) out[k] = e; });
    return out;
  }
  // 票根手绘风格与票面版式（2026-11-21 / 2026-12-21）：d＝收藏册默认风格，f＝按影片单独选的风格；可选 ld＝默认票面版式，lk＝按票根键单独选的版式
  var ART_STYLE = /^[a-z][a-z-]{1,23}$/, ART_LAYOUT = /^(classic|poster)$/;
  // Full-bleed filters are independent of classic per-film art. Style and strength
  // travel together; clearing a ticket override must survive an offline merge.
  function cleanPoster(raw) {
    var out = {}, pk = {};
    function entry(e) {
      if (!e || typeof e !== 'object') return null;
      if (e.del) return { del: 1, t: num(e.t) };
      if (typeof e.s !== 'string' || !ART_STYLE.test(e.s) || !Number.isInteger(e.p) || e.p < 0 || e.p > 100) return null;
      return { s: e.s, p: e.p, t: num(e.t) };
    }
    var d = entry(raw && raw.pd);
    if (d) out.pd = d;
    if (raw && raw.pk && typeof raw.pk === 'object') {
      Object.keys(raw.pk).slice(0,12000).forEach(function(k) {
        if (!TIX_KEY.test(k)) return;
        var e = entry(raw.pk[k]); if (e) pk[k] = e;
      });
      if (Object.keys(pk).length) out.pk = pk;
    }
    return out;
  }
  function mergePoster(a,b) {
    a = cleanPoster(a); b = cleanPoster(b);
    function newer(x,y) { return !x || (y && y.t > x.t) ? y : x; }
    if (b.pd) a.pd = newer(a.pd,b.pd);
    if (b.pk) {
      if (!a.pk) a.pk = {};
      Object.keys(b.pk).forEach(function(k){ a.pk[k] = newer(a.pk[k],b.pk[k]); });
    }
    return a;
  }
  function cleanArt(raw) {
    var out = { d: { s: '', t: 0 }, f: {} };
    if (!raw || typeof raw !== 'object') return out;
    if (raw.d && typeof raw.d === 'object') out.d = { s: ART_STYLE.test(String(raw.d.s || '')) ? raw.d.s : '', t: num(raw.d.t) };
    var f = raw.f && typeof raw.f === 'object' ? raw.f : {};
    Object.keys(f).slice(0, 12000).forEach(function (id) {
      var e = f[id]; if (!/^[\w-]{1,80}$/.test(id) || !e || typeof e !== 'object') return;
      if (e.del) out.f[id] = { del: 1, t: num(e.t) };
      else if (ART_STYLE.test(String(e.s || ''))) out.f[id] = { s: e.s, t: num(e.t) };
    });
    Object.assign(out,cleanPoster(raw));
    if (raw.ld && typeof raw.ld === 'object') {
      var ls = ART_LAYOUT.test(String(raw.ld.s || '')) ? raw.ld.s : '', lt = num(raw.ld.t);
      if (ls || lt) out.ld = { s: ls, t: lt };
    }
    var lk = raw.lk && typeof raw.lk === 'object' ? raw.lk : null;
    if (lk) {
      var outLk = {};
      Object.keys(lk).slice(0, 12000).forEach(function (k) {
        var e = lk[k]; if (!TIX_KEY.test(k) || !e || typeof e !== 'object') return;
        if (e.del) outLk[k] = { del: 1, t: num(e.t) };
        else if (ART_LAYOUT.test(String(e.s || ''))) outLk[k] = { s: e.s, t: num(e.t) };
      });
      if (Object.keys(outLk).length) out.lk = outLk;
    }
    return out;
  }
  function mergeArt(a, b) {
    a = cleanArt(a); b = cleanArt(b);
    var out = { d: b.d.t > a.d.t ? b.d : a.d, f: {} };
    Object.keys(a.f).concat(Object.keys(b.f)).forEach(function (id) { var x = a.f[id], y = b.f[id]; out.f[id] = !x ? y : !y ? x : (y.t > x.t ? y : x); });
    Object.assign(out,mergePoster(a,b));
    var ald = a.ld || { s: '', t: 0 }, bld = b.ld || { s: '', t: 0 }, mld = bld.t > ald.t ? bld : ald;
    if (mld.s || mld.t) out.ld = mld;
    var alk = a.lk || {}, blk = b.lk || {}, mlk = {};
    Object.keys(alk).concat(Object.keys(blk)).forEach(function (k) { var x = alk[k], y = blk[k]; mlk[k] = !x ? y : !y ? x : (y.t > x.t ? y : x); });
    if (Object.keys(mlk).length) out.lk = mlk;
    return out;
  }
  // 同一张票根取较新的一份；典藏编号 n、发行序号 q 一旦有了就不能被丢掉（2026-11-22）：
  // 旧版代码不认识这两个字段，会把它们清掉但保留修改时间，新代码按丢了编号的票根重新推算出另一个编号、再领一个号（「本片第 2 张」）。
  // 所以较新的那份缺 n / q、另一份（都不是删除标记）有时，从另一份补回来；q 只在两份的编号一致时补。
  function mergeTix(a, b) {
    var out = {};
    Object.keys(a).concat(Object.keys(b)).forEach(function (k) {
      var x = a[k], y = b[k], r = !x ? y : !y ? x : (y.t > x.t ? y : x);
      if (x && y && r && !r.del) {
        var o = r === x ? y : x;
        if (o && !o.del && ((!r.n && o.n) || (!r.q && o.q) || ((!r.sh || r.sh === '-') && o.sh && o.sh !== '-') || (!r.sq && o.sq) || (r.o === undefined && o.o !== undefined) || (!r.ci && o.ci))) {
          var add = {};
          if (!r.n && o.n) add.n = o.n;
          var n = r.n || add.n;
          // 序号、场次绑定、封版总数都是服务器按典藏编号给的，只在编号一致时补
          if (n && n === o.n) {
            if (!r.q && o.q) add.q = o.q;
            if ((!r.sh || r.sh === '-') && o.sh && o.sh !== '-') { add.sh = o.sh; if (o.sq) add.sq = o.sq; }
            else if (!r.sq && o.sq && r.sh === o.sh) add.sq = o.sq;
            if (r.o === undefined && o.o !== undefined) add.o = o.o;
            if (!r.ci && o.ci) add.ci = o.ci;
          }
          if (Object.keys(add).length) r = Object.assign({}, r, add);
        }
      }
      out[k] = r;
    });
    return out;
  }
  // 我的海报（2026-11-23）：{影片id:{u:图片地址,t}|{del:1,t}}，每部影片只记选了哪张（地址），逐项取较新者；
  // 只在本人的影片页、海报墙、观影结算、典藏票根默认图里生效，地址须是该片资料里已有的图（客户端再核对一次）
  function cleanPP(d) {
    var out = {}; if (!d || typeof d !== 'object' || Array.isArray(d)) return out;
    Object.keys(d).slice(0, 5000).forEach(function (id) {
      var r = d[id]; if (!/^[\w-]{1,80}$/.test(id) || !r || typeof r !== 'object') return;
      if (r.del) { out[id] = { del: 1, t: num(r.t) }; return; }
      if (typeof r.u === 'string' && r.u.length <= 400 && /^(posters\/|images\/|https:\/\/)/i.test(r.u)) out[id] = { u: r.u, t: num(r.t) };
    });
    return out;
  }
  function mergePP(a, b) {
    a = cleanPP(a); b = cleanPP(b); var out = {};
    Object.keys(a).concat(Object.keys(b)).forEach(function (id) { var x = a[id], y = b[id]; out[id] = !x ? y : !y ? x : (y.t > x.t ? y : x); });
    return out;
  }
  // 影展总结（2026-12-13）：{届次id:{j:总结,t}|{del:1,t}}，逐届取较新者。总结只有文字与选择（选片、排名、城市、寄语、
  // 影展之最、页面顺序与隐藏、放映类型、风格），照片只在本机、不同步。页面类型等枚举只查格式，具体取值由客户端按当前版本再过滤，
  // 以后新增页面类型（如 footprint 影展足迹）不会在同步或备份时被丢掉。
  var FJ_ID = /^[\w-]{1,100}$/, FJ_WORD = /^[A-Za-z][\w-]{0,30}$/;
  function cleanFJEntry(r) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
    var ids = function (a, n) { return Array.isArray(a) ? a.filter(function (x, i) { return typeof x === 'string' && FJ_ID.test(x) && a.indexOf(x) === i; }).slice(0, n) : []; };
    var words = function (a) { return Array.isArray(a) ? a.filter(function (x, i) { return typeof x === 'string' && FJ_WORD.test(x) && a.indexOf(x) === i; }).slice(0, 40) : []; };
    var str = function (v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; };
    var here = ids(r.here, 3000), o = { here: here, elsewhere: ids(r.elsewhere, 3000).filter(function (x) { return here.indexOf(x) < 0; }), top: ids(r.top, 10).filter(function (x) { return here.indexOf(x) >= 0; }),
      city: str(r.city, 80), caption: str(r.caption, 48), picks: {} };
    ['style', 'scope', 'posterTone', 'coverSource', 'coverFocus'].forEach(function (k) { if (typeof r[k] === 'string' && FJ_WORD.test(r[k])) o[k] = r[k]; });
    if (typeof r.autoAccent === 'boolean') o.autoAccent = r.autoAccent;
    if (typeof r.accentColor === 'string' && /^#[0-9a-f]{6}$/i.test(r.accentColor)) o.accentColor = r.accentColor;
    ['deckOrder', 'deckHidden', 'includeTypes'].forEach(function (k) { if (Array.isArray(r[k])) o[k] = words(r[k]); });
    if (r.picks && typeof r.picks === 'object') Object.keys(r.picks).slice(0, 20).forEach(function (k) { if (FJ_WORD.test(k) && typeof r.picks[k] === 'string' && r.picks[k].trim()) o.picks[k] = r.picks[k].trim().slice(0, 80); });
    if (typeof r.savedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.savedAt)) o.savedAt = r.savedAt;
    return o;
  }
  function cleanFJ(d) {
    var out = {}; if (!d || typeof d !== 'object' || Array.isArray(d)) return out;
    Object.keys(d).slice(0, 300).forEach(function (id) {
      var r = d[id]; if (!FJ_ID.test(id) || !r || typeof r !== 'object') return;
      if (r.del) { out[id] = { del: 1, t: num(r.t) }; return; }
      var j = cleanFJEntry(r.j); if (j) out[id] = { j: j, t: num(r.t) };
    });
    return out;
  }
  function mergeFJ(a, b) {
    a = cleanFJ(a); b = cleanFJ(b); var out = {};
    Object.keys(a).concat(Object.keys(b)).forEach(function (id) { var x = a[id], y = b[id]; out[id] = !x ? y : !y ? x : (y.t > x.t ? y : x); });
    return out;
  }
  // 纯私密个人笔记（2026-11-24）：{影片id:{t, s?:明文(仅本机/本地备份), enc?:密文(端到端加密同步), tb?:1(印票根背面), rc?:1(进年度总结)}|{del:1,t}}
  var NOTE_ENC = /^v1\.[A-Za-z0-9+/=]{20,28}\.[A-Za-z0-9+/=]{20,28}\.[A-Za-z0-9+/=]{0,6000}\.[A-Za-z0-9+/=]{40,48}$/;
  function cleanNotes(raw) {
    var out = {}; if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).slice(0, 5000).forEach(function (id) {
      var r = raw[id]; if (!/^[\w-]{1,80}$/.test(id) || !r || typeof r !== 'object') return;
      var t = num(r.t);
      if (r.del) { out[id] = { del: 1, t: t }; return; }
      var o = { t: t };
      if (typeof r.s === 'string' && r.s.trim()) o.s = r.s.trim().slice(0, 1000);
      if (typeof r.enc === 'string' && NOTE_ENC.test(r.enc)) o.enc = r.enc;
      if (!o.s && !o.enc) return;
      if (r.tb === 1) o.tb = 1;
      if (r.rc === 1) o.rc = 1;
      out[id] = o;
    });
    return out;
  }
  function mergeNotes(a, b) {
    a = cleanNotes(a); b = cleanNotes(b); var out = {};
    Object.keys(a).concat(Object.keys(b)).forEach(function (id) {
      var x = a[id], y = b[id];
      out[id] = !x ? y : !y ? x : (y.t > x.t ? y : x);
    });
    return out;
  }
  // 排片档案馆（2026-12-02）：arch = {档案id: 档案 | {del:1,t}}，逐个档案取较新者。档案里 out 记录「收进档案、移出当前排片」的场次键，
  // 合并后的当前排片要去掉这些键：个人排片整体取较新的一份，旧设备后来改过排片时，它那份会胜出，不过滤就会把归档的场次带回来。
  // 档案：{kind:'archive'|'snapshot', title, note, progs:[专题id], range:[开始,结束], films:{影片id:[片名,版本,片长]},
  //        snap:{场次键:[影片id,年份,影院id,影厅id]}, out:{场次键:归档时间}, skip:{场次键:1}, stats:{…}, at, t}
  var ARCH_ID = /^a[0-9a-z]{6,24}$/, KEY_OK = function (k) { return typeof k === 'string' && k.length > 0 && k.length <= 80; };
  var str = function (x, n) { return typeof x === 'string' ? x.trim().slice(0, n) : ''; };
  function cleanArchEntry(r) {
    if (!r || typeof r !== 'object') return null;
    var t = num(r.t);
    if (r.del) return { del: 1, t: t };
    var o = { kind: r.kind === 'snapshot' ? 'snapshot' : 'archive', title: str(r.title, 40), note: str(r.note, 120), progs: [], range: ['', ''], films: {}, snap: {}, out: {}, skip: {}, stats: {}, at: num(r.at), t: t };
    if (Array.isArray(r.progs)) o.progs = r.progs.filter(function (x) { return typeof x === 'string' && /^[\w-]{1,60}$/.test(x); }).slice(0, 12);
    if (Array.isArray(r.range)) o.range = [0, 1].map(function (i) { var x = String(r.range[i] || ''); return /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : ''; });
    var f = r.films && typeof r.films === 'object' ? r.films : {};
    Object.keys(f).slice(0, 800).forEach(function (id) { var x = f[id]; if (!/^[\w-]{1,80}$/.test(id) || !Array.isArray(x)) return; o.films[id] = [str(x[0], 60), str(x[1], 20), Math.max(0, Math.min(999, Math.round(num(x[2]))))]; });
    var sn = r.snap && typeof r.snap === 'object' ? r.snap : {};
    Object.keys(sn).slice(0, 1500).forEach(function (k) { var x = sn[k]; if (!KEY_OK(k) || !Array.isArray(x) || typeof x[0] !== 'string') return; o.snap[k] = [str(x[0], 80), Math.round(num(x[1])) || 0, str(x[2], 60), str(x[3], 60)]; });
    var ou = r.out && typeof r.out === 'object' ? r.out : {};
    Object.keys(ou).slice(0, 1500).forEach(function (k) { if (KEY_OK(k) && o.snap[k]) o.out[k] = num(ou[k]); });
    var sk = r.skip && typeof r.skip === 'object' ? r.skip : {};
    Object.keys(sk).slice(0, 1500).forEach(function (k) { if (KEY_OK(k) && o.snap[k] && sk[k]) o.skip[k] = 1; });
    var st = r.stats && typeof r.stats === 'object' ? r.stats : {};
    ['n', 'days', 'venues', 'cities', 'min', 'maxDay', 'gap'].forEach(function (k) { if (Number.isFinite(+st[k]) && st[k] !== null && st[k] !== '') o.stats[k] = Math.max(-1, Math.min(1e6, Math.round(+st[k]))); });
    if (typeof st.late === 'string' && /^\d{1,2}:\d{2}$/.test(st.late)) o.stats.late = st.late;
    if (Array.isArray(st.heat)) o.stats.heat = st.heat.slice(0, 62).map(function (x) { return Math.max(0, Math.min(99, Math.round(num(x)))); });
    return o;
  }
  function cleanArch(raw) {
    var out = {}; if (!raw || typeof raw !== 'object') return out;
    Object.keys(raw).slice(0, 600).forEach(function (id) { if (!ARCH_ID.test(id)) return; var e = cleanArchEntry(raw[id]); if (e) out[id] = e; });
    return out;
  }
  function mergeArch(a, b) {
    a = cleanArch(a); b = cleanArch(b); var out = {};
    Object.keys(a).concat(Object.keys(b)).forEach(function (id) { var x = a[id], y = b[id]; out[id] = !x ? y : !y ? x : (y.t > x.t ? y : x); });
    return out;
  }
  function archOut(arch) {   // 还在档案里、没有恢复的场次键
    var set = {}; Object.keys(arch || {}).forEach(function (id) { var e = arch[id]; if (e && !e.del && e.out) Object.keys(e.out).forEach(function (k) { set[k] = 1; }); });
    return set;
  }
  function filterPicks(keys, arch) { var o = archOut(arch); return (keys || []).filter(function (k) { return !o[k]; }); }
  // 年度十佳个人草稿（2026-12-28）：{年份:{j:草稿,t}|{del:1,t}}，按年份取较新者。
  // 与官方总榜选票（sparrow_annual.ballots）完全独立：编辑草稿自动云同步，仅主动提交选票才影响年度总榜。
  var AT_YEAR = /^20\d{2}$/, AT_ID = /^[\w-]{1,100}$/, AT_LAYOUT = /^(tiers|grid|editorial)$/, AT_THEME = /^(paper|bordeaux|noir|archive|specimen|portra|cinestill|dither)$/, AT_SURFACE = /^(auto|grain|halftone|dither|ribbed|clean)$/;
  function cleanATList(arr, maxN) {
    if (!Array.isArray(arr)) return [];
    var out = [], seen = {};
    for (var i = 0; i < arr.length && out.length < maxN; i++) {
      var x = arr[i];
      if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !AT_ID.test(x.id) || seen[x.id]) continue;
      if (x.custom) {
        var cn = str(x.cn, 80);
        if (!cn) continue;
        seen[x.id] = 1;
        out.push({ id: x.id, custom: true, cn: cn, dir: str(x.dir, 60), y: str(x.y, 12) });
      } else {
        seen[x.id] = 1;
        out.push({ id: x.id, custom: false });
      }
    }
    return out;
  }
  function cleanATEntry(r) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
    var blurbs = {};
    if (r.blurbs && typeof r.blurbs === 'object' && !Array.isArray(r.blurbs)) {
      Object.keys(r.blurbs).slice(0, 20).forEach(function (k) {
        if (!AT_ID.test(k) || typeof r.blurbs[k] !== 'string') return;
        var v = r.blurbs[k].trim().slice(0, 40);
        if (v) blurbs[k] = v;
      });
    }
    return {
      picks: cleanATList(r.picks, 10),
      bonus: cleanATList(r.bonus, 3),
      blurbs: blurbs,
      unordered: !!r.unordered,
      layout: AT_LAYOUT.test(String(r.layout || '')) ? r.layout : 'tiers',
      theme: AT_THEME.test(String(r.theme || '')) ? r.theme : 'paper',
      surface: AT_SURFACE.test(String(r.surface || '')) ? r.surface : 'auto',
      showRank: r.showRank !== false,
      showBonus: r.showBonus !== false,
      showHolder: r.showHolder !== false,
      showSwatches: r.showSwatches !== false,
      title: str(r.title, 30),
      subtitle: str(r.subtitle, 36)
    };
  }
  function cleanAT(d) {
    var out = {}; if (!d || typeof d !== 'object' || Array.isArray(d)) return out;
    Object.keys(d).slice(0, 20).forEach(function (yr) {
      var r = d[yr]; if (!AT_YEAR.test(yr) || !r || typeof r !== 'object') return;
      if (r.del) { out[yr] = { del: 1, t: num(r.t) }; return; }
      var j = cleanATEntry(r.j); if (j) out[yr] = { j: j, t: num(r.t) };
    });
    return out;
  }
  function mergeAT(a, b) {
    a = cleanAT(a); b = cleanAT(b); var out = {};
    Object.keys(a).concat(Object.keys(b)).forEach(function (yr) { var x = a[yr], y = b[yr]; out[yr] = !x ? y : !y ? x : (y.t > x.t ? y : x); });
    return out;
  }
  function clean(d) {
    var out = { v: 1, watched: {}, holder: { n: '', t: 0 }, photo: { d: '', t: 0 }, picks: { k: [], t: 0 }, want: {}, tix: {}, art: cleanArt(null), pp: {}, notes: {}, arch: {}, fj: {}, at: {} };
    if (!d || typeof d !== 'object') return out;
    out.pp = cleanPP(d.pp);
    out.fj = cleanFJ(d.fj);
    out.at = cleanAT(d.at);
    out.arch = cleanArch(d.arch);
    out.notes = cleanNotes(d.notes);
    out.tix = cleanTix(d.tix);
    out.art = cleanArt(d.art);
    var w = d.watched && typeof d.watched === 'object' ? d.watched : {};
    Object.keys(w).slice(0, 12000).forEach(function (id) {
      var r = w[id]; if (!/^[\w-]{1,80}$/.test(id) || !r || typeof r !== 'object') return;
      var t = num(r.t);
      if (r.del) { out.watched[id] = { del: 1, t: t }; return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.d || ''))) return;
      out.watched[id] = { d: r.d, r: Math.max(0, Math.min(10, Math.round(num(r.r)))), k: typeof r.k === 'string' ? r.k.slice(0, 80) : '', t: t };
      // 放映版本（可选，如 4k / 35mm / imax-gt）；没有就不写这个键，旧记录保持原样
      if (typeof r.f === 'string' && /^[\w-]{1,20}$/.test(r.f)) out.watched[id].f = r.f;
      Object.assign(out.watched[id],Taste.cleanFields(r));
      // 多次观影（可选）：第 1 次起的完整列表，≥2 次才写；顶层 d/k/f/r 由客户端保持一致
      if (Array.isArray(r.v)) {
        var vs = r.v.slice(0, 30).map(function (x) {
          if (!x || !/^\d{4}-\d{2}-\d{2}$/.test(String(x.d || ''))) return null;
          var o = { d: x.d, r: Math.max(0, Math.min(10, Math.round(num(x.r)))), k: typeof x.k === 'string' ? x.k.slice(0, 80) : '' };
          if (typeof x.f === 'string' && /^[\w-]{1,20}$/.test(x.f)) o.f = x.f; return o;
        }).filter(Boolean).sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
        if (vs.length >= 2) out.watched[id].v = vs;
      }
    });
    if (d.holder && typeof d.holder.n === 'string') out.holder = { n: d.holder.n.slice(0, 20), t: num(d.holder.t) };
    if (d.photo && typeof d.photo.d === 'string' && (d.photo.d === '' || (/^data:image\/jpeg;base64,/.test(d.photo.d) && d.photo.d.length < 400000))) out.photo = { d: d.photo.d, t: num(d.photo.t) };
    if (d.picks && Array.isArray(d.picks.k)) out.picks = { k: d.picks.k.filter(function (k) { return typeof k === 'string' && k.length <= 80; }).slice(0, 2000), t: num(d.picks.t) };
    // 想看（2026-11-16）：{影片id:{t}|{del:1,t}}，和看过一样逐项取较新者；旧版本没有这个字段时为空，不会删掉别处的记录
    // 想看分级（2026-11-24）：p 1 必看 / 3 随缘；可看是默认档，不写 p（旧版本读到也不受影响）。改档位时更新 t，随整项取较新者
    var wt = d.want && typeof d.want === 'object' ? d.want : {};
    Object.keys(wt).slice(0, 5000).forEach(function (id) {
      var r = wt[id]; if (!/^[\w-]{1,80}$/.test(id) || !r || typeof r !== 'object') return;
      out.want[id] = r.del ? { del: 1, t: num(r.t) } : (r.p === 1 || r.p === 3 ? { t: num(r.t), p: r.p } : { t: num(r.t) });
    });
    return out;
  }
  function merge(a, b) {            // a = 本机，b = 云端；同一项取较新者，时间相同取本机
    a = clean(a); b = clean(b);
    var out = { v: 1, watched: {}, holder: null, photo: null, picks: null, want: {}, tix: mergeTix(a.tix, b.tix), art: mergeArt(a.art, b.art), pp: mergePP(a.pp, b.pp), notes: mergeNotes(a.notes, b.notes), fj: mergeFJ(a.fj, b.fj), at: mergeAT(a.at, b.at) };
    Object.keys(a.watched).concat(Object.keys(b.watched)).forEach(function (id) {
      var x = a.watched[id], y = b.watched[id]; out.watched[id] = !x ? y : !y ? x : Taste.mergeFields(x,y,y.t>x.t?y:x);
    });
    Object.keys(a.want).concat(Object.keys(b.want)).forEach(function (id) {
      var x = a.want[id], y = b.want[id]; out.want[id] = !x ? y : !y ? x : (y.t > x.t ? y : x);
    });
    ['holder', 'photo', 'picks'].forEach(function (k) { out[k] = b[k].t > a[k].t ? b[k] : a[k]; });
    out.arch = mergeArch(a.arch, b.arch);
    out.picks = { k: filterPicks(out.picks.k, out.arch), t: out.picks.t };
    return out;
  }
  // 键序无关比对（避免 Postgres jsonb 重排键序导致重复 mg_push）
  function sk(_,v){if(v&&typeof v==='object'&&!Array.isArray(v)){var o={},ks=Object.keys(v).sort();for(var i=0;i<ks.length;i++)o[ks[i]]=v[ks[i]];return o;}return v;}
  var same=function(a,b){return JSON.stringify(clean(a),sk)===JSON.stringify(clean(b),sk);};
  var api = { newCode: newCode, normalize: normalize, clean: clean, merge: merge, same: same, cleanTix: cleanTix, cleanTixEntry: cleanTixEntry, mergeTix: mergeTix, TIX_KEY: TIX_KEY, cleanPoster: cleanPoster, mergePoster: mergePoster, cleanArt: cleanArt, mergeArt: mergeArt, cleanPP: cleanPP, mergePP: mergePP, cleanFJ: cleanFJ, cleanFJEntry: cleanFJEntry, mergeFJ: mergeFJ, cleanAT: cleanAT, cleanATEntry: cleanATEntry, mergeAT: mergeAT, cleanNotes: cleanNotes, mergeNotes: mergeNotes, cleanArch: cleanArch, cleanArchEntry: cleanArchEntry, mergeArch: mergeArch, archOut: archOut, filterPicks: filterPicks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SparrowSync = api;
})(typeof window !== 'undefined' ? window : this);
