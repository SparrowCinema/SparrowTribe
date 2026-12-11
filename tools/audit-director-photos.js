#!/usr/bin/env node
/* 导演照片统计（只读，2026-12-12）：数一数 data/people.json 里的导演有多少位在维基数据 / 维基共享资源上有可用照片。
   不下载照片、不改任何数据文件，只打印统计并写一份 JSON 明细（--out）。在 GitHub Actions 里跑（.github/workflows/director-photos.yml）。

   怎么对上人（照着做电影资料库的通常做法：先靠片子的 IMDb 编号确定人，名字只做兜底）：
   1. 影片有 links.imdb 时，按 IMDb 编号在维基数据找到这部片（P345），取它的导演（P57）。
      这部片只有一位导演时直接对上；多位时按外文名 / 中文名对上。—— 记为「按影片对上」，可信。
   2. 没对上的，用外文名（没有外文名用中文名）在维基数据搜人，只认职业是导演 / 编剧 / 电影人的人类条目，
      且名字与我们的写法一致，同名只有一位时才算。—— 记为「按名字对上」，用之前要人工核对。
   3. 有照片（P18）的，到维基共享资源取授权和作者，统计授权种类。

   用法：node tools/audit-director-photos.js [--out director-photos.json] [--limit N]
*/
'use strict';
const fs = require('fs'), path = require('path');
const P = require('../shared/people.js');

const ROOT = path.resolve(__dirname, '..');
const UA = 'SparrowCinemaDirectorPhotoAudit/1.0 (https://github.com/SparrowCinema/SparrowTribe)';
const WD_API = 'https://www.wikidata.org/w/api.php';
const WD_SPARQL = 'https://query.wikidata.org/sparql';
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
// 认作「拍电影的人」的职业：电影导演、导演、编剧、纪录片导演、电影制作人、电影剪辑师、动画师、摄影师（电影）、演员（有些演员也做导演）
const FILM_JOBS = new Set(['Q2526255', 'Q3455803', 'Q28389', 'Q2059704', 'Q1414443', 'Q7042855', 'Q266569', 'Q222344', 'Q33999', 'Q10800557', 'Q1323191', 'Q4220892']);

function arg(name, dflt) { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(url, tries = 4) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      if (r.status === 429 || r.status >= 500) throw new Error('HTTP ' + r.status);
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url.slice(0, 120));
      return await r.json();
    } catch (e) {
      if (i >= tries - 1) throw e;
      await sleep(2000 * (i + 1));
    }
  }
}

// 片库里的影片（与网站同样去重：同一部片在多个专题里只算一次，活动条目不算）
function loadFilms() {
  const cat = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/catalog.json'), 'utf8'));
  const seen = new Map();
  const add = (f, id) => {
    if (!f || f.ev || !f.dir) return;
    // Repeated appearances of a short in multiple compilation screenings are one work.
    const key = imdbOf(f) || (refKey(f) || id);
    if (!seen.has(key)) seen.set(key, Object.assign({}, f, {id}));
  };
  for (const p of cat.programmes || []) {
    if (!p.file) continue;
    const fp = path.join(ROOT, p.file);
    if (!fs.existsSync(fp)) continue;
    for (const f of JSON.parse(fs.readFileSync(fp, 'utf8')).films || []) {
      if (!f || f.ev) continue;
      if (Array.isArray(f.parts) && f.parts.length) f.parts.forEach((m,i) => add(m, f.id + '/part-' + i));
      else add(f, f.id);
    }
  }
  return [...seen.values()];
}
const titleKey = s => String(s || '').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
function refKey(f) {
  const t = titleKey(f.en || f.cn), d = String(f.dir || '');
  return t && f.y && d ? t + '|' + f.y + '|' + d : '';
}

function imdbOf(f) {
  const m = String((f.links && f.links.imdb) || '').match(/tt\d{5,}/);
  return m ? m[0] : '';
}

// 名字是否就是这位导演（外文名不分大小写、重音、姓名顺序；中文名去掉间隔号）
function sameName(person, label) {
  if (!label) return false;
  const e = P.enKey(label), c = P.cnKey(label);
  return [person.cn, person.o].concat(person.alt || []).some(n => n && ((e && P.enKey(n) === e) || (c && P.cnKey(n) === c)));
}

// 名字大致像不像：拉丁字母去掉变音符号后有一个三个字母以上的词相同，或中文名有两个字相同。
// 只用来复核「两边都只有一位导演、名字写法却对不上」的情况
function looseName(person, d) {
  const words = s => new Set(String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z]+/).filter(w => w.length >= 3));
  const han = s => new Set((String(s || '').match(/[\u3400-\u9fff]/g) || []));
  const mine = [person.cn, person.o].concat(person.alt || []);
  const w = new Set(mine.flatMap(n => [...words(n)])), h = new Set(mine.flatMap(n => [...han(n)]));
  if ([...words(d.en)].some(x => w.has(x))) return true;
  return [...han(d.zh)].filter(x => h.has(x)).length >= 2;
}

async function sparqlFilms(imdbIds) {
  const out = new Map(); // imdb -> [{qid, en, zh, image}]
  for (let i = 0; i < imdbIds.length; i += 150) {
    const chunk = imdbIds.slice(i, i + 150);
    const q = `SELECT ?imdb ?dir ?en ?zh ?img WHERE {
      VALUES ?imdb { ${chunk.map(x => JSON.stringify(x)).join(' ')} }
      ?film wdt:P345 ?imdb; wdt:P57 ?dir.
      OPTIONAL { ?dir rdfs:label ?en FILTER(LANG(?en) = "en") }
      OPTIONAL { ?dir rdfs:label ?zh FILTER(LANG(?zh) IN ("zh", "zh-hans", "zh-cn")) }
      OPTIONAL { ?dir wdt:P18 ?img }
    }`;
    const j = await get(WD_SPARQL + '?format=json&query=' + encodeURIComponent(q));
    for (const b of j.results.bindings) {
      const k = b.imdb.value, qid = b.dir.value.split('/').pop();
      const list = out.get(k) || [];
      let d = list.find(x => x.qid === qid);
      if (!d) { d = { qid, en: '', zh: '', image: '' }; list.push(d); }
      if (b.en) d.en = b.en.value;
      if (b.zh && !d.zh) d.zh = b.zh.value;
      if (b.img && !d.image) d.image = decodeURIComponent(b.img.value.split('/').pop()).replace(/_/g, ' ');
      out.set(k, list);
    }
    await sleep(1000);
  }
  return out;
}

async function searchPerson(person) {
  const name = person.o || person.cn;
  const lang = person.o ? 'en' : 'zh';
  const s = await get(`${WD_API}?action=wbsearchentities&format=json&type=item&limit=7&language=${lang}&uselang=${lang}&search=${encodeURIComponent(name)}`);
  const ids = (s.search || []).map(x => x.id);
  if (!ids.length) return null;
  const e = await get(`${WD_API}?action=wbgetentities&format=json&props=labels|aliases|claims&languages=en|zh|zh-hans|zh-cn&ids=${ids.join('|')}`);
  const hits = [];
  for (const id of ids) {
    const ent = e.entities[id]; if (!ent || !ent.claims) continue;
    const vals = p => (ent.claims[p] || []).map(c => c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value).filter(Boolean);
    if (!vals('P31').some(v => v.id === 'Q5')) continue;
    if (!vals('P106').some(v => FILM_JOBS.has(v.id))) continue;
    const names = [].concat(Object.values(ent.labels || {}).map(l => l.value), ...Object.values(ent.aliases || {}).map(a => a.map(x => x.value)));
    if (!names.some(n => sameName(person, n))) continue;
    hits.push({ qid: id, en: (ent.labels.en || {}).value || '', zh: ((ent.labels.zh || ent.labels['zh-hans'] || ent.labels['zh-cn']) || {}).value || '', image: (vals('P18')[0] || '') });
  }
  return hits.length === 1 ? hits[0] : (hits.length > 1 ? { ambiguous: hits.length } : null);
}

async function commonsInfo(files) {
  const out = new Map();
  for (let i = 0; i < files.length; i += 40) {
    const chunk = files.slice(i, i + 40);
    const j = await get(`${COMMONS_API}?action=query&format=json&prop=imageinfo&iiprop=extmetadata|size&iiextmetadatafilter=LicenseShortName|Artist|UsageTerms&titles=${encodeURIComponent(chunk.map(f => 'File:' + f).join('|'))}`);
    const norm = new Map(((j.query && j.query.normalized) || []).map(n => [n.to, n.from]));
    for (const pg of Object.values((j.query && j.query.pages) || {})) {
      const ii = pg.imageinfo && pg.imageinfo[0]; if (!ii) continue;
      const m = ii.extmetadata || {}, title = norm.get(pg.title) || pg.title;
      out.set(title.replace(/^File:/, ''), {
        license: (m.LicenseShortName && m.LicenseShortName.value) || '',
        artist: String((m.Artist && m.Artist.value) || '').replace(/<[^>]+>/g, '').trim().slice(0, 120),
        w: ii.width, h: ii.height,
      });
    }
    await sleep(500);
  }
  return out;
}

function licenseGroup(l) {
  const s = String(l || '').toLowerCase();
  if (/public domain|^pd|cc0/.test(s)) return '公有领域 / CC0（不用署名也可）';
  if (/by-sa/.test(s)) return 'CC BY-SA（署名，相同方式共享）';
  if (/cc by|cc-by/.test(s)) return 'CC BY（署名）';
  if (!s) return '没取到授权';
  return '其他：' + l;
}

// 按影片 IMDb 编号在维基数据对上导演（fetch-director-photos.js 也用这一步，只用这样对上的照片）
async function matchByFilms(limit) {
  const people = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/people.json'), 'utf8')).people;
  const idx = P.index(people);
  const films = loadFilms();

  // 每位导演的影片（含联合导演），以及这部片的导演人数
  const byPerson = new Map(people.map(p => [p.id, []]));
  for (const f of films) {
    const ids = P.idsOf(f, idx);
    ids.forEach(id => { if (id && byPerson.has(id)) byPerson.get(id).push({ f, n: ids.length }); });
  }
  const targets = people.slice(0, limit || people.length).filter(p => byPerson.get(p.id).length);

  // 1. 按影片 IMDb 编号
  const imdbIds = [...new Set(targets.flatMap(p => byPerson.get(p.id).map(x => imdbOf(x.f)).filter(Boolean)))];
  console.log(`片库 ${films.length} 部影片，${targets.length} 位导演有影片；${imdbIds.length} 部带 IMDb 编号，开始查维基数据…`);
  const wdFilms = await sparqlFilms(imdbIds);

  const result = new Map();
  for (const p of targets) {
    for (const { f, n } of byPerson.get(p.id)) {
      const list = wdFilms.get(imdbOf(f)); if (!list || !list.length) continue;
      let d = list.find(x => sameName(p, x.en) || sameName(p, x.zh));
      let sole = false;
      if (!d && n === 1 && list.length === 1) { d = list[0]; sole = true; } // 名字写法对不上，但两边都只有这一位导演
      if (d) {
        const old = result.get(p.id);
        if (!old || (old.sole && !sole) || (old.sole === sole && old.qid === d.qid && !old.image && d.image)) result.set(p.id, Object.assign({ via: 'film', film: f.id, sole }, d));
      }
    }
  }
  return { people, films, byPerson, targets, result };
}

// Name matching alone is never enough. Confirm a candidate using a directing credit on
// a work with the same title and release year, or the same IMDb ID, in the existing catalogue.
async function matchByTitles(targets, byPerson, have, hide, opts) {
  opts = opts || {};
  const candidates = new Map(), failed = [];
  for (const p of targets) {
    if (have.has(p.id) || hide.has(p.id) || p.id === 'to-be-revealed') continue;
    try {
      const found = await searchPerson(p);
      if (found && found.qid && (found.image || opts.noImage) && /^Q\d+$/.test(found.qid)) candidates.set(p.id, found); // noImage：维基数据没挂照片的也核对身份（tools/find-commons-portraits.js 再去维基共享资源找）
    } catch(e) { failed.push(p.id + ': ' + e.message); }
    await sleep(300);
  }
  const out = new Map(), rows = [...candidates];
  for (let i=0;i<rows.length;i+=20) {
    const group = rows.slice(i,i+20), ids = [...new Set(group.map(([,c])=>c.qid))];
    const q = `SELECT ?dir ?imdb ?label ?date WHERE {
      VALUES ?dir { ${ids.map(id=>'wd:'+id).join(' ')} }
      ?film wdt:P57 ?dir.
      OPTIONAL { ?film wdt:P345 ?imdb. }
      OPTIONAL { ?film wdt:P577 ?date. }
      { ?film rdfs:label ?label. } UNION { ?film wdt:P1476 ?label. }
      FILTER(LANG(?label) IN ("en","zh","zh-hans","zh-hant","ja","ko") || LANG(?label)="")
    }`;
    try {
      const j = await get(WD_SPARQL+'?format=json&query='+encodeURIComponent(q));
      const byQ = new Map();
      for (const b of j.results.bindings) {
        const id=b.dir.value.split('/').pop();
        const a=byQ.get(id)||[]; a.push({imdb:b.imdb&&b.imdb.value, title:b.label&&b.label.value, year:b.date&&b.date.value.slice(0,4)}); byQ.set(id,a);
      }
      for (const [id,c] of group) {
        const hits=byQ.get(c.qid)||[];
        const film=(byPerson.get(id)||[]).find(({f})=>hits.some(h=>corroborates(f,h)));
        if(film)out.set(id,Object.assign({},c,{via:'title',film:film.f.id,sole:false}));
      }
    } catch(e){failed.push('title query: '+e.message);}
    await sleep(1000);
  }
  if (opts.unconfirmed) for (const [id,c] of candidates) if (!out.has(id)) opts.unconfirmed.set(id,c); // 名字唯一但片名年份没对上的，留给调用方用别的办法（出生年）核对
  console.log('严格片名/年份交叉核对新增 '+out.size+' 位；查询失败 '+failed.length+' 次');
  failed.forEach(x=>console.log('  '+x));
  return out;
}
function corroborates(f,h) {
  if (imdbOf(f) && h.imdb === imdbOf(f)) return true;
  const key=titleKey(h.title), year=String(f.y||'');
  return key.length>=3 && /^\d{4}$/.test(year) && year===h.year &&
    [f.cn,f.en,f.orig,f.originalTitle].map(titleKey).includes(key);
}

async function main() {
  const { films, byPerson, targets, result } = await matchByFilms(+arg('--limit', 0));

  // 2. 按名字兜底
  let i = 0;
  for (const p of targets) {
    if (result.has(p.id)) continue;
    try {
      const h = await searchPerson(p);
      if (h && h.qid) result.set(p.id, Object.assign({ via: 'name' }, h));
      else if (h && h.ambiguous) result.set(p.id, { via: 'ambiguous', count: h.ambiguous });
    } catch (e) { result.set(p.id, { via: 'error', error: String(e.message || e) }); }
    if (++i % 25 === 0) console.log(`  按名字查了 ${i} 位…`);
    await sleep(300);
  }

  // 3. 照片的授权
  const files = [...new Set([...result.values()].map(r => r.image).filter(Boolean))];
  const info = await commonsInfo(files);

  const rows = targets.map(p => {
    const r = result.get(p.id) || { via: 'none' }, ci = r.image ? info.get(r.image) : null;
    return { id: p.id, cn: p.cn, o: p.o || '', films: byPerson.get(p.id).length, via: r.via, qid: r.qid || '', image: r.image || '', license: ci ? ci.license : '', artist: ci ? ci.artist : '', size: ci ? `${ci.w}x${ci.h}` : '' };
  });

  const count = fn => rows.filter(fn).length;
  const photo = r => !!r.image;
  const lic = {};
  rows.filter(photo).forEach(r => { const g = licenseGroup(r.license); lic[g] = (lic[g] || 0) + 1; });
  const lines = [
    `# 导演照片统计（${new Date().toISOString().slice(0, 10)}）`,
    '',
    `- 统计的导演：${rows.length} 位（片库 ${films.length} 部影片）`,
    `- 在维基数据找到本人：${count(r => r.qid)} 位（按影片 IMDb 编号对上 ${count(r => r.via === 'film')} 位，按名字对上 ${count(r => r.via === 'name')} 位）`,
    `- 有照片：**${count(photo)} 位**（按影片对上的 ${count(r => photo(r) && r.via === 'film')} 位，按名字对上的 ${count(r => photo(r) && r.via === 'name')} 位，后者用前要人工核对）`,
    `- 同名多人、没法自动判断：${count(r => r.via === 'ambiguous')} 位；查询出错：${count(r => r.via === 'error')} 位；没找到：${count(r => r.via === 'none')} 位`,
    `- 片库里有 2 部及以上影片的导演 ${count(r => r.films >= 2)} 位，其中有照片 ${count(r => r.films >= 2 && photo(r))} 位`,
    '',
    '照片授权：',
    ...Object.entries(lic).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k}：${v} 张`),
    '',
    '有照片的前 20 位（按片库影片数）：',
    ...rows.filter(photo).sort((a, b) => b.films - a.films).slice(0, 20).map(r => `- ${r.cn}${r.o ? ' ' + r.o : ''}（${r.films} 部，${r.via === 'film' ? '按影片' : '按名字'}，${r.license || '授权未知'}）`),
  ];
  const text = lines.join('\n');
  console.log('\n' + text);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
  const out = arg('--out', '');
  if (out) fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), rows }, null, 1));
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { main, matchByFilms, sameName, looseName, licenseGroup, imdbOf, get, sleep, UA, matchByTitles, corroborates };
