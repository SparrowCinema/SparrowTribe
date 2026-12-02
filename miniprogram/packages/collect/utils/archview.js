// 排片档案馆的显示辅助（分包 archive / archive-detail 共用，与网站 js/archive.js 的 archRows / archTally 一致）：
// 看过与否从观影护照算（同一场次键，或同一天看过这部影片），场次改期 / 取消按 data.changes 标出。
const U = require('../../../utils/util.js'), W = require('../../../utils/watched.js'), Want = require('../../../utils/want.js'), G = require('../../../utils/growth.js'), Arch = require('../../../utils/archstore.js');
const AR = Arch.A;
const SITE = 'https://sparrowcinema.org/';
const abs = u => !u || /^(https?:|\/)/.test(u) ? u : SITE + u;
const isEvent = (f, idx) => !!(idx && idx.F && idx.F[f] && idx.F[f].ev);
function filmIds(f, idx) {
  const o = idx && idx.F && idx.F[f];
  if (o && o.ev) return [];
  if (o && Array.isArray(o.screeningParts) && o.screeningParts.length) return o.screeningParts.filter(id => idx.F[id] && !idx.F[id].ev);
  return [f];
}
function watchedOne(f, iso, key) { const rec = W.all()[f]; if (!rec || rec.del) return null; const vs = G.views(rec); return vs.find(v => v.k === key) || vs.find(v => v.d === iso) || null; }
function watchedOn(f, iso, key, idx) {
  if (isEvent(f, idx)) return null;
  const o = idx && idx.F && idx.F[f];
  if (o && Array.isArray(o.screeningParts) && o.screeningParts.length) {
    const direct = watchedOne(f, iso, key);
    if (direct) return direct;
    const parts = filmIds(f, idx);
    if (!parts.length) return null;
    const hit = parts.map(id => watchedOne(id, iso, key));
    return hit.every(Boolean) ? hit[0] : null;
  }
  return watchedOne(f, iso, key);
}
function ctx(data, idx) {
  const byKey = new Map(data.shows.map(s => [U.keyOf(s), s])), today = W.iso(new Date());
  return {
    byKey,
    resolve: k => { const c = (data.changes || {})[k]; return c ? (c.to === undefined ? undefined : c.to) : undefined; },
    isPastRow: r => { const s = byKey.get(r.key); return s && idx.F[s.id] ? U.ended(s, idx) : r.iso < today; }
  };
}
function rows(e, data, idx) { const c = ctx(data, idx); return AR.rowsOf(e, c).map(r => Object.assign(r, { ev: isEvent(r.f, idx), watched: watchedOn(r.f, r.iso, r.key, idx) })); }
function tally(e, data, idx) {
  const c = ctx(data, idx), rs = rows(e, data, idx); let seen = 0, check = 0; const missSet = new Set();
  rs.forEach(r => {
    if (r.ev) return;
    if (r.watched) seen++;
    else {
      if (!r.skip && c.isPastRow(r)) check++;
      filmIds(r.f, idx).forEach(id => { if (idx.F[id] && !idx.F[id].ev && !W.get(id) && !Want.isOn(id)) missSet.add(id); });
    }
  });
  return { rows: rs, n: rs.length, seen, check, miss: [...missSet], ctx: c };
}
function place(idx, v, h) { const vn = idx.VN[v], hl = vn && (vn.halls || []).find(x => x.id === h); return [vn && vn.city, vn ? (vn.short || vn.name) : '', hl ? (hl.short || hl.name) : ''].filter(Boolean).join(' · '); }
function stamp(r, idx) {
  if (!r.iso || isEvent(r.f, idx)) return [];
  const done = [];
  filmIds(r.f, idx).forEach(id => {
    if (watchedOne(id, r.iso, r.key)) return;
    const prev = W.all()[id] ? JSON.parse(JSON.stringify(W.all()[id])) : null;
    const base = prev && !prev.del ? prev : {};
    const res = G.putView(base, -1, { d: r.iso, r: 0, k: r.key });
    if (!res.rec) return;
    const o = Object.assign({}, res.rec); delete o.del; W.set(id, o);
    done.push({ f: id, prev });
  });
  return done;
}
function unstamp(list) {
  for (let i = (list || []).length - 1; i >= 0; i--) {
    const x = list[i];
    if (x.prev && !x.prev.del && x.prev.d) W.set(x.f, x.prev);
    else W.remove(x.f);
  }
}
module.exports = { AR, Arch, abs, isEvent, filmIds, watchedOn, ctx, rows, tally, place, stamp, unstamp };
