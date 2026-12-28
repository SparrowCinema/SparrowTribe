// tools/check-annual-vote.js — 验证 2026 年度十佳票选引擎、画布渲染器、资格口径与小程序同步副本
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const AV = require(path.join(root, 'shared/annual-vote.js'));
const AP = require(path.join(root, 'shared/annual-poster.js'));

// 1. Convex weight scale & unordered flat mean
assert.deepStrictEqual(AV.WEIGHTS, [15, 12, 10, 8, 7, 6, 5, 4, 3, 2]);
assert.equal(AV.WEIGHTS.reduce((a, b) => a + b, 0), 72);
assert.deepStrictEqual(AV.slotPoints(3, false), [15, 12, 10]);
assert.deepStrictEqual(AV.slotPoints(10, true), Array(10).fill(7.2));
const flat5 = AV.slotPoints(5, true);
assert.equal(flat5.length, 5);
assert(Math.abs(flat5.reduce((a, b) => a + b, 0) - 52) < 0.001, 'unordered 5-film ballot preserves 52-pt budget');

// 2. Poll phases (2027-01-31 closes, 2027-02-02 reveals)
assert.equal(AV.phaseOf(Date.parse('2026-12-28T12:00:00+08:00')), 'voting');
assert.equal(AV.phaseOf(Date.parse('2027-01-31T23:59:59+08:00')), 'voting');
assert.equal(AV.phaseOf(Date.parse('2027-02-01T00:00:01+08:00')), 'counting');
assert.equal(AV.phaseOf(Date.parse('2027-02-02T00:00:00+08:00')), 'revealed');

// 3. 2026 eligibility: includes 2026 cinema + 2026 festivals, excludes 2027 & events & custom
const fullData = require('./full-data.js');
const elig = AV.eligibleFilmIds(fullData.films, fullData.programmes, 2026);
assert(elig.size > 300, '2026 eligible pool should cover 2026 cinema + 2026 festivals, got ' + elig.size);
const progs2026 = AV.eligibleProgrammes(fullData.programmes, 2026).map(p => p.id);
assert(progs2026.includes('cinema-2026'), 'cinema-2026 must be eligible');
assert(progs2026.includes('golden-horse-2026'), 'golden-horse-2026 must be eligible');
assert(progs2026.includes('style-kaleidoscope'), 'style-kaleidoscope must be eligible');
assert(!progs2026.includes('cinema-2027'), 'cinema-2027 must be excluded');
assert(!progs2026.includes('sundance-2027'), 'sundance-2027 must be excluded');

// 4. Official ballot extraction: custom films stay poster-only, >=3 eligible films required
const sampleIds = [...elig].slice(0, 6);
const draft = {
  picks: [
    { id: sampleIds[0], custom: false },
    { id: 'custom-xyz', custom: true, cn: '站外私心电影' },
    { id: sampleIds[1], custom: false },
    { id: sampleIds[2], custom: false },
    { id: sampleIds[0], custom: false } // duplicate ignored
  ],
  bonus: [{ id: sampleIds[3], custom: false }, { id: sampleIds[0], custom: false }], // overlap with picks ignored
  unordered: false,
  blurbs: { [sampleIds[0]]: '年度大银幕震撼！', 'custom-xyz': 'should be dropped' }
};
const official = AV.extractOfficialBallot(draft, elig);
assert.equal(official.canSubmit, true);
assert.deepStrictEqual(official.picks, [sampleIds[0], sampleIds[1], sampleIds[2]]);
assert.deepStrictEqual(official.bonus, [sampleIds[3]]);
assert.equal(official.customCount, 1);
assert.deepStrictEqual(official.blurbs, { [sampleIds[0]]: '年度大银幕震撼！' });

const tooShort = AV.extractOfficialBallot({ picks: [{ id: sampleIds[0] }, { id: 'custom-1', custom: true, cn: 'A' }, { id: sampleIds[1] }] }, elig);
assert.equal(tooShort.canSubmit, false);
assert.equal(tooShort.eligibleCount, 2);

// 5. Equal-weight tally, tie-breakers, resonance, lone wolf & taste twins
const ballots = [
  { picks: ['a', 'b', 'c', 'd'], bonus: ['z'], unordered: false, blurbs: { a: '神作' } },
  { picks: ['b', 'a', 'e'], bonus: ['z'], unordered: false },
  { picks: ['a', 'c', 'f'], unordered: true }, // flat mean of [15,12,10] = 12.3333 each
  { picks: ['x', 'y'], unordered: false } // <3 picks ignored
];
const res = AV.tally(ballots, { a: 20, b: 20, c: 12 });
assert.equal(res.totalBallots, 3);
assert.equal(res.byMain[0].id, 'a'); // 15 + 12 + 12.3333 = 39.33
assert.equal(res.byMain[1].id, 'b'); // 12 + 15 = 27
assert.equal(res.byBonus[0].id, 'z');
assert.equal(res.byBonus[0].bonus, 2);

const mineRes = AV.resonance(ballots[0], res.byMain);
assert(mineRes.pct > 0 && mineRes.pct <= 100);
assert.equal(mineRes.matched, 4);
const wolves = AV.loneWolfBadges(ballots[0], res.byMain);
assert(wolves.some(w => w.id === 'd' && w.kind === 'sole_voter'), 'd has sole_voter badge');
const twins = AV.findTasteTwins(ballots[0], [ballots[1], ballots[2]], 2);
assert.equal(twins.length, 2);
assert(twins[0].pct >= twins[1].pct);

// 6. Merge-sort pairwise duel sorter determinism & undo
const targetOrder = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10'];
const shuffled = ['f7', 'f2', 'f10', 'f1', 'f5', 'f9', 'f3', 'f8', 'f4', 'f6'];
const sorter = AV.createDuelSorter(shuffled);
let steps = 0;
let pair = sorter.next();
while (pair) {
  const [x, y] = pair;
  const winner = targetOrder.indexOf(x) < targetOrder.indexOf(y) ? x : y;
  if (steps === 3) {
    sorter.pick(winner === x ? y : x); // deliberate wrong click
    pair = sorter.undo(); // undo restores previous pair
    assert.deepStrictEqual(pair, [x, y], 'undo restores exact pair');
  }
  pair = sorter.pick(winner);
  steps++;
  assert(steps <= 30, 'merge sort duel must terminate in <= 30 taps for 10 items');
}
assert.deepStrictEqual(sorter.state.result, targetOrder);

// 7. Canvas renderer smoke test across all layouts and themes with mock 2D context
const mockCtx = {
  save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
  closePath() {}, fill() {}, stroke() {}, clip() {}, fillRect() {}, drawImage() {},
  fillText() {}, measureText(s) { return { width: String(s || '').length * 18 }; },
  createLinearGradient() { return { addColorStop() {} }; }
};
for (const layout of AP.LAYOUTS.map(l => l.id)) {
  for (const theme of Object.keys(AP.THEMES)) {
    AP.draw(mockCtx, {
      layout, theme, title: '我的 2026 年度十佳', subtitle: '大银幕的一年',
      voted: true, showRank: true, showBonus: true,
      items: [{ id: 'a', title: '测试影片', dir: '导演', y: '2026', blurb: '真好看' }],
      bonus: [{ id: 'z', title: '特别提及片' }]
    });
  }
}

// 8. Verify miniprogram share subpackage copies are in sync with shared/
const mpVote = path.join(root, 'miniprogram/packages/share/utils/annual-vote.js');
const mpPoster = path.join(root, 'miniprogram/packages/share/utils/annual-poster.js');
assert(fs.existsSync(mpVote), 'miniprogram/packages/share/utils/annual-vote.js exists');
assert(fs.existsSync(mpPoster), 'miniprogram/packages/share/utils/annual-poster.js exists');
assert(fs.readFileSync(mpVote, 'utf8').endsWith(fs.readFileSync(path.join(root, 'shared/annual-vote.js'), 'utf8')));
assert(fs.readFileSync(mpPoster, 'utf8').endsWith(fs.readFileSync(path.join(root, 'shared/annual-poster.js'), 'utf8')));

console.log('PASS: annual Top 10 engine, 2026 eligibility (' + elig.size + ' films), duel sorter (' + steps + ' taps), poster canvas & MP sync.');
