#!/usr/bin/env node
/* 导演头像（2026-12-12）：给导演页取头像照片，存成站内文件 people/<编号>.jpg，署名写进 data/people-photos.json。
   优先用「按影片对上」的照片：影片的 IMDb 编号 → 维基数据里这部片的导演 → 这位导演条目的照片（P18），
   对人的办法与 tools/audit-director-photos.js 第 1 步相同。人工确认的 Commons 文件和 --extended 严格片名年份交叉核对也是允许的；纯姓名匹配不发布。
   照片来自维基共享资源，都是公开授权；页面上照片下方注明作者和授权（公有领域也注明来源）。

   需要联网和 ImageMagick（convert），在 GitHub Actions 里跑（.github/workflows/director-photos-fetch.yml）。
   已经有的头像不重下照片，但署名和授权每次按维基共享资源现在写的重新整理（授权变成不公开的就去掉头像）；--refresh 全部重取。
   data/people-photos.json 的 hide 里列的编号永远不放头像（认错人、照片不合适时手动加）。

   新取的照片还要用 tools/crop-director-photos.py 按脸的位置裁成正方形（两个工作流里紧接着运行），check-people 会核对。

   用法：node tools/fetch-director-photos.js [--refresh] [--limit N] [--extended] [--reviewed-only]
   --extended 按姓名候选与片名/年份/导演署名交叉核对（耗时数分钟）；--reviewed-only 只下载人工确认且尚无的头像。
*/
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const A = require('./audit-director-photos.js');

const ROOT = path.resolve(__dirname, '..');
const FILE = 'data/people-photos.json', DIR = 'people';
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const WIDTH = 1280; // 先取较大的图，裁脸时才有余地；tools/crop-director-photos.py 按脸裁成正方形后再缩到 320（导演页头像最大显示约 112px，按 3 倍屏留够）

function arg(name) { return process.argv.includes(name); }
function argv(name, d) { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : d; }

// 作者：维基共享资源给的是一段 HTML，常带来源说明（Flickr 的「某某 from 城市」、「User:某某」、截图来源等）。
// 这里只留作者名字：去掉标签和多余空白，按常见写法裁掉说明；认不出作者时留空（页面上只写授权和维基共享资源，点开有完整信息）
function cleanArtist(html) {
  let s = String(html || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  s = s.replace(/\s+/g, ' ').trim();
  const credit = s.match(/photo credit:\s*([^,\]\[;]+)/i);
  if (credit) s = credit[1];
  s = s.replace(/^no machine-readable author provided\.\s*/i, '').replace(/~commonswiki\b.*$/i, '');
  s = s.replace(/^[^:]*\.(jpe?g|png|tiff?):\s*/i, '');               // 「原图.jpg: 作者 derivative work: …」
  s = s.replace(/\s*derivative work:.*$/i, '').replace(/:\s*автор.*$/i, '');
  s = s.replace(/^(foto|photo|photograph|photographer)\s*:\s*/i, '').replace(/\s*\/\s*ausschnitt:.*$/i, '');
  s = s.replace(/\s*\[[^\]]*\]?.*$/, '');                          // 方括号里的说明
  s = s.replace(/^user:/i, '').replace(/\s*\(uploader:[^)]*\)/i, '').replace(/\.?\s+from\s+.*$/i, ''); // Flickr：「名字 from 城市, 国家」 // Flickr：「名字 from 城市, 国家」
  s = s.replace(/,\s+(an?|the)\s.*$/i, '').replace(/;.*$/, '').replace(/([a-z]{2})\.\s+[A-Z].*$/, "$1").replace(/…$/, '').trim();
  if (/unknown|anonymous|^first published|work-for-hire/i.test(s)) s = '';
  return s.length > 40 ? s.slice(0, 38).trim() + '…' : s;
}

async function commonsMeta(files) {
  const out = new Map();
  for (let i = 0; i < files.length; i += 30) {
    const chunk = files.slice(i, i + 30);
    const j = await A.get(`${COMMONS_API}?action=query&format=json&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=${WIDTH}&iiextmetadatafilter=LicenseShortName|LicenseUrl|Artist|Credit|UsageTerms|NonFree&titles=${encodeURIComponent(chunk.map(f => 'File:' + f).join('|'))}`);
    const norm = new Map(((j.query && j.query.normalized) || []).map(n => [n.to, n.from]));
    for (const pg of Object.values((j.query && j.query.pages) || {})) {
      const ii = pg.imageinfo && pg.imageinfo[0]; if (!ii) continue;
      const m = ii.extmetadata || {}, v = k => (m[k] && m[k].value) || '';
      const name = (norm.get(pg.title) || pg.title).replace(/^File:/, '');
      out.set(name, { thumb: ii.thumburl || ii.url, page: ii.descriptionurl, mime: ii.mime, w: ii.width, h: ii.height, lic: v('LicenseShortName'), licUrl: v('LicenseUrl'), by: cleanArtist(v('Artist')), nonFree: !!v('NonFree') });
    }
    await A.sleep(500);
  }
  return out;
}

// 只收公开授权：公有领域、CC0、CC BY、CC BY-SA（维基共享资源本身只收这些，再确认一遍）
function freeLicense(lic) {
  const value=String(lic||'').trim();
  return !/(?:\bNC\b|\bND\b|noncommercial|no derivatives)/i.test(value) && /public domain|^pd\b|^pdm|cc0|^cc[ -]by(?:[ -]sa)?[ -]+\d/i.test(value);
}

async function download(url, to) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': A.UA } });
      if (r.status === 429 || r.status >= 500) throw new Error('HTTP ' + r.status);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      fs.writeFileSync(to, Buffer.from(await r.arrayBuffer()));
      return;
    } catch (e) { if (i === 3) throw e; await A.sleep(2000 * (i + 1)); }
  }
}

function readStore() {
  const p = path.join(ROOT, FILE);
  const d = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {};
  return { hide: d.hide || [], photos: d.photos || [] };
}

function writeStore(store) {
  const note = '导演头像署名（tools/fetch-director-photos.js 生成，照片在 people/<编号>.jpg）。按影片 IMDb、严格片名年份与导演身份交叉核对，或经人工核对的维基共享资源照片；hide 里的编号不放头像（手动维护）。';
  const photos = store.photos.slice().sort((a, b) => a.id < b.id ? -1 : 1);
  const text = '{"note": ' + JSON.stringify(note) + ',\n"hide": ' + JSON.stringify(store.hide) + ',\n"photos": [\n' + photos.map(p => JSON.stringify(p)).join(',\n') + '\n]}\n';
  fs.writeFileSync(path.join(ROOT, FILE), text);
}

async function main() {
  const refresh = arg('--refresh');
  const store = readStore(), hide = new Set(store.hide);
  const have = new Map(store.photos.map(p => [p.id, p]));
  const reviewedOnly = arg('--reviewed-only');
  const { people, targets, byPerson, result } = reviewedOnly
    ? {people:JSON.parse(fs.readFileSync(path.join(ROOT,'data/people.json'),'utf8')).people,targets:[],byPerson:new Map(),result:new Map()}
    : await A.matchByFilms(+argv('--limit', 0));
  const ids = new Set(people.map(p => p.id));

  const byId = new Map(people.map(p => [p.id, p]));
  // 手工加的非维基共享资源照片（带 site，如影展手册）：这个脚本不替换、不删除，只有人物不在人物表或加进 hide 时才去掉
  const manual = new Set([...have.values()].filter(p => p.site).map(p => p.id));
  const skipped = [], drop = new Set();
  // 复核：名字写法对不上、只因两边都只有一位导演才对上的，名字要大致像，且这个人不能是人物表里的另一位导演
  let keep = [...result.entries()].filter(([id, r]) => r.via === 'film' && r.image && !hide.has(id) && byId.has(id));
  keep = keep.filter(([id, r]) => {
    if (!r.sole) return true;
    const other = people.find(o => o.id !== id && (A.sameName(o, r.en) || A.sameName(o, r.zh)));
    if (!other && A.looseName(byId.get(id), r)) return true;
    skipped.push(id + '：影片上的导演写作「' + (r.zh || r.en) + '」，' + (other ? '是另一位导演 ' + other.id : '名字对不上') + '，不放头像'); if (!manual.has(id)) drop.add(id); return false;
  });
  // Manually reviewed Commons files are eligible even when the Wikidata work is not linked.
  // Identity has been checked against the description; authorization is always checked live below.
  const reviewedPath = path.join(ROOT, 'data/people-photo-reviewed.json');
  const reviewed = fs.existsSync(reviewedPath) ? JSON.parse(fs.readFileSync(reviewedPath, 'utf8')).photos || [] : [];
  const chosen = new Map(keep);
  for (const r of reviewed) {
    if (!ids.has(r.id) || hide.has(r.id) || have.has(r.id) || !r.image || !r.src || !r.checked) continue;
    chosen.set(r.id, {via:'reviewed', image:r.image, sole:false});
    drop.delete(r.id);
  }
  // Confirm exact-name candidates through a directing credit with matching film title and year
  // (or IMDb number); name-only candidates are never downloaded.
  const already = new Set([...have.keys(), ...chosen.keys()]);
  const supplemental = arg('--extended') ? await A.matchByTitles(targets, byPerson, already, hide) : new Map();
  for (const [id, r] of supplemental) {
    chosen.set(id,r); drop.delete(id);
  }
  keep = [...chosen].filter(([id,r]) => {
    const collision = r.qid && [...have.values()].find(x=>x.qid===r.qid && x.id!==id);
    if (!collision) return true;
    skipped.push(id+'：已有另一位导演 '+collision.id+' 使用该人物编号，不放头像');
    return false;
  });
  // 同一个维基数据条目只给一个人：优先名字对上的；还分不出就都不放
  const byQid = new Map();
  const matchKey = r => r.qid || 'image:' + r.image;
  keep.forEach(([id, r]) => byQid.set(matchKey(r), (byQid.get(matchKey(r)) || []).concat([[id, r]])));
  keep = keep.filter(([id, r]) => {
    const same = byQid.get(matchKey(r)); if (same.length === 1) return true;
    const named = same.filter(([, x]) => !x.sole);
    if (named.length === 1 && named[0][0] === id) return true;
    if (have.has(id)) return true; // never discard an existing reviewed photo because of a new candidate
    skipped.push(id + '：和 ' + same.filter(([o]) => o !== id).map(([o]) => o).join('、') + ' 对上了同一个人，不放头像'); return false;
  });
  keep = keep.filter(([id]) => !manual.has(id));
  const want = keep.filter(([id]) => refresh || !have.has(id) || !fs.existsSync(path.join(ROOT, have.get(id).f)));
  console.log(`经核对且有照片 ${keep.length} 位，这次要取 ${want.length} 位`);
  // 署名每次都按维基共享资源现在写的重新整理（只查信息，不重下照片）
  const meta = await commonsMeta([...new Set(keep.map(([, r]) => r.image))]);

  fs.mkdirSync(path.join(ROOT, DIR), { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dirphoto-'));
  for (const [id, r] of want) {
    const m = meta.get(r.image);
    if (!m) { skipped.push(id + '：维基共享资源没有返回照片信息'); continue; }
    if (m.nonFree || !freeLicense(m.lic)) { skipped.push(id + '：授权不明（' + (m.lic || '空') + '）'); continue; }
    if (!/^image\/(jpeg|png|webp|tiff)$/.test(m.mime || '')) { skipped.push(id + '：不是照片（' + m.mime + '）'); continue; }
    if (Math.min(m.w, m.h) < 160) { skipped.push(id + '：照片太小'); continue; }
    try {
      const src = path.join(tmp, id + '.src'), rel = DIR + '/' + id + '.jpg';
      await download(m.thumb, src);
      // 统一成 JPEG，宽度最多 1280，去掉相机信息；裁切那一步再缩到 320、存成渐进式
      execFileSync('convert', [src + '[0]', '-auto-orient', '-resize', WIDTH + 'x' + Math.round(WIDTH * 1.6) + '>', '-strip', '-background', 'white', '-flatten', '-quality', '82', '-interlace', 'JPEG', path.join(ROOT, rel)]);
      const dim = execFileSync('identify', ['-format', '%w %h', path.join(ROOT, rel)]).toString().trim().split(' ').map(Number);
      have.set(id, { id, f: rel, w: dim[0], h: dim[1], by: m.by, lic: m.lic, licUrl: m.licUrl, src: m.page, ...(r.qid ? {qid:r.qid} : {}), ...(r.via !== 'film' ? {via:r.via} : {}) });
    } catch (e) { skipped.push(id + '：下载或转换失败 ' + (e.message || e)); }
    await A.sleep(250);
  }

  const wanted = new Set(want.map(([id]) => id));
  for (const [id, r] of keep) {
    const p = have.get(id), m = meta.get(r.image);
    if (!p || wanted.has(id) || !m || p.src !== m.page) continue; // do not attach a new file's attribution to an old image
    if (m.nonFree || !freeLicense(m.lic)) { skipped.push(id + '：授权变了（' + (m.lic || '空') + '），去掉头像'); have.delete(id); const f = path.join(ROOT, p.f); if (fs.existsSync(f)) fs.unlinkSync(f); continue; }
    Object.assign(p, { by: m.by, lic: m.lic, licUrl: m.licUrl, src: m.page });
  }

  // 已经不在人物表、或后来加进 hide 的，连同照片文件一起去掉
  for (const [id, p] of have) {
    if (!ids.has(id) || hide.has(id) || drop.has(id)) { have.delete(id); const f = path.join(ROOT, p.f); if (fs.existsSync(f)) fs.unlinkSync(f); }
  }
  store.photos = [...have.values()];
  writeStore(store);
  console.log(`头像 ${store.photos.length} 张；这次跳过 ${skipped.length} 位`);
  skipped.forEach(s => console.log('  跳过 ' + s));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# 导演头像\n\n- 头像 ${store.photos.length} 张\n- 这次跳过 ${skipped.length} 位\n${skipped.map(s => '  - ' + s).join('\n')}\n`);
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { cleanArtist, freeLicense, commonsMeta };
