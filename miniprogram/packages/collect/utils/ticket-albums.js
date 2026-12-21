/* 由 tools/build-fallback.js 从 shared/ticket-albums.js 复制，请改 shared/ticket-albums.js 后重新运行。 */
/* 专题票根收藏册分组与自适应视图规则（网站 js/tickets.js 与小程序 packages/collect/tickets 共用）。 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SparrowTicketAlbums = factory();
})(typeof self === "undefined" ? this : self, function () {
  "use strict";
  const ALBUM_AUTO_TICKETS = 24, ALBUM_AUTO_BOOKS = 3, LOOSE_BOOK = "__other__";
  function groupByProgramme(rows, swatchOf) {
    const map = new Map();
    for (const row of rows || []) {
      const prog = String(row.programme || "").trim(), id = prog || LOOSE_BOOK;
      let g = map.get(id);
      if (!g) {
        g = { id, programme: prog, programmeId: row.programmeId || "", rows: [], firstDate: "", lastDate: "", years: new Set(), badges: { slam: 0, hidden: 0, checkin: 0, autograph: 0, limited: 0 } };
        map.set(id, g);
      }
      if (!g.programmeId && row.programmeId) g.programmeId = row.programmeId;
      g.rows.push(row);
      const d = String(row.date || "");
      if (d) {
        if (!g.lastDate || d > g.lastDate) g.lastDate = d;
        if (!g.firstDate || d < g.firstDate) g.firstDate = d;
        if (d.length >= 4) g.years.add(d.slice(0, 4));
      }
      if (row.slam) g.badges.slam++;
      if (row.hidden) g.badges.hidden++;
      if (row.checkedIn) g.badges.checkin++;
      if (row.autographs && row.autographs.length) g.badges.autograph++;
      if (row.limited) g.badges.limited++;
    }
    const fallbackSwatch = { dark: "#1d1a17", mid: "#3a332c", bright: "#e9d8bc", stock: "#f3ecdd", accent: "#8e2a22" };
    return [...map.values()].map(g => {
      const withArt = g.rows.filter(r => r.art);
      const covers = (withArt.length >= 3 ? withArt : withArt.concat(g.rows.filter(r => !r.art))).slice(0, 3);
      const sw = typeof swatchOf === "function" ? swatchOf(covers[0] || g.rows[0]) : fallbackSwatch;
      return { ...g, count: g.rows.length, years: [...g.years].sort().reverse(), covers, swatch: sw };
    }).sort((a, b) => (a.id === LOOSE_BOOK) - (b.id === LOOSE_BOOK) || b.lastDate.localeCompare(a.lastDate) || b.count - a.count || a.programme.localeCompare(b.programme, "zh"));
  }
  function resolveAlbumView(rows, pref) {
    if (pref === "books" || pref === "timeline") return pref;
    const list = rows || [];
    if (list.length < ALBUM_AUTO_TICKETS) return "timeline";
    const progs = new Set();
    for (const r of list) progs.add(String(r.programme || "").trim() || LOOSE_BOOK);
    return progs.size >= ALBUM_AUTO_BOOKS ? "books" : "timeline";
  }
  function bookRange(book) {
    if (!book || (!book.firstDate && !book.lastDate)) return "";
    const a = book.firstDate || book.lastDate, b = book.lastDate || book.firstDate;
    if (a.slice(0, 7) === b.slice(0, 7)) return a.slice(0, 7).replace("-", ".");
    if (a.slice(0, 4) === b.slice(0, 4)) return `${a.slice(0, 7).replace("-", ".")}–${b.slice(5, 7)}`;
    return `${a.slice(0, 4)}–${b.slice(0, 4)}`;
  }
  function bookBadges(book, tr = x => x) {
    const b = book?.badges || {}, list = [];
    if (b.slam) list.push({ k: "slam", t: tr("满贯") });
    if (b.hidden) list.push({ k: "hidden", t: tr("隐藏款") });
    if (b.autograph) list.push({ k: "autograph", t: tr("嘉宾签名") });
    if (b.checkin && list.length < 3) list.push({ k: "checkin", t: tr("现场认证") });
    return list.slice(0, 3);
  }
  return { ALBUM_AUTO_TICKETS, ALBUM_AUTO_BOOKS, LOOSE_BOOK, groupByProgramme, resolveAlbumView, bookRange, bookBadges };
});
