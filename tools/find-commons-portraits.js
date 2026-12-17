#!/usr/bin/env node
/* 给还没有头像的导演在维基共享资源里找候选照片（2026-12-12）：只列候选，不下载、不改数据。
   tools/fetch-director-photos.js 只用维基数据条目上挂好的照片（P18）。很多导演在维基数据里有条目、
   在维基共享资源里也有影展现场拍的公开授权照片，只是没挂到条目上。这个脚本分两步找：

   1. 认人（和 fetch-director-photos 同一套办法，名字只做兜底）：
      a. 影片的 IMDb 编号 → 维基数据里这部片的导演（可信）；
      b. 按名字在维基数据搜到唯一一位拍电影的人，再用片库里这位导演的影片核对（片名 + 年份，或 IMDb 编号）；
      c. 片名对不上时，人物资料（data/people-bios.json 的 life）里的出生年与维基数据的出生日期（P569）同年也算。
      只靠名字、没有 b / c 佐证的不列。
   2. 找照片：这位导演维基数据条目上的维基共享资源分类（P373），分类里文件名带这位导演名字的照片；
      没有分类时，在维基共享资源按全名搜文件名。文件名像合照（and、&、with、cast、crew、jury、team 等）的不列。
      授权只收公有领域、CC0、CC BY、CC BY-SA（同 fetch-director-photos 的 freeLicense）。

   结果写进 --out（默认 director-portrait-candidates.json）和 GitHub 运行摘要（带缩略图，方便逐张看）。
   人工核对是本人、是单人照之后，把选中的照片按 data/people-photo-reviewed.json 现有格式加进去（id、image、src、checked），
   再运行 node tools/fetch-director-photos.js --reviewed-only 下载并写署名（会再确认一次授权），最后 tools/crop-director-photos.py 裁成正方形。
   需要联网，在 GitHub Actions 里跑（.github/workflows/director-photos-candidates.yml）。

   用法：node tools/find-commons-portraits.js [--out 文件] [--limit N]
*/
'use strict';
const fs = require('fs'), path = require('path');
const A = require('./audit-director-photos.js');
const F = require('./fetch-director-photos.js');
const P = require('../shared/people.js');

const ROOT = path.resolve(__dirname, '..');
const WD_API = 'https://www.wikidata.org/w/api.php';
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
function argv(name, d) { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : d; }
const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));

// 名字里用来比对文件名的词：外文名去掉变音符号后 ≥2 个字母的词；没有外文名时用中文名
function nameTokens(person) {
  const words = String(person.o || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z]+/).filter(w => w.length >= 2);
  return words.length ? { latin: words, cjk: '' } : { latin: [], cjk: P.cnKey(person.cn || '') };
}

// 文件名像合照、剧照、海报或不是人像的，不列
const GROUP = /\b(and|with|cast|crew|jury|team|panel|members|family|friends|group|press conference|premiere of|photocall of|poster|still|scene|trailer|logo|signature|autograph|grave|tomb)\b|&|\+/i;

// 文件名里有没有这位导演：外文名的每个词都要出现（不分大小写、重音、顺序），中文名要整段出现
function fileNamesPerson(file, tok) {
  const t = String(file).replace(/\.[a-z]+$/i, '');
  if (tok.cjk) return P.cnKey(t).includes(tok.cjk);
  const words = new Set(t.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z]+/));
  return tok.latin.length >= 2 && tok.latin.every(w => words.has(w)); // 只有一个词的名字太容易撞名，不列
}

function candidateFile(file, tok) {
  return /\.(jpe?g|png|webp|tiff?)$/i.test(file) && !GROUP.test(file.replace(/_/g, ' ')) && fileNamesPerson(file, tok);
}

function birthYear(life) { const m = String(life || '').match(/(1[89]\d\d|20[0-2]\d)\s*[–-]/); return m ? m[1] : ''; }

async function entities(qids) {
  const out = new Map();
  for (let i = 0; i < qids.length; i += 40) {
    const j = await A.get(`${WD_API}?action=wbgetentities&format=json&props=claims&ids=${qids.slice(i, i + 40).join('|')}`);
    for (const [q, e] of Object.entries(j.entities || {})) {
      const v = p => ((e.claims || {})[p] || []).map(c => c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value).filter(Boolean);
      const born = v('P569')[0];
      out.set(q, { cat: v('P373')[0] || '', image: v('P18')[0] || '', born: born && born.time ? born.time.slice(1, 5) : '' });
    }
    await A.sleep(500);
  }
  return out;
}

async function categoryFiles(cat) {
  const j = await A.get(`${COMMONS_API}?action=query&format=json&list=categorymembers&cmtype=file&cmlimit=100&cmtitle=${encodeURIComponent('Category:' + cat)}`);
  return ((j.query && j.query.categorymembers) || []).map(m => m.title.replace(/^File:/, ''));
}

async function searchFiles(name) {
  const j = await A.get(`${COMMONS_API}?action=query&format=json&list=search&srnamespace=6&srlimit=30&srsearch=${encodeURIComponent('intitle:"' + name + '"')}`);
  return ((j.query && j.query.search) || []).map(m => m.title.replace(/^File:/, ''));
}

async function main() {
  const store = read('data/people-photos.json'), hide = new Set(store.hide || []);
  const have = new Set((store.photos || []).map(p => p.id));
  const reviewed = new Set(((fs.existsSync(path.join(ROOT, 'data/people-photo-reviewed.json')) ? read('data/people-photo-reviewed.json').photos : []) || []).map(p => p.id));
  const bios = (read('data/people-bios.json').profiles) || {};
  const { people, byPerson, targets, result } = await A.matchByFilms(+argv('--limit', 0));
  const byId = new Map(people.map(p => [p.id, p]));
  const missing = targets.filter(p => !have.has(p.id) && !hide.has(p.id) && !reviewed.has(p.id) && p.id !== 'to-be-revealed');
  console.log(`没有头像的导演 ${missing.length} 位`);

  // 1. 认人
  const who = new Map(); // id -> {qid, via}
  for (const p of missing) { const r = result.get(p.id); if (r && r.qid && !r.sole) who.set(p.id, { qid: r.qid, via: 'IMDb' }); }
  const rest = missing.filter(p => !who.has(p.id)), unconfirmed = new Map();
  const titled = await A.matchByTitles(rest, byPerson, new Set(), hide, { noImage: true, unconfirmed });
  for (const [id, r] of titled) who.set(id, { qid: r.qid, via: '片名年份' });
  const ent0 = await entities([...unconfirmed.values()].map(c => c.qid));
  for (const [id, c] of unconfirmed) {
    const by = birthYear((bios[id] || {}).life), e = ent0.get(c.qid);
    if (by && e && e.born === by) who.set(id, { qid: c.qid, via: '出生年' });
  }
  console.log(`认准本人 ${who.size} 位（IMDb ${[...who.values()].filter(x => x.via === 'IMDb').length}，片名年份 ${titled.size}，出生年 ${[...who.values()].filter(x => x.via === '出生年').length}）`);

  // 2. 找照片
  const ent = await entities([...new Set([...who.values()].map(x => x.qid))]);
  const found = [];
  for (const [id, w] of who) {
    const p = byId.get(id), tok = nameTokens(p), e = ent.get(w.qid) || {};
    let files = [], from = '';
    try {
      if (e.cat) { files = (await categoryFiles(e.cat)).filter(f => candidateFile(f, tok)); from = '分类 ' + e.cat; }
      if (!files.length && p.o) { files = (await searchFiles(p.o)).filter(f => candidateFile(f, tok)); from = '按名字搜'; }
    } catch (err) { console.log('  ' + id + ' 查询失败：' + err.message); }
    if (e.image && !files.includes(e.image)) files.unshift(e.image); // 维基数据挂了照片、但 fetch 没收（多半是授权不对），也列出来看看
    if (files.length) found.push({ id, cn: p.cn, o: p.o || '', qid: w.qid, via: w.via, from, files: files.slice(0, 6) });
    await A.sleep(300);
  }
  const meta = await F.commonsMeta([...new Set(found.flatMap(x => x.files))]);
  const rows = [];
  for (const x of found) {
    const ok = x.files.map(f => Object.assign({ image: f }, meta.get(f) || {})).filter(m => m.thumb && !m.nonFree && F.freeLicense(m.lic) && Math.min(m.w, m.h) >= 160);
    if (ok.length) rows.push(Object.assign({}, x, { files: undefined, options: ok.map(m => ({ image: m.image, src: m.page, lic: m.lic, by: m.by, thumb: m.thumb, size: m.w + 'x' + m.h })) }));
  }
  const out = argv('--out', 'director-portrait-candidates.json');
  fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), rows }, null, 1));
  const md = [`# 维基共享资源候选头像（${new Date().toISOString().slice(0, 10)}）`, '',
    `没有头像 ${missing.length} 位；认准本人 ${who.size} 位；找到公开授权候选照片 **${rows.length} 位**。只是候选：逐张确认是本人、是单人照后，加进 data/people-photo-reviewed.json，再运行 fetch-director-photos.js --reviewed-only。`, ''];
  for (const r of rows) {
    md.push(`## ${r.cn}${r.o ? ' ' + r.o : ''}（${r.id}，认人：${r.via}，${r.from || '维基数据照片'}）`);
    md.push(r.options.map(o => `<a href="${o.src}"><img src="${o.thumb}" height="120" title="${o.image.replace(/"/g, '')} · ${o.lic}"></a>`).join(' '));
    md.push(r.options.map(o => `- ${o.image} · ${o.lic}${o.by ? ' · ' + o.by : ''} · ${o.size}`).join('\n'), '');
  }
  const text = md.join('\n');
  console.log(text.split('\n').slice(0, 3).join('\n'));
  rows.forEach(r => console.log(`候选 ${r.id} ${r.cn} ${r.o}（${r.via}，${r.from || '维基数据照片'}）\n` + r.options.map(o => `    ${o.src} · ${o.lic} · ${o.size}`).join('\n'))); // 日志里也列一遍，看不了附件时用
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { nameTokens, candidateFile, fileNamesPerson, birthYear, GROUP };
