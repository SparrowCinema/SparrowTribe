// 导演人物编号（小程序，2026-12-12 第三步）：与网站 js/people.js 同一套规则。
// 人物表 data.people 随片库清单（getData v3 的 meta）下发，按名字对编号的规则在 utils/people.js（shared/people.js 原样复制，tools/check-people.js 核对）。
// 影片数据里不存编号：打开影片页或导演页时按导演名字对上。英文版的 dir 已换成英文，中文原名在 dirZh（utils/i18n.js），对编号仍按中文名。
const P = require('./people.js');
const Lib = require('./library.js');
const I = require('./i18n.js');

let SRC = null, IDX = null;
const SPLIT_SHOWN = /\s*(?:\/|、|，|,|＆|&|\s+and\s+)\s*/;

// 人物索引；人物表还没到（旧版云函数、离线兜底数据）时返回 null，影片页的导演名照常显示为文字
function index(data) {
  const ps = data && data.people;
  if (!Array.isArray(ps) || !ps.length) return null;
  if (SRC !== ps) { SRC = ps; IDX = P.index(ps); FILM_IDS = new WeakMap(); MAP = null; CREDITS = null; }
  return IDX;
}

// 一部影片的导演（co=true 时是联合导演）：[{id, name}]，name 是本片里的写法（英文版用英文写法）
function entries(f, co, data) {
  const idx = index(data), en = I.isEn();
  const zh = co ? (f.coDirectorZh != null ? f.coDirectorZh : f.coDirector) : (f.dirZh != null ? f.dirZh : f.dir);
  if (!zh || !idx) return [];
  const enObj = !co && en && f.dirZh != null ? { dir: f.dir } : null;
  const ds = P.directorsOf({ dir: zh, dirO: co ? '' : (f.dirOZh != null ? f.dirOZh : f.dirO) }, enObj);
  const shown = en ? String((co ? f.coDirector : f.dir) || '').replace(/\s*[（(][^）)]*[）)]\s*/g, ' ').split(SPLIT_SHOWN).map(s => s.trim()).filter(Boolean) : [];
  return ds.map((d, i) => {
    const id = P.idOf(d, idx), p = id ? idx.byId[id] : null;
    return { id, name: en ? (shown.length === ds.length ? shown[i] : (p && p.o) || d.o || d.cn) : d.cn };
  });
}

// 页面用：[{id, name, sep}]，sep 是名字前的分隔（第一个为空）。没有一个名字对上编号时返回空数组，页面照常显示原文
function links(f, co, data) {
  const es = entries(f, co, data);
  if (!es.some(e => e.id)) return [];
  return es.map((e, i) => ({ id: e.id, name: e.name, sep: i ? ' / ' : '' }));
}

// 一部影片所有导演（含联合导演）的编号；推荐「同导演」也用它（utils/recommend.js 的 ctx.directorIds）
let FILM_IDS = new WeakMap();
function filmIds(f, data) {
  if (!f || !index(data)) return [];
  const key = f;
  let ids = FILM_IDS.get(key);
  if (!ids) { ids = [...new Set(entries(f, false, data).concat(entries(f, true, data)).map(e => e.id).filter(Boolean))]; FILM_IDS.set(key, ids); }
  return ids;
}

// 人物编号 → 片库里这位导演执导（含联合导演）的影片；活动、联映组合不算，同一部片只算一次
let MAP = null, MAP_SRC = null;
function filmMap(data) {
  if (!index(data)) return new Map();
  if (MAP && MAP_SRC === data.films) return MAP;
  const m = new Map(), done = new Set();
  for (const f of data.films || []) {
    if (done.has(f.id) || !Lib.catalogueFilm(f)) continue;
    done.add(f.id);
    filmIds(f, data).forEach(id => { let a = m.get(id); if (!a) m.set(id, a = []); a.push(f); });
  }
  MAP = m; MAP_SRC = data.films;
  return m;
}

// 影片信息里的编剧、主演、出镜（2026-12-12，与网站 js/people.js 的 creditNamesHTML 一致）：名字是人物表里已有的人就可以点，
// 英文版按中文资料（writersZh / castZh，utils/i18n.js）对编号。返回 [{id, name, sep}]；一个都对不上时返回空数组，页面照常显示原文
function creditLinks(f, kind, data) {
  const idx = index(data), list = (f && f[kind]) || [];
  if (!idx || !list.length) return [];
  const es = P.creditIds(list, f[kind + 'Zh'], idx);
  if (!es.some(e => e.id)) return [];
  return es.map((e, i) => ({ id: e.id, name: e.name, sep: i ? ' / ' : '' }));
}
const creditRole = (f, kind) => kind === 'cast' ? ((f.genre || []).includes('纪录片') ? '出镜' : '主演') : (f.writerLabel || '编剧');

// 人物编号 → 这个人在片库里做编剧、主演或出镜的影片：[{f, roles}]，同一部片只算一次
let CREDITS = null, CREDITS_SRC = null;
function creditMap(data) {
  const idx = index(data);
  if (!idx) return new Map();
  if (CREDITS && CREDITS_SRC === data.films) return CREDITS;
  const m = new Map(), done = new Set();
  for (const f of data.films || []) {
    if (done.has(f.id) || !Lib.catalogueFilm(f)) continue;
    done.add(f.id);
    ['writers', 'cast'].forEach(kind => P.creditIds(f[kind], f[kind + 'Zh'], idx).forEach(e => {
      if (!e.id) return;
      let a = m.get(e.id); if (!a) m.set(e.id, a = []);
      let r = a.find(y => y.f === f); if (!r) a.push(r = { f, roles: [] });
      const role = creditRole(f, kind); if (!r.roles.includes(role)) r.roles.push(role);
    }));
  }
  CREDITS = m; CREDITS_SRC = data.films;
  return m;
}

function person(id, data) { const idx = index(data); return idx ? idx.byId[id] || null : null; }

// 「也译作」：只列真正不同的写法（只差间隔号、空格、大小写的不算）
function alts(p, en) {
  return (p.alt || []).filter(a => en ? /[A-Za-z]/.test(a) && P.enKey(a) !== P.enKey(p.o || '') : /[㐀-鿿぀-ヿ가-힯]/.test(a) && P.cnKey(a) !== P.cnKey(p.cn));
}

// 短片合辑里一部短片的导演（2026-12-12）：[{id, name, sep}]；没有一个名字对上编号时返回空数组，页面照常显示原文
function partLinks(m, data) {
  const idx = index(data), en = I.isEn();
  if (!m || !m.dir || !idx) return [];
  const ds = P.directorsOf({ dir: m.dir, dirO: m.dirO || '' });
  const shown = en && m.dirO ? String(m.dirO).split(SPLIT_SHOWN).map(s => s.trim()).filter(Boolean) : [];
  const es = ds.map((d, i) => ({ id: P.idOf(d, idx), name: shown.length === ds.length ? shown[i] : (en && d.o) || d.cn }));
  if (!es.some(e => e.id)) return [];
  return es.map((e, i) => ({ id: e.id, name: e.name, sep: i ? ' / ' : '' }));
}

module.exports = { index, entries, links, partLinks, creditLinks, creditMap, filmIds, filmMap, person, alts };
