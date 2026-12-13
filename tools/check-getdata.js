// 小程序数据接口检查（cloudfunctions/getData 的 v2 首屏）：
// 云函数单次返回上限约 1MB，超过后小程序拿不到最新排片。这里用当前网站数据模拟一次，提前拦住超限：
// - v2 首屏（中文）、每个往期专题包、每段长文都必须小于 900KB（留 10% 余量）；英文首屏超过 900KB 警告、超过 960KB 报错
// - v2 首屏不带长文；中文首屏不带英文层；首屏 + 全部往期专题 = 全部影片与场次
// 随 check-companion 运行。
const assert = require('assert'), Module = require('module'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const read = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const cat = read('data/catalog.json'), en = read('data/i18n/en.json');
const films = [], shows = [], seen = new Set();
const opt = p => { try { return read(p); } catch (e) { return null; } };
const CONFIG = opt('data/config.json') || {}, CHANGES = (opt('data/changes.json') || {}).moves || {}, gdj = opt('data/guide.json'), GUIDE = gdj && Array.isArray(gdj.chapters) ? { news: gdj.news || [], chapters: gdj.chapters } : null;
// 英文首屏（旧版小程序走的 v2）已贴近 900KB：超过 900KB 只警告，超过 EN_HARD 才拦（云函数返回上限约 1MB）。新版小程序走 v3 分页接口，不受此限；旧版用户基本升级后可删掉 v2。
const EN_HARD = 960 * 1024;
cat.programmes.forEach(p => {
  if (!p.file) return;
  const pk = read(p.file);
  (pk.films || []).forEach(f => { if (!seen.has(f.id)) { seen.add(f.id); films.push(Object.assign({}, f, { prog: f.prog || p.id })); } });
  (pk.shows || []).forEach(r => { const [d, t, id, v = 'premiere', h = 'luxe'] = Array.isArray(r) ? r : [r.d, r.t, r.id, r.v, r.h]; shows.push({ d, t, id, v, h, p: p.id }); });
});
const LIMIT = 900 * 1024, HEAVY = ['syn', 'bio', 'st', 'honors', 'parts', 'contentNote', 'contentReview', 'editorial', 'highlights', 'links', 'warnings', 'worldPremiere', 'aspectRatio', 'writers', 'printSource', 'printSourceEn', 'subtitles', 'dirLife', 'metadataChecked', 'ratingChecked', 'posterDb'];
const size = x => Buffer.byteLength(JSON.stringify(x));
let json;
const db = { collection: () => ({ doc: id => ({ get: async () => ({ data: id === 'site' ? { at: Date.now(), n: 1 } : { json } }) }) }) };
const orig = Module._load;
Module._load = function (r, ...a) { return r === 'wx-server-sdk' ? { DYNAMIC_CURRENT_ENV: 1, init() { }, database: () => db } : orig.call(this, r, ...a); };
const gd = require('../cloudfunctions/getData/index.js');
Module._load = orig;
const quiet = console.log;
// 两种情形：今天的专题状态；以及假设所有有结束日期的专题都已结束（往期包最多的情形）
const scenarios = [['today', p => p], ['all-ended', p => (p.end && !p.ongoing ? Object.assign({}, p, { end: '2000-01-01' }) : p)]];
(async () => {
  const report = [];
  for (const [name, tweak] of scenarios) {
    const programmes = cat.programmes.map(p => { const o = tweak(Object.assign({}, p)); delete o.file; return o; });
    json = JSON.stringify({ films, shows, venues: cat.venues, programmes, aliases: cat.aliases || {}, en, config: CONFIG, changes: CHANGES, guide: GUIDE }); // 与线上 getData 缓存一致：也带 config / changes / guide（2026-12-06 前漏算约 25KB）
    console.log = () => { }; // getData 的读取日志
    const zh = await gd.main({ v: 2, lang: 'zh' }, {}), enr = await gd.main({ v: 2, lang: 'en' }, {});
    const packs = []; for (const id of zh.past) packs.push(await gd.main({ v: 2, prog: id, lang: 'en' }, {}));
    const parts = []; for (let i = 0; i < zh.detailParts; i++) parts.push(await gd.main({ v: 2, part: i, lang: 'en' }, {}));
    console.log = quiet;
    assert.ok(zh.v2 && zh.lean, name + ': v2 flag');
    assert.ok(!zh.en && zh.enOmitted, name + ': 中文首屏不应带英文层');
    assert.ok(enr.en && enr.en.ui, name + ': 英文首屏应带英文层');
    zh.films.concat(...packs.map(p => p.films)).forEach(f => HEAVY.forEach(k => assert.ok(f[k] === undefined, name + ': 首屏 / 往期包不应带长文 ' + k + ' (' + f.id + ')')));
    // 片目搜索影展名：首屏 / 往期包里每部影片的 fx 与网站 shared/library.js 的 festList 一致
    { global.window = global.window || {}; const L = require('../shared/library.js'), byId = new Map(films.map(f => [f.id, f]));
      zh.films.concat(...packs.map(p => p.films)).forEach(f => { const want = L.festList(byId.get(f.id).honors); assert.deepStrictEqual(f.fx || [], want, name + ': fx 与 festList 不一致 (' + f.id + ')'); }); }
    // 英文首屏不带 cast / fx（随长文分段补齐 cast，见 getData 的 EN_DEFER）；长文分段里每部有演员表的影片都带回 cast
    enr.films.forEach(f => assert.ok(f.cast === undefined && f.fx === undefined, name + ': 英文首屏不应带 cast / fx (' + f.id + ')'));
    { const got = {}; parts.forEach(p => Object.assign(got, p.d)); films.forEach(f => { if (f.cast) assert.deepStrictEqual(got[f.id] && got[f.id].cast, f.cast, name + ': 长文分段应带回 cast (' + f.id + ')'); }); }
    // 使用手册：v2 首屏的 news 精简后，小程序看到的最近更新与「新」标记和完整手册一致（getData 的 mpGuide）
    { const G = require('../shared/guide.js'), now = Date.now(); [zh, enr].forEach(r => { assert.deepStrictEqual(G.newsFor(r.guide, 'mp', { now }), G.newsFor(GUIDE, 'mp', { now }), name + ': 手册最近更新应与完整手册一致'); assert.strictEqual(G.latest(r.guide, 'mp'), G.latest(GUIDE, 'mp'), name + ': 手册最新日期应一致'); assert.deepStrictEqual(r.guide.chapters, GUIDE.chapters, name + ': 手册章节应完整'); }); }
    const ids = new Set(zh.films.map(f => f.id)); packs.forEach(p => p.films.forEach(f => ids.add(f.id)));
    assert.strictEqual(ids.size, films.length, name + ': 首屏 + 往期专题应覆盖全部影片');
    assert.strictEqual(zh.shows.length + packs.reduce((n, p) => n + p.shows.length, 0), shows.length, name + ': 场次应不重不漏');
    const big = [['首屏(中文)', zh], ['首屏(英文)', enr]].concat(packs.map(p => ['往期 ' + p.prog, p]), parts.map((p, i) => ['长文 ' + i, p]));
    big.forEach(([label, x]) => { if (label === '首屏(英文)') { if (size(x) >= LIMIT) console.warn(`警告 ${name}: ${label} ${Math.round(size(x) / 1024)}KB 已超过 900KB 余量线（旧版小程序英文首屏），尽快发布走 v3 接口的新版小程序`); assert.ok(size(x) < EN_HARD, `${name}: ${label} ${Math.round(size(x) / 1024)}KB 超过 960KB，旧版小程序英文首屏可能取不到数据`); return; } assert.ok(size(x) < LIMIT, `${name}: ${label} ${Math.round(size(x) / 1024)}KB 超过 900KB——云函数返回上限约 1MB，需要继续拆分`); });
    if (name === 'today') { // 影片页按需取单部长文：{v:2, film:id}
      console.log = () => { };
      const sample = films.filter(f => f.syn || f.bio).filter((f, i) => i % 7 === 0).concat(films.filter(f => f.cn === '将军号'));
      for (const f of sample) {
        const zr = await gd.main({ v: 2, film: f.id, lang: 'zh' }, {}), er = await gd.main({ v: 2, film: f.id, lang: 'en' }, {});
        console.log = quiet;
        assert.ok(zr.ok && zr.film === f.id, 'film detail ok: ' + f.id);
        assert.strictEqual(zr.d.syn, f.syn, 'film detail syn: ' + f.id); if (f.cast) assert.deepStrictEqual(er.d.cast, f.cast, 'film detail cast: ' + f.id); assert.strictEqual(zr.d.bio, f.bio, 'film detail bio: ' + f.id);
        assert.ok(!zr.e, '中文单片不带英文: ' + f.id);
        if (en.films && en.films[f.id] && en.films[f.id].syn) assert.strictEqual(er.e.syn, en.films[f.id].syn, 'film detail en syn: ' + f.id);
        assert.ok(size(er) < LIMIT, 'film detail size: ' + f.id);
        console.log = () => { };
      }
      const miss = await gd.main({ v: 2, film: 'no-such-film', lang: 'zh' }, {});
      console.log = quiet;
      assert.ok(!miss.ok, 'unknown film → ok:false');
    }
    report.push(`${name}: 首屏 中文 ${Math.round(size(zh) / 1024)}KB / 英文 ${Math.round(size(enr) / 1024)}KB，往期包最大 ${Math.round(Math.max(0, ...packs.map(size)) / 1024)}KB，长文段最大 ${Math.round(Math.max(...parts.map(size)) / 1024)}KB`);
  }
  console.log('check-getdata ok · ' + report.join(' · '));
})().catch(e => { console.error(e.message || e); process.exit(1); });
