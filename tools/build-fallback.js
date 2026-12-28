// 生成小程序离线兜底数据 miniprogram/data/data.js（云函数和网站都读不到时才会用到）。
// 转换规则与 cloudfunctions/getData/index.js 的 fromSite() 保持一致：两处改一处时要同步改另一处。
// 发布小程序新版本前运行一次：node tools/build-fallback.js
const fs = require('fs'), path = require('path');
require('./prepare-premieres.js');
require('./prepare-aspect-ratios.js');
const { build, OUT, root } = require('./fallback-data.js');
const readJSON = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));

// 最小兜底（2026-11-22 起）：只含常设专题，规则见 tools/fallback-data.js。
// 检查脚本要用完整片库时 require('./full-data.js')，不要读 miniprogram/data/data.js。
const TODAY = process.env.FALLBACK_TODAY || undefined;
const { data, kept, dropped, allFilmIds } = build({ minimal: true, today: TODAY });
const { films, programmes } = data;
console.log('fallback date', data.fallbackDate, 'kept (ongoing only):', kept.join(', ') || '(none)', '· dropped', dropped.length, 'programmes');
fs.copyFileSync(path.join(root,'shared/screenings.js'),path.join(root,'miniprogram/utils/screenings.js'));
fs.copyFileSync(path.join(root,'shared/tz.js'),path.join(root,'miniprogram/utils/tz.js'));
fs.copyFileSync(path.join(root,'shared/tz.js'),path.join(root,'cloudfunctions/remind/tz.js'));
fs.copyFileSync(path.join(root,'shared/planner.js'),path.join(root,'miniprogram/utils/planner.js'));
fs.writeFileSync(OUT, '/* 本地内置数据（最小兜底，只含常设专题）：云函数和本机缓存都没有时使用。由 tools/build-fallback.js 从网站 data/ 生成。 */\nmodule.exports = ' + JSON.stringify(data) + ';\n');
console.log('films', films.length, 'shows', data.shows.length, 'venues', data.venues.length, 'programmes', programmes.length);

// 英文层：data/i18n/en.json → miniprogram/data/en.js（小程序离线兜底；联网时 getData 会带回网站最新的英文层）
const en = readJSON('data/i18n/en.json'); delete en._readme;
// 同理：离线英文层去掉影片长文字段（联网时 getData 带回完整英文层）
const EN_DROP = ['syn', 'st', 'contentNote', 'editorial', 'bio', 'highlights', 'honors', 'warnings', 'parts', 'contentReview'];
Object.values(en.films || {}).forEach(o => EN_DROP.forEach(k => { delete o[k]; }));
// 包体积（2026-11-21）：离线英文层只留兜底数据里有的影片和专题，影片只留列表 / 排片 / 票根要用的短字段；
// 演职员、场次备注等联网后由 getData 带回（小程序主包上限 2MB）
const EN_FILM_KEEP = ['title', 'o', 'dir', 'c', 'y', 'genre', 'language', 'version', 'release'];
const keptFilms = new Set(films.map(f => f.id)), keptProgs = new Set(programmes.map(p => p.id));
for (const id of Object.keys(en.films || {})) {
  if (!keptFilms.has(id)) { delete en.films[id]; continue; }
  for (const k of Object.keys(en.films[id])) if (!EN_FILM_KEEP.includes(k)) delete en.films[id][k];
}
for (const id of Object.keys(en.programmes || {})) if (!keptProgs.has(id)) delete en.programmes[id];
fs.writeFileSync(path.join(root, 'miniprogram/data/en.js'), '/* 英文层：由 tools/build-fallback.js 从 data/i18n/en.json 生成。 */\nmodule.exports = ' + JSON.stringify(en) + ';\n');
console.log('en.js films', Object.keys(en.films).length, 'ui', Object.keys(en.ui).length);

// 观影护照：结算长图与印章的画布代码，网站与小程序共用 shared/recap.js，这里复制一份给小程序
fs.writeFileSync(path.join(root, 'miniprogram/utils/recap.js'), '/* 由 tools/build-fallback.js 从 shared/recap.js 复制，请改 shared/recap.js 后重新运行。 */\n' + fs.readFileSync(path.join(root, 'shared/recap.js'), 'utf8'));
console.log('recap.js copied');
fs.copyFileSync(path.join(root,'shared/tickets.js'),path.join(root,'miniprogram/utils/tickets.js'));
fs.copyFileSync(path.join(root,'shared/ticket-sketch.js'),path.join(root,'miniprogram/utils/ticket-sketch.js'));
fs.writeFileSync(path.join(root,'miniprogram/packages/collect/utils/ticket-albums.js'),'/* 由 tools/build-fallback.js 从 shared/ticket-albums.js 复制，请改 shared/ticket-albums.js 后重新运行。 */\n'+fs.readFileSync(path.join(root,'shared/ticket-albums.js'),'utf8'));
fs.writeFileSync(path.join(root,'miniprogram/packages/collect/utils/ticket-ocr.js'),'/* 由 tools/build-fallback.js 从 shared/ticket-ocr.js 复制，请改 shared/ticket-ocr.js 后重新运行。 */\n'+fs.readFileSync(path.join(root,'shared/ticket-ocr.js'),'utf8'));
fs.writeFileSync(path.join(root,'miniprogram/packages/collect/utils/autograph-trace.js'),'/* 由 tools/build-fallback.js 从 shared/autograph-trace.js 复制，请改 shared/autograph-trace.js 后重新运行。 */\n'+fs.readFileSync(path.join(root,'shared/autograph-trace.js'),'utf8'));
// 影片 / 专题分享海报：shared/share-poster.js 复制给小程序
fs.writeFileSync(path.join(root, 'miniprogram/utils/share-poster.js'), '/* 由 tools/build-fallback.js 从 shared/share-poster.js 复制，请改 shared/share-poster.js 后重新运行。 */\n' + fs.readFileSync(path.join(root, 'shared/share-poster.js'), 'utf8'));
console.log('share-poster.js copied');
// 趣味图谱长图：shared/taste-report.js 复制给小程序
fs.writeFileSync(path.join(root, 'miniprogram/packages/collect/utils/taste-report.js'), '/* 由 tools/build-fallback.js 从 shared/taste-report.js 复制，请改 shared/taste-report.js 后重新运行。 */\n' + fs.readFileSync(path.join(root, 'shared/taste-report.js'), 'utf8'));
console.log('taste-report.js copied');
// AI 观影画像 / 评语：shared/taste-portrait.js 复制给小程序分包
fs.writeFileSync(path.join(root, 'miniprogram/packages/collect/utils/taste-portrait.js'), '/* 由 tools/build-fallback.js 从 shared/taste-portrait.js 复制，请改 shared/taste-portrait.js 后重新运行。 */\n' + fs.readFileSync(path.join(root, 'shared/taste-portrait.js'), 'utf8'));
console.log('taste-portrait.js copied');
// 影展日历的重要日期：data/festival-dates.json 复制给小程序 packages/festival 作兜底（联网后用 getData v3 带回的那份，改日期不用重新上传小程序）
{ const fd = JSON.parse(fs.readFileSync(path.join(root, 'data/festival-dates.json'), 'utf8')); delete fd.note;
  fs.writeFileSync(path.join(root, 'miniprogram/packages/festival/dates.js'), '/* 由 tools/build-fallback.js 从 data/festival-dates.json 生成，请改那个文件后重新运行。 */\nmodule.exports = ' + JSON.stringify(fd) + ';\n'); }
// 使用指南：shared/guide.js 复制给小程序分包，末尾附 data/guide.json 与手册专用英文兜底（联网后用 getData 返回的 guide / en，改手册不用重新上传小程序）
{ const gd = JSON.parse(fs.readFileSync(path.join(root, 'data/guide.json'), 'utf8')); delete gd.note;
  const gEn = {}, addEn = s => { if (typeof s !== 'string' || !s) return; const v = (en.exact && en.exact[s]) || (en.ui && en.ui[s]); if (v) gEn[s] = v; };
  (gd.news || []).forEach(n => { addEn(n && n.t); addEn(n && n.s); });
  (gd.chapters || []).forEach(c => { addEn(c && c.t); (c && c.items || []).forEach(it => { addEn(it && it[0]); addEn(it && it[1]); }); });
  fs.writeFileSync(path.join(root, 'miniprogram/packages/collect/utils/guide.js'), '/* 由 tools/build-fallback.js 从 shared/guide.js 复制并附上 data/guide.json，请改那两个文件后重新运行。 */\n' + fs.readFileSync(path.join(root, 'shared/guide.js'), 'utf8') + '\nmodule.exports.DATA = ' + JSON.stringify(gd) + ';\nmodule.exports.EN = ' + JSON.stringify(gEn) + ';\n'); }
// 典藏票根验真二维码（2026-11-22）：vendor/qrcode.js 改成小程序模块放进分包，导出 matrix(text) → 二维布尔数组
{
  const src = fs.readFileSync(path.join(root, 'vendor/qrcode.js'), 'utf8');
  const tail = 'window.QRCodeLib={QRCode:R("index"),ECL:R("QRErrorCorrectLevel")};})();';
  if (!src.includes(tail)) throw new Error('vendor/qrcode.js 结尾变了，请同步修改 build-fallback.js 的二维码复制');
  const body = src.replace(tail, 'var QRCode=R("index"),ECL=R("QRErrorCorrectLevel");\n' +
    'module.exports={matrix:function(text){var q=new QRCode(-1,ECL.L);q.addData(text);q.make();var n=q.getModuleCount(),m=[];for(var r=0;r<n;r++){var row=[];for(var c=0;c<n;c++)row.push(q.isDark(r,c));m.push(row);}return m;}};})();');
  fs.writeFileSync(path.join(root, 'miniprogram/packages/collect/utils/qrcode.js'), '/* 由 tools/build-fallback.js 从 vendor/qrcode.js 生成，请勿直接修改。 */\n' + body);
  console.log('qrcode.js generated');
}

// 个人档案同步：合并规则 shared/psync.js 同时复制给小程序和 psync 云函数
const psync = fs.readFileSync(path.join(root, 'shared/psync.js'), 'utf8');
const head = '/* 由 tools/build-fallback.js 从 shared/psync.js 复制，请改 shared/psync.js 后重新运行。 */\n';
fs.writeFileSync(path.join(root, 'miniprogram/utils/psync.js'), head + psync);
fs.writeFileSync(path.join(root, 'cloudfunctions/psync/psync.js'), head + psync);
console.log('psync.js copied');

// 排片档案馆：shared/plan-archive.js 复制给小程序（依赖同目录的 psync.js）
fs.writeFileSync(path.join(root,'miniprogram/utils/plan-archive.js'),'/* 由 tools/build-fallback.js 从 shared/plan-archive.js 复制，请改 shared/plan-archive.js 后重新运行。 */\n'+fs.readFileSync(path.join(root,'shared/plan-archive.js'),'utf8'));

// 排片档案战报长图：shared/archive-poster.js 复制到分包（只有档案详情页用）
fs.writeFileSync(path.join(root,'miniprogram/packages/collect/utils/archive-poster.js'),'/* 由 tools/build-fallback.js 从 shared/archive-poster.js 复制，请改 shared/archive-poster.js 后重新运行。 */\n'+fs.readFileSync(path.join(root,'shared/archive-poster.js'),'utf8'));

// Film-library membership and search rules shared with the website.
fs.writeFileSync(path.join(root, 'miniprogram/utils/library.js'), fs.readFileSync(path.join(root, 'shared/library.js'), 'utf8'));
fs.copyFileSync(path.join(root,'shared/recommend.js'),path.join(root,'miniprogram/utils/recommend.js'));
fs.copyFileSync(path.join(root,'shared/moods.js'),path.join(root,'miniprogram/utils/moods.js')); // 口味标签与「你可能还会喜欢」
fs.copyFileSync(path.join(root,'shared/notes-crypto.js'),path.join(root,'miniprogram/utils/notes-crypto.js'));
fs.copyFileSync(path.join(root,'shared/ecosystem.js'),path.join(root,'miniprogram/utils/ecosystem.js'));

fs.copyFileSync(path.join(root,'shared/profile-backup.js'),path.join(root,'miniprogram/utils/profile-backup.js'));
fs.copyFileSync(path.join(root,'shared/growth.js'),path.join(root,'miniprogram/utils/growth.js'));
// 护照翻页卷曲：shared/curl.js 转成小程序 WXS（在渲染层跟手计算，pages/my/curl-ctl.wxs 引用）
{const s=fs.readFileSync(path.join(root,'shared/curl.js'),'utf8');fs.writeFileSync(path.join(root,'miniprogram/utils/curl.wxs'),'/* 由 tools/build-fallback.js 从 shared/curl.js 生成，请改 shared/curl.js 后重新运行。 */\n'+s.slice(0,s.indexOf('if (typeof module'))+'module.exports = SparrowCurl;\n');}
// 对排片：shared/overlap.js 复制给小程序（pages/share）
fs.writeFileSync(path.join(root,'miniprogram/utils/overlap.js'),'/* 由 tools/build-fallback.js 从 shared/overlap.js 复制，请改 shared/overlap.js 后重新运行。 */\n'+fs.readFileSync(path.join(root,'shared/overlap.js'),'utf8'));
// 口味对比与刚散场提示：shared/taste-compare.js 复制给小程序
fs.writeFileSync(path.join(root,'miniprogram/utils/taste-compare.js'),'/* 由 tools/build-fallback.js 从 shared/taste-compare.js 复制，请改 shared/taste-compare.js 后重新运行。 */\n'+fs.readFileSync(path.join(root,'shared/taste-compare.js'),'utf8'));
// 影院排片面板：shared/venue-board.js 复制给小程序（pages/venues）
fs.copyFileSync(path.join(root,'shared/venue-board.js'),path.join(root,'miniprogram/utils/venue-board.js'));

fs.copyFileSync(path.join(root,'shared/premiere.js'),path.join(root,'miniprogram/utils/premiere.js'));
fs.copyFileSync(path.join(root,'shared/aspect-ratio.js'),path.join(root,'miniprogram/utils/aspect-ratio.js'));

for(const n of ['taste.js','taste-client.js'])fs.copyFileSync(path.join(root,'shared',n),path.join(root,'miniprogram/utils',n));
for(const dir of ['plan','psync'])fs.copyFileSync(path.join(root,'shared/taste.js'),path.join(root,'cloudfunctions',dir,'taste.js'));

fs.writeFileSync(path.join(root,'cloudfunctions/plan/psync.js'),head+psync);

const tasteIds=[...new Set(allFilmIds)].sort(); // 趣味评分登记全部影片，不受兜底精简影响
fs.writeFileSync(path.join(root,'backend/taste-films.sql'),"-- Allow only real catalogue films. Re-run after adding films.\ninsert into sparrow_taste.films(id) values\n"+tasteIds.map(id=>"('"+id.replace(/'/g,"''")+"')").join(',\n')+"\non conflict do nothing;\n");

// 2026 年度十佳票选（网站与小程序分包共用）：复制到 packages/share/utils（不占主包），并生成 2026 院线首映（main）与重映单列（rerelease）白名单 SQL
{
  const shareUtils = path.join(root, 'miniprogram/packages/share/utils');
  fs.mkdirSync(shareUtils, { recursive: true });
  fs.writeFileSync(path.join(shareUtils, 'annual-vote.js'), '/* 由 tools/build-fallback.js 从 shared/annual-vote.js 复制，请改 shared/annual-vote.js 后重新运行。 */\n' + fs.readFileSync(path.join(root, 'shared/annual-vote.js'), 'utf8'));
  fs.writeFileSync(path.join(shareUtils, 'annual-poster.js'), '/* 由 tools/build-fallback.js 从 shared/annual-poster.js 复制，请改 shared/annual-poster.js 后重新运行。 */\n' + fs.readFileSync(path.join(root, 'shared/annual-poster.js'), 'utf8'));
  const AV = require(path.join(root, 'shared/annual-vote.js'));
  const full = build({ minimal: false, today: TODAY }).data;
  const pools = AV.cinemaPools(full.films, full.programmes, 2026);
  const mainIds = [...pools.mainIds].sort();
  const reIds = [...pools.rereleaseIds].sort();
  const rows = mainIds.map(id => "(2026,'" + id.replace(/'/g, "''") + "','main')")
    .concat(reIds.map(id => "(2026,'" + id.replace(/'/g, "''") + "','rerelease')"));
  fs.writeFileSync(path.join(root, 'backend/annual-films-2026.sql'),
    '-- Eligible 2026 mainland China first-run theatrical films (pool=main, regardless of production year)\n' +
    '-- and 2026 theatrical re-releases (pool=rerelease, tallied separately). Festival films stay poster-only.\n' +
    '-- Re-run safely after updating cinema-2026.json.\n' +
    'begin;\n' +
    'delete from sparrow_annual.films where year = 2026;\n' +
    'insert into sparrow_annual.films(year, id, pool) values\n' +
    rows.join(',\n') +
    '\non conflict (year, id) do update set pool = excluded.pool;\n' +
    'commit;\n'
  );
  console.log('annual-vote/poster copied · 2026 main first-run:', mainIds.length, '· rereleases:', reIds.length);
}

// 定位：城市中心坐标 data/cities.json 复制给小程序（utils/cities.js），由 utils/locate.js 使用
fs.writeFileSync(path.join(root, 'miniprogram/utils/cities.js'), '/* 由 tools/build-fallback.js 从 data/cities.json 生成，请勿直接修改。 */\nmodule.exports = ' + JSON.stringify((JSON.parse(fs.readFileSync(path.join(root, 'data/cities.json'), 'utf8')).cities) || {}) + ';\n');

// 影展总结画布引擎（2026-12-13）：网站与小程序共用 shared/festival-print.js，复制到影展分包（以前两份各 1100 多行手工同步，已经走偏过）
fs.writeFileSync(path.join(root,'miniprogram/packages/festival/print.js'),'/* 由 tools/build-fallback.js 从 shared/festival-print.js 复制，请改 shared/festival-print.js 后重新运行。 */\n'+fs.readFileSync(path.join(root,'shared/festival-print.js'),'utf8'));

// Lottie 小动画（2026-12-11）：换色工具复制给小程序；data/lottie/*.json 打进 collect 分包当内置版本（云端配置没带动画时用）
fs.writeFileSync(path.join(root,'miniprogram/utils/lottie-fx.js'),'/* 由 tools/build-fallback.js 从 shared/lottie-fx.js 复制，请改 shared/lottie-fx.js 后重新运行。 */\n'+fs.readFileSync(path.join(root,'shared/lottie-fx.js'),'utf8'));
{const fx={};for(const n of require(path.join(root,'shared/lottie-fx.js')).NAMES)fx[n]=JSON.parse(fs.readFileSync(path.join(root,'data/lottie',n+'.json'),'utf8'));
fs.writeFileSync(path.join(root,'miniprogram/packages/collect/utils/fx-data.js'),'/* 由 tools/build-fallback.js 从 data/lottie/*.json 生成，请改那些文件（或 tools/make-lottie.js）后重新运行。 */\nmodule.exports = '+JSON.stringify(fx)+';\n');}

// 包体积（2026-12-13 / 2026-12-27）：离线英文层的界面词典 ui 只留小程序用得到的词条；
// 使用指南数据（packages/collect/utils/guide.js）自带 EN 兜底放在 collect 分包里，不计入主包 data/en.js。
// 联网时 getData 会带回完整词典并替换这份，这里只在「第一次打开、没网、英文模式」时用。
{
  const mp = path.join(root, 'miniprogram'), texts = [], skip = new Set([path.join(mp, 'data/en.js'), path.join(mp, 'packages/collect/utils/guide.js')]);
  const walk = d => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n), st = fs.statSync(p);
    if (st.isDirectory()) walk(p); else if (/\.(js|wxml|wxs|json)$/.test(n) && !skip.has(p)) texts.push(fs.readFileSync(p, 'utf8')); } };
  walk(mp); texts.push(fs.readFileSync(path.join(root, 'data/config.json'), 'utf8'));
  const src = texts.join('\n'), all = Object.keys(en.ui || {}).length;
  for (const k of Object.keys(en.ui || {})) if (!src.includes(k)) delete en.ui[k];
  fs.writeFileSync(path.join(root, 'miniprogram/data/en.js'), '/* 英文层：由 tools/build-fallback.js 从 data/i18n/en.json 生成。 */\nmodule.exports = ' + JSON.stringify(en) + ';\n');
  console.log('en.js ui', Object.keys(en.ui).length, '/', all, Math.round(fs.statSync(path.join(root, 'miniprogram/data/en.js')).size / 1024) + 'KB');
}
