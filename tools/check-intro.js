// 影展影片介绍完整性检查（2026-12-08）
// 背景：新影展导入时常常只写了剧情简介，导演介绍（bio）和创作背景（st）要等之后补资料的 PR 才补上，
// 中间这段时间影片页是空的。这里在发布检查里拦下：
//   - 即将开始的专题：缺字段＝报错（不让带空白介绍的新影展上线）
//   - 进行中的专题：只提示，不报错（已经在放映，不因为一部片阻断排片更新）
//   - 已结束、常设专题与院线专题：不检查
// 合辑 / 联映（parts、screeningParts）只要求剧情简介，导演与背景在各单片页里。
// 用法：node tools/check-intro.js            发布检查（被 check-content.js 调用）
//       node tools/check-intro.js --list     列出所有专题待补的影片（含已结束），作为补资料清单
// 只用可核实的资料补写，不得编造；介绍里一律写「首作」，不写「处女作」。
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..'), read = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));

function today() {
  if (process.env.SPARROW_TODAY) return process.env.SPARROW_TODAY;
  return new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); // 北京时间
}
const filled = v => typeof v === 'string' ? v.trim().length > 0 : Array.isArray(v) ? v.length > 0 : !!v;

function missingOf(f) {
  if (f.ev) return [];
  const miss = [];
  if (!filled(f.syn)) miss.push('syn');
  if ((f.parts && f.parts.length) || (f.screeningParts && f.screeningParts.length)) return miss;
  if (filled(f.dir) && !filled(f.bio)) miss.push('bio');
  if (!filled(f.st)) miss.push('st');
  return miss;
}

function stateOf(p, d) {
  if (p.ongoing || p.kind === '院线') return 'skip';
  if (p.start && d < p.start) return 'upcoming';
  if (p.end && d > p.end) return 'ended';
  return 'live';
}

function scan(opts) {
  const d = (opts && opts.today) || today(), all = opts && opts.all;
  const cat = (opts && opts.catalog) || read('data/catalog.json');
  const out = [];
  for (const p of cat.programmes || []) {
    if (!p.file) continue;
    const st = stateOf(p, d);
    if (!all && (st === 'skip' || st === 'ended')) continue;
    const films = (opts && opts.films && opts.films[p.id]) || read(p.file).films || [];
    const rows = films.map(f => ({ id: f.id, cn: f.cn, miss: missingOf(f) })).filter(r => r.miss.length);
    if (rows.length) out.push({ id: p.id, name: p.name, state: st, rows });
  }
  return out;
}

function run(list) {
  const res = scan({ all: list });
  const NAME = { syn: '剧情简介', bio: '导演介绍', st: '创作背景', dir: '导演' };
  let errors = 0;
  for (const g of res) {
    const head = `${g.name}（${g.id}，${{ upcoming: '即将开始', live: '进行中', ended: '已结束', skip: '不检查' }[g.state]}）缺介绍 ${g.rows.length} 部`;
    const lines = g.rows.map(r => `  ${r.id} ${r.cn}：缺 ${r.miss.map(k => NAME[k]).join('、')}`);
    if (!list && g.state === 'upcoming') { errors += g.rows.length; console.error('✗ ' + head); lines.forEach(l => console.error(l)); }
    else { console.log((list ? '· ' : '! ') + head); lines.forEach(l => console.log(l)); }
  }
  if (errors) {
    console.error(`\n即将开始的影展有 ${errors} 部影片缺剧情简介 / 导演介绍 / 创作背景。请按可核实资料补全后再发布（node tools/check-intro.js --list 查看清单）。`);
    process.exit(1);
  }
  if (!list) console.log('intro check ok' + (res.length ? '（进行中专题有待补影片，见上方提示）' : ''));
}

module.exports = { missingOf, stateOf, scan, run };
if (require.main === module) run(process.argv.includes('--list'));
