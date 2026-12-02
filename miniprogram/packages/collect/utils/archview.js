// 排片档案馆的显示辅助（分包 archive / archive-detail 共用，与网站 js/archive.js 的 archRows / archTally 一致）：
// 看过与否从观影护照算（同一场次键，或同一天看过这部影片），场次改期 / 取消按 data.changes 标出。
const U = require('../../../utils/util.js'), W = require('../../../utils/watched.js'), G = require('../../../utils/growth.js'), Arch = require('../../../utils/archstore.js');
const AR = Arch.A;
const SITE = 'https://sparrowcinema.org/';
const abs = u => !u || /^(https?:|\/)/.test(u) ? u : SITE + u;
function watchedOn(f, iso, key) { const rec = W.all()[f]; if (!rec || rec.del) return null; const vs = G.views(rec); return vs.find(v => v.k === key) || vs.find(v => v.d === iso) || null; }
function ctx(data, idx) {
  const byKey = new Map(data.shows.map(s => [U.keyOf(s), s])), today = W.iso(new Date());
  return {
    byKey,
    resolve: k => { const c = (data.changes || {})[k]; return c ? (c.to === undefined ? undefined : c.to) : undefined; },
    isPastRow: r => { const s = byKey.get(r.key); return s && idx.F[s.id] ? U.ended(s, idx) : r.iso < today; }
  };
}
function rows(e, data, idx) { const c = ctx(data, idx); return AR.rowsOf(e, c).map(r => Object.assign(r, { watched: watchedOn(r.f, r.iso, r.key) })); }
function tally(e, data, idx) {
  const c = ctx(data, idx), rs = rows(e, data, idx); let seen = 0, check = 0;
  rs.forEach(r => { if (r.watched) seen++; else if (!r.skip && c.isPastRow(r)) check++; });
  const miss = [...new Set(rs.filter(r => !rs.some(x => x.f === r.f && x.watched)).map(r => r.f))];
  return { rows: rs, n: rs.length, seen, check, miss, ctx: c };
}
function place(idx, v, h) { const vn = idx.VN[v], hl = vn && (vn.halls || []).find(x => x.id === h); return [vn && vn.city, vn ? (vn.short || vn.name) : '', hl ? (hl.short || hl.name) : ''].filter(Boolean).join(' · '); }
function stamp(r) { if (!r.iso) return false; const rec = W.all()[r.f], base = rec && !rec.del ? rec : {}; const res = G.putView(base, -1, { d: r.iso, r: 0, k: r.key }); if (!res.rec) return false; const o = Object.assign({}, res.rec); delete o.del; W.set(r.f, o); return true; }
module.exports = { AR, Arch, abs, watchedOn, ctx, rows, tally, place, stamp };
