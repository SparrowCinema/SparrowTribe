/* 由 tools/build-fallback.js 从 shared/ticket-albums.js 复制，请改 shared/ticket-albums.js 后重新运行。 */
/* 专题票根收藏册分组与自适应视图规则（网站 js/tickets.js 与小程序 packages/collect/tickets 共用）。 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SparrowTicketAlbums = factory();
})(typeof self === "undefined" ? this : self, function () {
  "use strict";
  const ALBUM_AUTO_TICKETS = 24, ALBUM_AUTO_BOOKS = 3, LOOSE_BOOK = "__other__";
  function groupByProgramme(rows, swatchOf, kind = "books") {
    const map = new Map();
    for (const row of rows || []) {
      const prog = String(row.programme || "").trim(), id = kind === "books" ? prog || LOOSE_BOOK : period(row, kind);
      let g = map.get(id);
      if (!g) {
        g = { id, kind, programme: kind === "books" ? prog : "", programmeId: row.programmeId || "", rows: [], firstDate: "", lastDate: "", years: new Set(), badges: { slam: 0, hidden: 0, checkin: 0, autograph: 0, limited: 0 } };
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
    if (["books","years","months","timeline"].includes(pref)) return pref;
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
  const COVER_KEY = "sparrow-ticket-covers-v1";
  function period(row, kind) {
    const d = String(row.date || "");
    return /^\d{4}-(0[1-9]|1[0-2])(?:-|$)/.test(d) ? d.slice(0, kind === "years" ? 4 : 7) : "undated";
  }
  function label(book, tr, en) {
    if (book.kind === "books") return book.programme || tr("我的散票集");
    if (book.id === "undated") return tr("日期未定");
    if (book.kind === "years") return book.id + (en ? " · Yearbook" : " 年度观影纪念册");
    return en ? book.id.replace("-", " · ") : book.id.slice(0,4) + "年" + Number(book.id.slice(5)) + "月";
  }
  // Each step remembers its shelf. A month reached through a year shares its cover with the direct route.
  function browse(rows, view, path, split, searching, swatch, covers = {}) {
    if (view === "timeline" || searching) return { rows, books: [], options: [], path, split, shelf: false };
    let current = null, parent = null, topic = "", kind = view;
    const valid = [];
    function decorate(b) {
      const key = JSON.stringify([b.kind, b.kind === "books" ? "" : topic, b.id]);
      const chosen = b.rows.find(r => r.key === covers[key]);
      if (chosen) b.covers = [chosen, ...b.covers.filter(r => r !== chosen)].slice(0,3);
      b.coverKey = key;
      b.coverIndex = chosen ? b.rows.indexOf(chosen) + 1 : 0;
      return b;
    }
    for (const step of path) {
      const book = groupByProgramme(rows, swatch, step.kind).find(b => b.id === step.id);
      if (!book) { split = step.kind; break; }
      valid.push(step);
      parent = current;
      current = decorate(book);
      if (book.kind === "books") topic = book.id;
      rows = book.rows;
    }
    const options = [];
    if (current) {
      kind = "flat";
      if (current.kind !== "months") {
        for (const unit of ["years","months"]) {
          if (new Set(rows.map(r => period(r, unit))).size > 1) options.push(unit);
        }
      }
      if (options.length) options.unshift("flat");
      if (options.includes(split)) kind = split;
    } else if (view !== "books") options.push("years","months");
    const shelf = kind !== "flat" && rows.length > 0;
    const books = shelf ? groupByProgramme(rows, swatch, kind).map(decorate) : [];
    return { current, parent, topic, rows, books, options, kind, path: valid, split: kind, shelf };
  }
  function heading(page, tr, en) {
    const b = page.current;
    if (!b) return "";
    const prefix = page.topic && b.kind !== "books" ? (page.topic === LOOSE_BOOK ? tr("我的散票集") : page.topic) + " · " : "";
    return prefix + label(b,tr,en);
  }
  function choices(page,tr) {
    return page.current ? [tr("自动选取"), ...page.rows.map(r => [r.title,r.date,r.time].filter(Boolean).join(" · "))] : [];
  }
  // Use the existing wall's header area so large walls stay within the canvas limit.
  function coverBand(ctx, width, book, title, caption, draw) {
    const s = book.swatch;
    ctx.save();
    ctx.fillStyle = s.dark; ctx.fillRect(0,0,width,192);
    ctx.fillStyle = "#d9b779"; ctx.fillRect(25,0,3,192);
    ctx.strokeStyle = "#d9b77988"; ctx.strokeRect(40,12,width-56,168);
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillStyle = "#e4c48b"; ctx.font = "bold 20px serif";
    ctx.fillText("SPARROW CINEMA    /    COLLECTOR’S EDITION",168,47,width-224);
    ctx.fillStyle = "#fff4de"; ctx.font = 'bold 46px "Noto Serif SC","Songti SC","Noto Sans SC","PingFang SC",serif';
    ctx.fillText(title,166,99,width-222);
    ctx.fillStyle = "#e4c48b"; ctx.font = '22px "Noto Sans SC","PingFang SC",sans-serif';
    ctx.fillText(caption,168,149,width-224);
    ctx.restore();
    draw({x:66,y:24,w:70,h:144});
  }
  return { browse, label, heading, choices, COVER_KEY, coverBand, ALBUM_AUTO_TICKETS, ALBUM_AUTO_BOOKS, LOOSE_BOOK, groupByProgramme, resolveAlbumView, bookRange, bookBadges };
});
