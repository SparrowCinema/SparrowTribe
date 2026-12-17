/* 口味标签（moods）与「你可能还会喜欢」口味匹配检查：shared/moods.js 与小程序副本一致；每部影片都必须有 2–3 个标签（活动、合辑、盲盒除外），
   新增影片不打标签就过不了这项检查；标签只用固定词表，不重复；
   内容提示含暴力、性等字样的影片不能标「适合带孩子」；同一部片在不同专题文件里的标签必须一致；相似影片的打分与筛选规则按 CONTRIBUTING.md「口味标签」。 */
const assert = require('assert'), fs = require('fs'), path = require('path');
const M = require('../shared/moods.js');
const root = path.resolve(__dirname, '..'), read = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
assert.equal(fs.readFileSync(path.join(root, 'shared/moods.js'), 'utf8'), fs.readFileSync(path.join(root, 'miniprogram/utils/moods.js'), 'utf8'), 'miniprogram/utils/moods.js must match shared/moods.js (run node tools/build-fallback.js)');

const cat = read('data/catalog.json'), en = read('data/i18n/en.json'), seen = new Map();
const NOT_FOR_KIDS = /暴力|血|性|杀|枪|谋|毒|自伤|自杀|死|虐|恐怖|惊悚|战争|爆炸/;
// 不需要口味标签的条目：活动、拼场放映（screeningParts）、短片合辑（parts）、片名保密的盲盒
const exempt = f => !!(f.ev || (f.screeningParts || []).length || (f.parts || []).length || /^blind-box-/.test(f.id));
let tagged = 0;
const missing = [];
for (const p of cat.programmes) {
  if (!p.file) continue;
  for (const f of read(p.file).films) {
    const label = f.id + ' ' + f.cn;
    if (f.moods === undefined) { if (!exempt(f) && !missing.includes(label)) missing.push(label); continue; }
    assert(Array.isArray(f.moods) && f.moods.length >= 2 && f.moods.length <= 3, label + ' moods must be a list of 2–3 tags');
    assert(f.moods.every(t => M.TAGS.includes(t)), label + ' moods may only use ' + M.TAGS.join(' / ') + ' (got ' + f.moods.join(',') + ')');
    assert.equal(new Set(f.moods).size, f.moods.length, label + ' has a repeated mood');
    for (const [x, y] of [['轻松', '沉重'], ['慢节奏', '节奏明快']]) assert(!(f.moods.includes(x) && f.moods.includes(y)), label + ' cannot be both ' + x + ' and ' + y);
    assert(!f.ev && !(f.screeningParts || []).length && !/^blind-box-/.test(f.id), label + ': events, composite screenings and blind boxes take no moods');
    if (f.moods.includes('适合带孩子')) assert(!(f.warnings || []).some(w => NOT_FOR_KIDS.test(w)), label + ' is marked 适合带孩子 but its content notes mention ' + (f.warnings || []).join('、'));
    if (seen.has(f.id)) assert.deepStrictEqual(f.moods, seen.get(f.id), label + ' moods differ between programmes');
    else { seen.set(f.id, f.moods); tagged++; }
  }
}
assert(!missing.length, missing.length + ' film(s) have no mood tags. Every film needs 2–3 tags from ' + M.TAGS.join(' / ') + ' (see CONTRIBUTING.md「口味标签」):\n  ' + missing.join('\n  '));
for (const t of M.TAGS) assert(en.exact[t] || en.ui[t], 'English name missing for mood ' + t);

// 筛选：交集、计数、0 部的开关不可点
const films = [
  { id: 'a', moods: ['烧脑', '慢节奏'], genre: ['剧情'] }, { id: 'b', moods: ['烧脑'], genre: ['剧情', '科幻'] }, { id: 'c', moods: ['轻松'], genre: ['喜剧'] },
  { id: 'd', moods: ['慢节奏'], genre: ['剧情'] }, { id: 'e', moods: ['轻松', '适合带孩子'], genre: ['动画'] }, { id: 'f', moods: ['催泪'], genre: ['剧情'] }, { id: 'g' }
];
assert(M.eligible(films)); assert(!M.eligible(films.slice(0, 3))); assert(!M.eligible(films.map(f => ({ id: f.id, moods: ['轻松'] }))));
assert.deepStrictEqual(films.filter(f => M.matches(f, ['烧脑', '慢节奏'])).map(f => f.id), ['a']);
const cs = M.chips(films, ['烧脑']), by = Object.fromEntries(cs.map(c => [c.tag, c]));
assert(by['烧脑'].on && by['烧脑'].count === 2); assert.equal(by['慢节奏'].count, 1); assert(by['轻松'].disabled); assert(!by['紧张刺激'], 'tags nobody in the list has are hidden');
assert.deepStrictEqual(M.of({ moods: ['慢节奏', '烧脑', '其他'] }), ['烧脑', '慢节奏'], 'of() keeps the vocabulary order and drops unknown tags');

// 相似影片：只在未结束的同一专题里找，要有相同口味；已放映完的不推荐，场次待公布的可以推荐
const progs = [{ id: 'fest', sections: { a: '竞赛', b: '竞赛', d: '展映' } }, { id: 'old' }];
const pool = films.map(f => Object.assign({ prog: 'fest' }, f)).concat([{ id: 'x', prog: 'old', moods: ['烧脑'] }]);
const shows = [{ id: 'b', p: 'fest', t0: 5 }, { id: 'd', p: 'fest', t0: -1 }];
const sim = M.similar(pool[0], { films: pool, programmes: progs, live: p => p.id === 'fest', shows, isPast: s => s.t0 < 0, showDate: s => s.t0 }, 4);
assert.deepStrictEqual(sim.map(x => x.film.id), ['b'], 'b shares 烧脑, a genre and the section; d has finished its run; x is in another programme');
assert.equal(sim[0].score, 3 + 1.5 + 1); assert.deepStrictEqual(sim[0].moods, ['烧脑']); assert(sim[0].nextShow && sim[0].lastChance);
assert.deepStrictEqual(M.similar(pool[0], { films: pool, programmes: progs, live: () => false }), [], 'ended programmes give no suggestions');
assert.deepStrictEqual(M.similar({ id: 'z', prog: 'fest' }, { films: pool, programmes: progs }), [], 'untagged films give no suggestions');

console.log('PASS: mood tags on ' + tagged + ' films use the ' + M.TAGS.length + '-tag vocabulary consistently; filtering and lineup similarity behave as documented.');
