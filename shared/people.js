/* 麻雀观影护照 · 人物编号（导演）。网站、小程序与工具共用。
   影片资料里的导演名（dir 中文、dirO 外文）保持原样；data/people.json 给每位导演一个固定编号，
   并记下这个人的标准中文名、外文名和其他译法（alt）。这里负责把一部影片的导演名换成编号。
   规则见 CONTRIBUTING.md「人物编号（导演）」。 */
(function (root) {
  'use strict';

  // 多位导演写在一个字符串里时的分隔符。不能用「和」：袁和平、西川美和。
  var SPLIT_CN = /\s*(?:\/|、|，|,|＆|&)\s*/;
  var SPLIT_EN = /\s*(?:\/|,|，|、|＆|&)\s*|\s+and\s+/i;

  // 括号里的说明（「Joel Coen（与伊桑·科恩合作）」）不算名字
  function parts(s, re) {
    return String(s == null ? '' : s).replace(/\s*[（(][^）)]*[）)]\s*/g, ' ').split(re).map(function (x) { return x.trim(); }).filter(Boolean);
  }

  // 中文名比较时去掉间隔号、空格和连字符：「阿巴斯基亚罗斯塔米」=「阿巴斯·基亚罗斯塔米」
  function cnKey(s) {
    return String(s == null ? '' : s).replace(/等$/, '').replace(/[\s·・•‧．.\-－—‐]/g, '').toLowerCase();
  }

  function fold(s) {
    s = String(s == null ? '' : s);
    if (s.normalize) s = s.normalize('NFKD').replace(/[̀-ͯ]/g, '');
    return s.replace(/[øØ]/g, 'o').replace(/[æÆ]/g, 'ae').replace(/ß/g, 'ss').replace(/[łŁ]/g, 'l').toLowerCase();
  }

  function enTokens(s) { return fold(s).match(/[a-z]+/g) || []; }

  // 外文名比较时不分大小写、重音和姓名顺序：「Quentin DUPIEUX」=「Quentin Dupieux」，「Ostlund Ruben」=「Ruben Östlund」
  function enKey(s) {
    if (/[぀-ヿ㐀-鿿가-힯]/.test(String(s || ''))) return '';
    return enTokens(s).slice().sort().join(' ');
  }

  // 一部影片的导演：[{cn, o}]，中外文人数相同时按位置配对；人数对不上时外文留空。
  function directorsOf(f, en) {
    if (!f || !f.dir) return [];
    var cn = parts(f.dir, SPLIT_CN), o = parts(f.dirO || (en && en.dir) || '', SPLIT_EN);
    var out = cn.map(function (c, i) { return { cn: c.replace(/等$/, ''), o: o.length === cn.length ? o[i] : '' }; });
    if (f.coDirector) parts(f.coDirector, SPLIT_CN).forEach(function (c) { out.push({ cn: c, o: '' }); });
    return out;
  }

  // 由 data/people.json 建索引：中文名（含 alt）和外文名（含 alt）各指向一个编号
  function index(registry) {
    var people = (registry && registry.people) || registry || [];
    var byCn = Object.create(null), byEn = Object.create(null), byId = Object.create(null);
    people.forEach(function (p) {
      byId[p.id] = p;
      [p.cn, p.o].concat(p.alt || []).forEach(function (n, i) {
        if (!n) return;
        var e = enKey(n), c = cnKey(n);
        if (e) byEn[e] = byEn[e] || p.id;            // 拉丁字母写法（外文名，或 SABU 这类中文资料也写外文的）
        if (c && (i === 0 || !e)) byCn[c] = byCn[c] || p.id; // 中文名与其他中文译法
      });
    });
    return { byCn: byCn, byEn: byEn, byId: byId, people: people };
  }

  var EAST_ASIAN = /^[㐀-鿿぀-ヿ가-힯]{1,4}$/;
  function eastAsian(s) { return EAST_ASIAN.test(String(s == null ? '' : s).replace(/\s/g, '')); }

  // 一位导演对应的编号：先按中文名找，同名时用外文名确认；中文名没有再按外文名找。找不到返回 ''。
  function idOf(d, idx) {
    var c = cnKey(d.cn), e = enKey(d.o);
    var a = c && idx.byCn[c], b = e && idx.byEn[e];
    if (a && b && a !== b) {
      // 中文名和外文名分别对到两个人：看哪一位两个名字都有（拼音相同的两位华语导演靠中文名分开，同名同姓的两个人靠外文名分开）
      if (owns(idx.byId[a], e, enKey)) return a;
      if (owns(idx.byId[b], c, cnKey)) return b;
      return a;
    }
    if (!a && b && c) {
      // 仅靠外文名命中时：双方都是不同汉字的中日韩人名（如「邹靖」与「邹静」同拼 Zou Jing），绝不能跨人误配（哪怕人物表缓存尚未更新）
      var other = idx.byId[b];
      if (other && eastAsian(d.cn) && eastAsian(other.cn) && cnKey(other.cn) !== c && !owns(other, c, cnKey)) return '';
    }
    return a || b || '';
  }

  function owns(p, k, keyOf) {
    return !!p && [p.cn, p.o].concat(p.alt || []).some(function (n) { return n && keyOf(n) === k; });
  }

  // 一部影片所有导演的编号，顺序与 dir 相同；有找不到的位置为 ''
  function idsOf(f, idx, en) {
    return directorsOf(f, en).map(function (d) { return idOf(d, idx); });
  }

  // 新人物的编号：外文名转成小写连字符（ruben-ostlund）；没有外文名时用中文名算一个短码（p-xxxxxxx）。
  // 编号一经写进 data/people.json 就不再改，改译名也不变。
  function newId(cn, o, taken) {
    var base = enTokens(enKey(o) ? o : '').join('-');
    if (!base) base = 'p-' + hash(cnKey(cn));
    base = base.slice(0, 48).replace(/-+$/, '');
    var id = base, n = 2;
    while (taken && taken[id]) id = base + '-' + (n++);
    return id;
  }

  function hash(s) {
    var h1 = 0x811c9dc5, h2 = 0x01000193;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
      h2 = Math.imul(h2 + c, 2654435761) >>> 0;
    }
    var a = 'abcdefghjkmnpqrstuvwxyz23456789', out = '', x = h1, y = h2;
    for (var j = 0; j < 7; j++) { var v = j < 4 ? x : y; out += a[v % a.length]; if (j < 4) x = Math.floor(x / a.length); else y = Math.floor(y / a.length); }
    return out;
  }

  // 导演头像（2026-12-12）：没有照片时显示的那个字。中文版取中文名第一个字，英文版取外文名第一个字母
  function initial(p, en) {
    var s = String((en && p && p.o) || (p && p.cn) || (p && p.o) || '').replace(/^[\s·・•"'“‘(（]+/, '');
    var ch = Array.from ? Array.from(s)[0] : s.charAt(0);
    return ch ? ch.toUpperCase() : '';
  }

  // 头像署名一行：「照片：作者 · CC BY-SA 4.0 · 维基共享资源」；其他公开来源用 ph.site。ph 是 data/people-photos.json 里的一条
  function photoCredit(ph, en) {
    if (!ph) return '';
    var lic = String(ph.lic || '').trim();
    if (/^(public domain|pdm?)\b/i.test(lic)) lic = en ? 'Public domain' : '公有领域';
    var site = ph.site ? String((en && ph.siteEn) || ph.site).trim() : (en ? 'Wikimedia Commons' : '维基共享资源'); // siteEn：英文版的来源名（如影展手册）
    var parts = [ph.by, lic, site].filter(function (x) { return x; });
    return (en ? 'Photo: ' : '照片：') + parts.join(' · ');
  }

  // 影片信息里编剧、主演、出镜的名字（2026-12-12）：只认人物表里已有的人（目前都是导演），没有的照常是文字。
  // shown 是页面上显示的写法（英文版是英文），zh 是中文资料里的写法（中文版就是 shown）；两边人数相同时按位置配对。
  // 名字后面的括号说明（「芭芭拉·哈默（采访者、声音）」）不算名字；一格里写了几个人的不拆。返回 [{name, id}]，name 原样，找不到时 id 为 ''。
  function creditIds(shown, zh, idx) {
    shown = [].concat(shown || []); zh = [].concat(zh || []);
    var pair = zh.length === shown.length;
    return shown.map(function (name, i) {
      var a = bare(pair ? zh[i] : name), b = bare(name), d = { cn: '', o: '' };
      [a, b].forEach(function (n) { if (!n || /[\/、，,＆&]/.test(n)) return; if (enKey(n)) d.o = d.o || n; else d.cn = d.cn || n; });
      return { name: String(name == null ? '' : name), id: idx && (d.cn || d.o) ? idOf(d, idx) : '' };
    });
  }
  function bare(n) { return String(n == null ? '' : n).replace(/\s*[（(][^）)]*[）)]\s*/g, ' ').trim(); }

  var api = { directorsOf: directorsOf, index: index, idOf: idOf, idsOf: idsOf, newId: newId, cnKey: cnKey, enKey: enKey, enTokens: enTokens, initial: initial, photoCredit: photoCredit, creditIds: creditIds };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SparrowPeople = api;
})(typeof window !== 'undefined' ? window : this);
