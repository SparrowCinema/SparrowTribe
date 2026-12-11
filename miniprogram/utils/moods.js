/* 麻雀观影护照 · 口味标签与影片页「你可能还会喜欢」里口味相同的片（纯客户端，网站与小程序共用；小程序副本由 tools/build-fallback.js 复制）。
   口味标签（影片 moods 字段）根据影片简介整理，只作参考，不是官方分类；规则见 CONTRIBUTING.md「口味标签」。
   片单筛选：选多个标签时取同时符合的影片（交集），每个开关旁的数字是再加上它之后还剩几部，0 部的开关不可点。
   相似影片：只在同一个仍在进行或即将开始的专题里找，候选须至少有一个相同的口味标签，且在该专题还有未放映场次或场次待公布。
   评分公开透明：每个相同口味标签 3 分，相同类型每个 1.5 分（最多算 2 个），同一单元再加 1 分；同分时有待映场次的优先。 */
(function (root) {
  'use strict';

  // 顺序即界面上开关的顺序
  var TAGS = ['烧脑', '轻松', '沉重', '催泪', '浪漫', '黑色幽默', '紧张刺激', '节奏明快', '慢节奏', '适合带孩子']; // 成对的另一面：轻松/沉重、慢节奏/节奏明快
  var MIN_TAGGED = 6; // 片单里至少这么多部已打标签、且用到至少 2 个标签，才显示口味开关

  function of(f) {
    var m = f && f.moods;
    if (!Array.isArray(m)) return [];
    return TAGS.filter(function (t) { return m.indexOf(t) >= 0; });
  }

  function matches(f, selected) {
    if (!selected || !selected.length) return true;
    var m = of(f);
    return selected.every(function (t) { return m.indexOf(t) >= 0; });
  }

  // 片单够不够做口味筛选
  function eligible(films) {
    var n = 0, used = {};
    (films || []).forEach(function (f) { var m = of(f); if (m.length) { n++; m.forEach(function (t) { used[t] = 1; }); } });
    return n >= MIN_TAGGED && Object.keys(used).length >= 2;
  }

  // 开关列表：{tag, on, count, disabled}；count = 已选标签再加上这个标签后剩下的部数
  function chips(films, selected) {
    selected = selected || [];
    films = films || [];
    return TAGS.map(function (t) {
      var on = selected.indexOf(t) >= 0;
      var want = on ? selected : selected.concat([t]);
      var count = films.filter(function (f) { return matches(f, want); }).length;
      return { tag: t, on: on, count: count, disabled: !on && count === 0 };
    }).filter(function (c) { return c.on || films.some(function (f) { return of(f).indexOf(c.tag) >= 0; }); });
  }

  function inProgramme(p, f) {
    if (!p || !f) return false;
    return f.prog === p.id || !!(p.sections && p.sections[f.id]) || (Array.isArray(p.members) && p.members.indexOf(f.id) >= 0);
  }

  /* ctx: films（候选全集）、programmes（专题列表）、live(p) → 专题未结束、shows、isPast(s)、showDate(s) */
  function similar(film, ctx, limit) {
    if (!film || film.ev) return [];
    ctx = ctx || {};
    limit = limit || 4;
    var src = of(film);
    if (!src.length) return [];
    var live = ctx.live || function () { return true; };
    var isPast = ctx.isPast || function () { return false; };
    var showDate = ctx.showDate || function () { return 0; };
    var shows = ctx.shows || [];
    var progs = (ctx.programmes || []).filter(function (p) { return p && inProgramme(p, film) && live(p); });
    if (!progs.length) return [];
    var srcGenres = film.genre || [];
    var best = {};
    progs.forEach(function (p) {
      var srcSec = p.sections && p.sections[film.id];
      (ctx.films || []).forEach(function (c) {
        if (!c || c.ev || c.id === film.id || !inProgramme(p, c)) return;
        var cm = of(c), shared = src.filter(function (t) { return cm.indexOf(t) >= 0; });
        if (!shared.length) return;
        var mine = shows.filter(function (s) { return s.p === p.id && s.id === c.id; });
        var up = mine.filter(function (s) { return !isPast(s); }).sort(function (a, b) { return showDate(a) - showDate(b); });
        if (mine.length && !up.length) return; // 本专题场次已全部放映结束
        var g = 0;
        (c.genre || []).forEach(function (x) { if (srcGenres.indexOf(x) >= 0) g++; });
        var sameSec = !!(srcSec && p.sections[c.id] === srcSec);
        var score = shared.length * 3 + Math.min(2, g) * 1.5 + (sameSec ? 1 : 0);
        var prev = best[c.id];
        if (prev && prev.score >= score) return;
        best[c.id] = { film: c, score: score, moods: shared, sameSection: sameSec, nextShow: up[0] || null, lastChance: up.length === 1 };
      });
    });
    return Object.keys(best).map(function (k) { return best[k]; }).sort(function (a, b) {
      return b.score - a.score || (b.nextShow ? 1 : 0) - (a.nextShow ? 1 : 0) || String(a.film.cn || '').localeCompare(String(b.film.cn || ''), 'zh');
    }).slice(0, limit);
  }

  var api = { TAGS: TAGS, MIN_TAGGED: MIN_TAGGED, of: of, matches: matches, eligible: eligible, chips: chips, similar: similar, inProgramme: inProgramme };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SparrowMoods = api;
})(typeof window !== 'undefined' ? window : this);
