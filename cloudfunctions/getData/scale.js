'use strict';
// Versioned read-only catalogue pages. No user data or sync records enter these files.
const crypto = require('crypto');
const MAX = 448 * 1024; // reserve substantial headroom below the 1 MB wx.cloud limit
const DETAIL_MAX = 800 * 1024;
const DROP = ['syn','bio','st','parts','contentReview','contentNote','editorial','highlights','links'];
const bytes = x => Buffer.byteLength(JSON.stringify(x), 'utf8');
const digest = s => crypto.createHash('sha256').update(s).digest('hex');
const filmKey = id => digest(String(id));
const VERSION = /^[a-f0-9]{24}$/;
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o && o[k] !== undefined).map(k => [k, o[k]]));
const lean = o => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !DROP.includes(k)));
const honorNames = honors => [...new Set((honors || []).map(h => String(h==null?'':h).slice(String(h==null?'':h).indexOf('｜')+1).trim().split(/\s+[·•]\s+/)[0].trim()).filter(Boolean))];
const split = (rows, make) => {
  const out = []; let batch = [], n = 0;
  for (const row of rows) {
    const size = bytes(row) + 1;
    if (size + 256 > MAX) throw Error('catalogue record too large: ' + size);
    if (batch.length && n + size + 256 > MAX) { out.push(make(batch)); batch = []; n = 0; }
    batch.push(row); n += size;
  }
  if (batch.length) out.push(make(batch));
  for (const x of out) if (bytes(x) > MAX) throw Error('catalogue page too large');
  return out;
};
// Produces a manifest and immutable pages. Every film/detail and every screening is stored exactly once.
// today 按北京时间（与 v2 的 todayBJ 一致），凌晨 0–8 点部署时不会把昨天已结束的专题算成进行中
function build(data, write, today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0,10)) {
  const active = new Set((data.programmes || []).filter(p => p.ongoing || !p.end || p.end >= today).map(p => p.id));
  const v = digest('scale-v3.1\n' + JSON.stringify([...active]) + '\n' + JSON.stringify(data)).slice(0,24);
  const base = 'data/scale/' + v + '/';
  const put = (path, value) => write(base + path + '.json', value);
  const meta = [], add = (k, o) => Object.entries(o || {}).forEach(([id, value]) => meta.push([k, id, value]));
  // Arrays are kept in source order, including venues with identical display names.
  for (const p of data.programmes || []) meta.push(['programme', p]);
  for (const p of data.venues || []) meta.push(['venue', p]);
  add('alias', data.aliases); add('change', data.changes);
  if (data.config) meta.push(['config', data.config]);
  if (data.guide) meta.push(['guide', data.guide]);
  if (data.festivalDates) meta.push(['festivalDates', data.festivalDates]); // 影展日历的重要日期（data/festival-dates.json），小程序 packages/festival 用
  // 导演人物表（data/people.json，2026-12-12 小程序导演页）：整张表一行，小程序据此把影片的导演名对上人物编号
  if (Array.isArray(data.people) && data.people.length) meta.push(['people', data.people]);
  // 导演深度履历库（data/people-bios.json）：逐条写入 meta，由 split 自动分页，不撑爆单页上限
  if (data.peopleBios && typeof data.peopleBios === 'object') add('personBio', data.peopleBios);
  const en = data.en || {};
  for (const k of ['ui','exact','programmes','venues']) add('en.' + k, en[k]);
  const metas = split(meta, rows => ({ rows }));
  metas.forEach((x, i) => put('meta-' + i, x));
  const used = new Set((data.shows || []).filter(s => active.has(s.p)).map(s => s.id));
  const current = [], archive = []; const ids = new Set();
  for (const f of data.films || []) {
    if (ids.has(f.id)) throw Error('duplicate film ID: ' + f.id); ids.add(f.id);
    const e = (en.films || {})[f.id];
    const l = lean(f), fx = honorNames(f.honors); if (fx.length) l.fx = fx;
    const detail = {ok:true, film:f.id, d:pick(f,DROP), e:e ? pick(e,DROP) : null};
    if (bytes(detail) > DETAIL_MAX) throw Error('film detail exceeds response budget: ' + f.id);
    put('film/' + filmKey(f.id), detail);
    (active.has(f.prog) || used.has(f.id) ? current : archive).push(['film', l, e ? lean(e) : null]);
  }
  for (const s of data.shows || []) (active.has(s.p) ? current : archive).push(['show', s]);
  const a = split(current, rows => ({ rows })), b = split(archive, rows => ({ rows }));
  a.concat(b).forEach((x,i) => put('page-' + i, x));
  const manifest = {ok:true, scale:3, version:v, metaPages:metas.length, initialPages:a.length, pageCount:a.length+b.length, active:[...active], films:ids.size, shows:(data.shows || []).length};
  write('data/scale/manifest.json', manifest);
  return manifest;
}
function metaFor(x, en) {
  return {ok:true, rows:(x.rows || []).filter(r => en || !r[0].startsWith('en.')).map(r => !en && r[0] === 'personBio' && r[2] && r[2].en ? [r[0], r[1], Object.fromEntries(Object.entries(r[2]).filter(([k]) => k !== 'en'))] : r)};
}
function pageFor(x, en) {
  return {ok:true, rows:(x.rows || []).map(r => r[0] === 'film' && !en ? [r[0],r[1]] : r)};
}
// The caller supplies a fixed-site JSON reader. No arbitrary URLs or paths can enter it.
async function serve(event, read) {
  const lang = event.lang === 'en', kind = event.kind || 'manifest';
  if (kind === 'manifest') {
    const m = await read('data/scale/manifest.json');
    if (!m || m.scale !== 3 || !VERSION.test(m.version)) throw Error('invalid manifest');
    return m;
  }
  const v = String(event.version || '');
  if (!VERSION.test(v)) return {ok:false, scale:3, error:'invalid version'};
  const base = 'data/scale/' + v + '/';
  let result, used = v;
  if (kind === 'film') {
    if (typeof event.film !== 'string' || !event.film || event.film.length > 512) return {ok:false, scale:3, error:'invalid film'};
    const key = 'film/' + filmKey(event.film) + '.json';
    let x = await read(base + key).catch(() => null);
    // 网站每次部署只保留当前版本的 data/scale/<版本>/（build-scale.js 先整目录删除）。小程序开着期间网站一更新，
    // 它手里的旧版本号就取不到任何影片长文，影片页简介、导演介绍、创作背景整块空白（2026-12-08 修复）。
    // 影片文件名与版本无关，所以旧版本取不到时改读当前清单的版本再取一次。
    if (!x || x.film !== event.film) {
      const m = await read('data/scale/manifest.json').catch(() => null);
      if (m && m.scale === 3 && VERSION.test(m.version) && m.version !== v) {
        x = await read('data/scale/' + m.version + '/' + key).catch(() => null);
        used = m.version;
      }
    }
    if (!x || x.film !== event.film) return {ok:false, scale:3, error:'unknown film'};
    result = {...x, e:lang ? x.e : null};
  } else if (kind === 'meta' || kind === 'page') {
    const i = event.index;
    if (!Number.isInteger(i) || i < 0 || i > 100000) return {ok:false, scale:3, error:'invalid index'};
    const x = await read(base + kind + '-' + i + '.json');
    if (!x || !Array.isArray(x.rows)) throw Error('invalid page');
    result = kind === 'meta' ? metaFor(x,lang) : pageFor(x,lang);
  } else return {ok:false, scale:3, error:'invalid kind'};
  const out = {...result, scale:3, version:used};
  if (bytes(out) > DETAIL_MAX) throw Error('response exceeds budget');
  return out;
}
module.exports = {build,serve,filmKey,bytes,MAX,DROP};
