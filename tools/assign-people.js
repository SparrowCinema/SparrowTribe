#!/usr/bin/env node
/* 给片单里的导演分配人物编号，写进 data/people.json。
   用法：node tools/assign-people.js          新导入影片后运行，只新增人物和其他译法，已有编号和标准名不改
         node tools/assign-people.js --dry    只打印会新增什么，不写文件
   归并规则（shared/people.js）：中文名去掉间隔号后相同，或外文名不分大小写、重音、姓名顺序后相同，算同一个人。
   两种情况不自动归并，新建一个人物并列在「需要核对」里：
   - 外文名相同，但两边中文名都像中日韩人名（没有间隔号、4 个字以内），例如拼音相同的两位华语导演；
   - 中文名相同，但两边外文名没有一个词相同。
   核对后如确是同一人，把一方的写法加进另一方的 alt 并删掉多出来的那条人物，再运行 node tools/check-people.js。 */
'use strict';
const fs = require('fs'), path = require('path');
const P = require('../shared/people.js');
const root = path.resolve(__dirname, '..');
const read = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const FILE = 'data/people.json';
const dry = process.argv.includes('--dry');

function occurrences() {
  const cat = read('data/catalog.json'), en = (read('data/i18n/en.json').films) || {}, out = [];
  for (const p of cat.programmes || []) {
    if (!p.file) continue;
    for (const f of read(p.file).films || []) {
      if (f.ev) continue;
      P.directorsOf(f, en[f.id]).forEach((d, i) => out.push({ cn: d.cn, o: d.o, film: f.id, prog: p.id, pos: i }));
    }
  }
  return out;
}

const eastAsian = s => /^[㐀-鿿぀-ヿ가-힯]{1,4}$/.test(String(s || '').replace(/\s/g, ''));

function run() {
  const reg = fs.existsSync(path.join(root, FILE)) ? read(FILE) : { people: [] };
  const people = reg.people || [];
  const fresh = new Set(), review = [], taken = Object.create(null);
  people.forEach(p => { taken[p.id] = 1; });
  let idx = P.index(people);
  const seen = Object.create(null); // 本次运行里每个人物出现过的中外文写法，用来选标准名
  const note = (id, d) => { const s = seen[id] = seen[id] || { cn: {}, o: {} }; if (d.cn) s.cn[d.cn] = (s.cn[d.cn] || 0) + 1; if (d.o) s.o[d.o] = (s.o[d.o] || 0) + 1; };
  const addAlt = (p, n) => {
    if (!n || n === p.cn || n === p.o || (p.alt || []).includes(n)) return false;
    const same = (P.enKey(n) && P.enKey(n) === P.enKey(p.o)) || (!P.enKey(n) && P.cnKey(n) === P.cnKey(p.cn));
    if (same && !fresh.has(p.id)) return false; // 只差大小写或间隔号，不必另记
    (p.alt = p.alt || []).push(n); return true;
  };
  const create = (d, why) => {
    const id = P.newId(d.cn, d.o, taken); taken[id] = 1;
    const p = { id, cn: d.cn }; if (d.o) p.o = d.o;
    people.push(p); fresh.add(id); idx = P.index(people);
    if (why) review.push({ id, why });
    return p;
  };
  for (const d of occurrences()) {
    const c = P.cnKey(d.cn), e = P.enKey(d.o);
    const byC = c && idx.byCn[c], byE = e && idx.byEn[e];
    let id = P.idOf(d, idx), p = id && idx.byId[id];
    if (p && !byC && byE) { // 只有外文名对上
      const other = idx.byId[byE];
      if (eastAsian(d.cn) && eastAsian(other.cn) && P.cnKey(other.cn) !== c && !(other.alt || []).some(n => P.cnKey(n) === c)) {
        p = create(d, '外文名同「' + other.cn + ' ' + (other.o || '') + '」（' + other.id + '），中文名不同：' + d.cn + '（' + d.film + '）');
      }
    } else if (p && byC && !byE && e) { // 只有中文名对上，外文名是新的
      const known = [p.o].concat(p.alt || []).filter(n => P.enKey(n));
      const tok = new Set(P.enTokens(d.o));
      if (known.length && !known.some(n => P.enTokens(n).some(t => tok.has(t)))) {
        p = create(d, '中文名同「' + p.cn + ' ' + (p.o || '') + '」（' + p.id + '），外文名不同：' + d.o + '（' + d.film + '）');
      }
    }
    if (!p) p = create(d);
    else {
      let changed = addAlt(p, d.cn) | addAlt(p, d.o);
      if (!p.o && d.o && fresh.has(p.id)) { p.o = d.o; p.alt = (p.alt || []).filter(n => n !== d.o); changed = 1; }
      if (changed) idx = P.index(people);
    }
    note(p.id, d);
  }
  // 本次新建的人物：标准名取出现最多的写法（同样多时中文取带间隔号的，外文取不全大写的），其余进 alt
  const best = (m, pref) => Object.keys(m).sort((a, b) => m[b] - m[a] || pref(b) - pref(a))[0];
  const isCaps = s => /\b[A-Z]{2,}\b/.test(s) && /[a-z]/.test(s) ? 1 : (/^[^a-z]*$/.test(s) ? 1 : 0);
  for (const p of people) {
    if (!fresh.has(p.id) || !seen[p.id]) continue;
    const s = seen[p.id], names = new Set([p.cn, p.o].concat(p.alt || []).filter(Boolean));
    p.cn = best(s.cn, n => /[·・•]/.test(n) ? 1 : 0) || p.cn;
    const o = best(s.o, n => 1 - isCaps(n)); if (o) p.o = o;
    const alt = [...names].filter(n => n !== p.cn && n !== p.o)
      .filter(n => !(P.enKey(n) ? P.enKey(n) === P.enKey(p.o) && P.enTokens(n).join() === P.enTokens(p.o).join() : P.cnKey(n) === P.cnKey(p.cn) && !/[·・•]/.test(p.cn) === !/[·・•]/.test(n)));
    if (alt.length) p.alt = alt; else delete p.alt;
  }
  people.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const out = { note: '导演人物编号。编号一经发布不再改；标准名可改，其他译法放 alt。规则见 CONTRIBUTING.md「人物编号（导演）」。', people: people.map(p => Object.assign({ id: p.id, cn: p.cn }, p.o ? { o: p.o } : {}, p.alt && p.alt.length ? { alt: p.alt } : {})) };
  const text = '{"note": ' + JSON.stringify(out.note) + ',\n"people": [\n' + out.people.map(p => JSON.stringify(p)).join(',\n') + '\n]}\n'; // 一人一行，方便看改动
  const before = fs.existsSync(path.join(root, FILE)) ? fs.readFileSync(path.join(root, FILE), 'utf8') : '';
  if (!dry && text !== before) fs.writeFileSync(path.join(root, FILE), text);
  const merged = people.filter(p => fresh.has(p.id) && p.alt);
  console.log((dry ? '[dry] ' : '') + 'people: ' + people.length + '，本次新增 ' + fresh.size + (text === before ? '（文件没有变化）' : ''));
  if (merged.length) console.log('本次新增人物里有其他写法的 ' + merged.length + ' 位：\n  ' + merged.map(p => p.id + '  ' + p.cn + ' / ' + (p.o || '') + '  ←  ' + p.alt.join('、')).join('\n  '));
  if (review.length) console.log('需要核对（没有自动归并）' + review.length + ' 处：\n  ' + review.map(r => r.id + '：' + r.why).join('\n  '));
  return { people, fresh, review };
}

if (require.main === module) run();
module.exports = { run };
